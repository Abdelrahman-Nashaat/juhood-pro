-- Juhood Pro — Migration 0003: financials (ACCOUNTANT-ONLY)
--   invoices · invoice_items · installment_plans · installments · payments
-- Owner ask: amounts visible ONLY to the accountant; track payments; set installments.
-- Enforcement: RLS SELECT = has_permission('finance.view'); WRITE = has_permission('finance.manage').
--   By role defaults that is accountant + manager only; engineer/technician get ZERO rows.
-- Money totals are maintained by triggers (line calc → invoice rollup → paid recompute),
--   so the figures can't drift from the source rows.
-- ZATCA Phase-2 fields are modeled now and populated in Phase 6 (needs onboarding creds).

-- ============================================================================
-- Enums
-- ============================================================================
do $$ begin create type invoice_status as enum
  ('draft','issued','partially_paid','paid','overdue','cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type installment_status as enum
  ('pending','partial','paid','overdue'); exception when duplicate_object then null; end $$;
do $$ begin create type payment_method as enum
  ('cash','bank_transfer','cheque','card','pos','other'); exception when duplicate_object then null; end $$;

-- ============================================================================
-- invoices
-- ============================================================================
create table if not exists public.invoices (
  id                  uuid primary key default gen_random_uuid(),
  invoice_number      text unique,                       -- INV-2026-00001
  client_id           uuid not null references public.clients(id),
  service_request_id  uuid references public.service_requests(id),
  project_id          uuid references public.projects(id),
  invoice_type        text not null default 'standard',  -- standard (B2B clearance) | simplified (B2C reporting)
  issue_date          date not null default current_date,
  supply_date         date,
  due_date            date,
  currency            text not null default 'SAR',
  subtotal            numeric(14,2) not null default 0,  -- net of line discounts, before VAT
  discount            numeric(14,2) not null default 0,  -- sum of line discounts (informational)
  vat_rate            numeric(5,2)  not null default 15.00,
  vat_amount          numeric(14,2) not null default 0,
  total               numeric(14,2) not null default 0,  -- payable incl VAT
  paid_amount         numeric(14,2) not null default 0,  -- maintained by payment triggers
  status              invoice_status not null default 'draft',
  notes               text,
  -- ===== ZATCA Phase 2 (Fatoora) — DO NOT wire zatca_icv to public.counters =====
  -- counters can gap on rollback; ZATCA ICV + PIH hash-chain must be gap-free and
  -- committed atomically with the invoice. Implement that mechanism in Phase 6.
  zatca_uuid          uuid,
  zatca_icv           bigint,                            -- Invoice Counter Value (gap-free, Phase 6)
  zatca_pih           text,                              -- Previous Invoice Hash
  zatca_hash          text,                              -- this invoice's hash
  zatca_qr            text,                              -- base64 TLV QR
  zatca_xml           text,                              -- UBL 2.1 XML
  zatca_stamp         text,                              -- cryptographic stamp / signature
  zatca_status        text not null default 'not_submitted', -- not_submitted|cleared|reported|rejected
  zatca_cleared_at    timestamptz,
  created_by          uuid not null default auth.uid() references public.employees(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz
);
create index if not exists invoices_client_idx on public.invoices(client_id) where deleted_at is null;
create index if not exists invoices_status_idx on public.invoices(status) where deleted_at is null;

create or replace function public.assign_invoice_number()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.invoice_number is null then new.invoice_number := public.gen_serial_year('INV','invoice'); end if;
  return new;
end $$;
drop trigger if exists trg_invoices_number on public.invoices;
create trigger trg_invoices_number before insert on public.invoices
  for each row execute function public.assign_invoice_number();
drop trigger if exists trg_invoices_updated on public.invoices;
create trigger trg_invoices_updated before update on public.invoices
  for each row execute function public.set_updated_at();
drop trigger if exists trg_invoices_audit on public.invoices;
create trigger trg_invoices_audit after insert or update or delete on public.invoices
  for each row execute function public.audit_trigger();

-- ============================================================================
-- invoice_items  (line calc by trigger; rolls up into the invoice)
-- ============================================================================
create table if not exists public.invoice_items (
  id            uuid primary key default gen_random_uuid(),
  invoice_id    uuid not null references public.invoices(id) on delete cascade,
  description   text not null,
  test_key      text,
  quantity      numeric(12,3) not null default 1,
  unit_price    numeric(14,2) not null default 0,
  discount      numeric(14,2) not null default 0,
  vat_rate      numeric(5,2)  not null default 15.00,
  vat_category  text not null default 'S',  -- ZATCA: S standard | Z zero | E exempt | O out-of-scope
  line_subtotal numeric(14,2) not null default 0,
  line_vat      numeric(14,2) not null default 0,
  line_total    numeric(14,2) not null default 0,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists invoice_items_invoice_idx on public.invoice_items(invoice_id);

create or replace function public.invoice_items_calc()
returns trigger language plpgsql as $$
begin
  new.line_subtotal := round(coalesce(new.quantity,0) * coalesce(new.unit_price,0) - coalesce(new.discount,0), 2);
  new.line_vat      := round(new.line_subtotal * coalesce(new.vat_rate,0) / 100, 2);
  new.line_total    := new.line_subtotal + new.line_vat;
  return new;
end $$;
drop trigger if exists trg_invoice_items_calc on public.invoice_items;
create trigger trg_invoice_items_calc before insert or update on public.invoice_items
  for each row execute function public.invoice_items_calc();

-- forward declarations resolved below: invoice_rollup() calls recompute_invoice_paid()
create or replace function public.recompute_invoice_paid(p_invoice uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_paid numeric(14,2); v_total numeric(14,2); v_cur invoice_status; v_new invoice_status;
begin
  if p_invoice is null then return; end if;
  select total, status into v_total, v_cur from public.invoices where id = p_invoice;
  if v_cur is null or v_cur = 'cancelled' then return; end if;  -- never override cancelled/draft-by-payment-removal handled below
  select coalesce(sum(amount),0) into v_paid from public.payments
    where invoice_id = p_invoice and deleted_at is null;
  v_new := case
    when v_total > 0 and v_paid >= v_total then 'paid'
    when v_paid > 0 then 'partially_paid'
    when v_cur in ('paid','partially_paid') then 'issued'  -- payments were removed
    else v_cur end;                                        -- keep draft/issued/overdue as-is when unpaid
  update public.invoices set paid_amount = v_paid, status = v_new where id = p_invoice;
end $$;

create or replace function public.invoice_rollup()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_inv uuid; v_sub numeric(14,2); v_vat numeric(14,2); v_tot numeric(14,2); v_disc numeric(14,2);
begin
  v_inv := coalesce(new.invoice_id, old.invoice_id);
  select coalesce(sum(line_subtotal),0), coalesce(sum(line_vat),0), coalesce(sum(line_total),0), coalesce(sum(discount),0)
    into v_sub, v_vat, v_tot, v_disc from public.invoice_items where invoice_id = v_inv;
  update public.invoices set subtotal = v_sub, vat_amount = v_vat, total = v_tot, discount = v_disc where id = v_inv;
  perform public.recompute_invoice_paid(v_inv);
  return null;
end $$;
drop trigger if exists trg_invoice_items_rollup on public.invoice_items;
create trigger trg_invoice_items_rollup after insert or update or delete on public.invoice_items
  for each row execute function public.invoice_rollup();

-- ============================================================================
-- installment_plans + installments
-- ============================================================================
create table if not exists public.installment_plans (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices(id) on delete cascade,
  count       int not null check (count >= 1),
  frequency   text not null default 'monthly',  -- monthly | biweekly | custom
  start_date  date not null default current_date,
  notes       text,
  created_by  uuid not null default auth.uid() references public.employees(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists install_plans_invoice_idx on public.installment_plans(invoice_id);

create table if not exists public.installments (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.installment_plans(id) on delete cascade,
  invoice_id  uuid not null references public.invoices(id) on delete cascade,
  seq         int not null,
  due_date    date not null,
  amount      numeric(14,2) not null,
  paid_amount numeric(14,2) not null default 0,
  status      installment_status not null default 'pending',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists installments_invoice_idx on public.installments(invoice_id);
create index if not exists installments_plan_idx on public.installments(plan_id);
drop trigger if exists trg_installments_updated on public.installments;
create trigger trg_installments_updated before update on public.installments
  for each row execute function public.set_updated_at();

create or replace function public.recompute_installment_paid(p_installment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_paid numeric(14,2); v_amount numeric(14,2);
begin
  if p_installment is null then return; end if;
  select amount into v_amount from public.installments where id = p_installment;
  if v_amount is null then return; end if;
  select coalesce(sum(amount),0) into v_paid from public.payments
    where installment_id = p_installment and deleted_at is null;
  update public.installments
    set paid_amount = v_paid,
        status = (case when v_paid >= v_amount then 'paid'
                       when v_paid > 0 then 'partial'
                       else 'pending' end)::installment_status
    where id = p_installment;
end $$;

-- Allocate an invoice's total paid amount across its installments by sequence
-- (oldest-due first). This makes installment status independent of any per-payment
-- installment_id link, so ANY payment correctly advances the schedule.
create or replace function public.recompute_installments_for_invoice(p_invoice uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_paid numeric(14,2); v_alloc numeric(14,2); r record;
begin
  if p_invoice is null then return; end if;
  select coalesce(sum(amount),0) into v_paid from public.payments
    where invoice_id = p_invoice and deleted_at is null;
  for r in select id, amount from public.installments where invoice_id = p_invoice order by seq loop
    v_alloc := least(greatest(v_paid, 0), r.amount);
    update public.installments
      set paid_amount = v_alloc,
          status = (case when v_alloc >= r.amount then 'paid'
                         when v_alloc > 0 then 'partial'
                         else 'pending' end)::installment_status
      where id = r.id;
    v_paid := v_paid - v_alloc;
  end loop;
end $$;

-- Generate an even installment plan for an invoice (gated by finance.manage)
create or replace function public.gen_installments(p_invoice uuid, p_count int, p_start date default current_date, p_frequency text default 'monthly')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_plan uuid; v_total numeric(14,2); v_each numeric(14,2); v_acc numeric(14,2) := 0; v_amt numeric(14,2); i int; v_due date;
begin
  if not public.has_permission('finance.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_count < 1 then raise exception 'count must be >= 1' using errcode = '22023'; end if;
  select total into v_total from public.invoices where id = p_invoice and deleted_at is null;
  if v_total is null then raise exception 'invoice not found' using errcode = '22023'; end if;

  delete from public.installment_plans where invoice_id = p_invoice;  -- replace existing
  insert into public.installment_plans(invoice_id, count, frequency, start_date)
    values (p_invoice, p_count, p_frequency, p_start) returning id into v_plan;

  v_each := round(v_total / p_count, 2);
  for i in 1..p_count loop
    v_due := (case p_frequency
      when 'biweekly' then p_start + ((i-1)*14)::int
      else (p_start + make_interval(months => i-1))::date end);
    if i < p_count then v_amt := v_each; v_acc := v_acc + v_each;
    else v_amt := v_total - v_acc; end if;  -- last installment absorbs rounding
    insert into public.installments(plan_id, invoice_id, seq, due_date, amount)
      values (v_plan, p_invoice, i, v_due, v_amt);
  end loop;
  perform public.recompute_installments_for_invoice(p_invoice);  -- reflect any existing payments
  return v_plan;
end $$;

-- ============================================================================
-- payments  (recompute invoice + installment paid status on any change)
-- ============================================================================
create table if not exists public.payments (
  id             uuid primary key default gen_random_uuid(),
  receipt_number text unique,                      -- RCT-2026-00001
  client_id      uuid not null references public.clients(id),
  invoice_id     uuid references public.invoices(id),
  installment_id uuid references public.installments(id),
  amount         numeric(14,2) not null check (amount > 0),
  method         payment_method not null default 'bank_transfer',
  reference      text,
  paid_at        timestamptz not null default now(),
  notes          text,
  recorded_by    uuid not null default auth.uid() references public.employees(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create index if not exists payments_invoice_idx on public.payments(invoice_id) where deleted_at is null;
create index if not exists payments_client_idx on public.payments(client_id) where deleted_at is null;

create or replace function public.assign_receipt_number()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.receipt_number is null then new.receipt_number := public.gen_serial_year('RCT','payment'); end if;
  return new;
end $$;
drop trigger if exists trg_payments_receipt on public.payments;
create trigger trg_payments_receipt before insert on public.payments
  for each row execute function public.assign_receipt_number();
drop trigger if exists trg_payments_updated on public.payments;
create trigger trg_payments_updated before update on public.payments
  for each row execute function public.set_updated_at();
drop trigger if exists trg_payments_audit on public.payments;
create trigger trg_payments_audit after insert or update or delete on public.payments
  for each row execute function public.audit_trigger();

create or replace function public.payments_after()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_invoice_paid(old.invoice_id);
    perform public.recompute_installments_for_invoice(old.invoice_id);
    return old;
  end if;
  perform public.recompute_invoice_paid(new.invoice_id);
  perform public.recompute_installments_for_invoice(new.invoice_id);
  if tg_op = 'UPDATE' and old.invoice_id is distinct from new.invoice_id then
    perform public.recompute_invoice_paid(old.invoice_id);
    perform public.recompute_installments_for_invoice(old.invoice_id);
  end if;
  return new;
end $$;
drop trigger if exists trg_payments_after on public.payments;
create trigger trg_payments_after after insert or update or delete on public.payments
  for each row execute function public.payments_after();

-- ============================================================================
-- Extend soft-delete map: invoices + payments gate on finance.manage
-- ============================================================================
create or replace function public._entity_delete_perm(p_entity text)
returns text language sql immutable as $$
  select case p_entity
    when 'clients'          then 'clients.manage'
    when 'projects'         then 'projects.manage'
    when 'boreholes'        then 'projects.manage'
    when 'service_requests' then 'requests.delete'
    when 'samples'          then 'requests.delete'
    when 'tests'            then 'requests.delete'
    when 'invoices'         then 'finance.manage'
    when 'payments'         then 'finance.manage'
  end;
$$;

-- ============================================================================
-- RLS — financial tables: read = finance.view, write = finance.manage
-- ============================================================================
alter table public.invoices          enable row level security;
alter table public.invoice_items     enable row level security;
alter table public.installment_plans enable row level security;
alter table public.installments      enable row level security;
alter table public.payments          enable row level security;

-- invoices
drop policy if exists invoices_select on public.invoices;
create policy invoices_select on public.invoices for select to authenticated
  using ((select public.has_permission('finance.view')) and deleted_at is null);
drop policy if exists invoices_insert on public.invoices;
create policy invoices_insert on public.invoices for insert to authenticated
  with check ((select public.has_permission('finance.manage')));
drop policy if exists invoices_update on public.invoices;
create policy invoices_update on public.invoices for update to authenticated
  using ((select public.has_permission('finance.manage')) and deleted_at is null)
  with check ((select public.has_permission('finance.manage')) and deleted_at is null);

-- invoice_items
drop policy if exists invoice_items_select on public.invoice_items;
create policy invoice_items_select on public.invoice_items for select to authenticated
  using ((select public.has_permission('finance.view')));
drop policy if exists invoice_items_write on public.invoice_items;
create policy invoice_items_write on public.invoice_items for all to authenticated
  using ((select public.has_permission('finance.manage')))
  with check ((select public.has_permission('finance.manage')));

-- installment_plans
drop policy if exists install_plans_select on public.installment_plans;
create policy install_plans_select on public.installment_plans for select to authenticated
  using ((select public.has_permission('finance.view')));
drop policy if exists install_plans_write on public.installment_plans;
create policy install_plans_write on public.installment_plans for all to authenticated
  using ((select public.has_permission('finance.manage')))
  with check ((select public.has_permission('finance.manage')));

-- installments
drop policy if exists installments_select on public.installments;
create policy installments_select on public.installments for select to authenticated
  using ((select public.has_permission('finance.view')));
drop policy if exists installments_write on public.installments;
create policy installments_write on public.installments for all to authenticated
  using ((select public.has_permission('finance.manage')))
  with check ((select public.has_permission('finance.manage')));

-- payments
drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated
  using ((select public.has_permission('finance.view')) and deleted_at is null);
drop policy if exists payments_insert on public.payments;
create policy payments_insert on public.payments for insert to authenticated
  with check ((select public.has_permission('finance.manage')));
drop policy if exists payments_update on public.payments;
create policy payments_update on public.payments for update to authenticated
  using ((select public.has_permission('finance.manage')) and deleted_at is null)
  with check ((select public.has_permission('finance.manage')) and deleted_at is null);
