-- Juhood Pro — Migration 0011: ZATCA (Fatoora) e-invoicing foundations
--   zatca_egs_units (E-invoice Generation Solution devices — SECRETS, server-only)
--   zatca_submissions (immutable compliance/clearance/reporting API log)
--   + seller National Address on company_settings + buyer additional_no on clients
--   + credit/debit-note + environment columns on invoices.
-- Applied via the Supabase Management API. Idempotent where cheap. Reuses 0002/0003/0006
--   helpers: set_updated_at(), audit_trigger(), has_permission(), is_active_employee().
--
-- DESIGN NOTES
--  * zatca_egs_units holds the PRIVATE KEY (AES-256-GCM encrypted at rest by the app, key
--    from env ZATCA_ENC_KEY) + the CSID secrets. RLS is enabled with **NO policies** →
--    invisible to every anon/authenticated PostgREST request; the ONLY access path is the
--    server-side service-role admin client (src/lib/supabase/admin.ts) inside finance.manage
--    -gated server actions. It deliberately carries **no audit_trigger** — the generic audit
--    trigger snapshots full row JSON into audit_log (manager-readable), which would leak the
--    key. Onboarding/rotation is audited at the server-action layer instead.
--  * The signed-invoice hash chain (ICV/PIH) lives as last_icv/last_pih on the EGS row and is
--    advanced inside a per-EGS `SELECT ... FOR UPDATE` transaction on a DIRECT pg connection
--    (the lock spans only local hashing/signing and COMMITs BEFORE any ZATCA network call —
--    see src/lib/zatca/issue). Not wired to public.counters (which can gap on rollback).
--  * zatca_submissions is written only by the server (admin client); SELECT = finance.view.

-- ============================================================================
-- zatca_egs_units — one row per EGS device/environment (SECRETS; server-only)
-- ============================================================================
create table if not exists public.zatca_egs_units (
  id                 uuid primary key default gen_random_uuid(),
  environment        text not null default 'sandbox',   -- sandbox | simulation | production
  label              text,                               -- human label ("Dammam HQ POS")
  -- EGS unit identity (embedded in the CSR subject/SAN — see security standards)
  common_name        text,                               -- CSR CN
  egs_serial         text,                               -- 1-<solution>|2-<model>|3-<uuid>
  org_identifier     text,                               -- seller VAT (15-digit)
  org_name           text,
  org_unit           text,                               -- for group VAT: the 10-digit branch
  industry           text,                               -- business category
  location_address   text,                               -- registered address string
  invoice_type_flags text default '1100',                -- supports standard+simplified
  -- secrets (server-only; private key AES-256-GCM encrypted by the app)
  private_key_enc    text,                               -- base64(iv|tag|ciphertext)
  csr_pem            text,
  compliance_request_id text,                            -- ZATCA requestID from CSID issuance
  compliance_csid    text,                               -- base64 X.509 (binarySecurityToken)
  compliance_secret  text,
  production_csid    text,
  production_secret  text,
  csid_expires_at    timestamptz,
  -- hash chain (advanced under a per-row FOR UPDATE tx; see design note)
  last_icv           bigint not null default 0,
  last_pih           text,                               -- previous invoice hash (base64)
  is_active          boolean not null default true,
  onboarding_status  text not null default 'new',        -- new | csr | compliance | production
  created_by         uuid references public.employees(id) default auth.uid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
-- one active EGS per environment
create unique index if not exists zatca_egs_active_env_idx
  on public.zatca_egs_units(environment) where is_active;

drop trigger if exists trg_zatca_egs_updated on public.zatca_egs_units;
create trigger trg_zatca_egs_updated before update on public.zatca_egs_units
  for each row execute function public.set_updated_at();
-- NB: intentionally NO audit_trigger here (would snapshot the private key into audit_log).

alter table public.zatca_egs_units enable row level security;
-- No policies → the table is unreachable via PostgREST for anon/authenticated. Server-only.

-- ============================================================================
-- company_settings — seller Saudi National Address + industry (non-secret)
-- ============================================================================
alter table public.company_settings add column if not exists building_no    text;
alter table public.company_settings add column if not exists street          text;
alter table public.company_settings add column if not exists district        text;
alter table public.company_settings add column if not exists city            text;
alter table public.company_settings add column if not exists postal_code     text;
alter table public.company_settings add column if not exists additional_no   text;
alter table public.company_settings add column if not exists country         text default 'SA';
alter table public.company_settings add column if not exists zatca_industry  text;

-- ============================================================================
-- clients — buyer additional_no (Saudi National Address 4-digit)
-- ============================================================================
alter table public.clients add column if not exists additional_no text;

-- ============================================================================
-- invoices — credit/debit note support + environment stamp
-- ============================================================================
alter table public.invoices add column if not exists note_type          text;   -- null=invoice(388) | credit(381) | debit(383)
alter table public.invoices add column if not exists note_reason        text;
alter table public.invoices add column if not exists original_invoice_id uuid references public.invoices(id);
alter table public.invoices add column if not exists zatca_env          text;    -- environment the invoice was cleared/reported in
alter table public.invoices add column if not exists zatca_egs_id       uuid references public.zatca_egs_units(id);
create index if not exists invoices_original_idx on public.invoices(original_invoice_id) where deleted_at is null;

-- ============================================================================
-- zatca_submissions — immutable API log (compliance / clearance / reporting)
-- ============================================================================
create table if not exists public.zatca_submissions (
  id            bigint generated always as identity primary key,
  invoice_id    uuid references public.invoices(id) on delete cascade,
  egs_id        uuid references public.zatca_egs_units(id),
  environment   text not null,
  kind          text not null,                 -- compliance | clearance | reporting
  request_xml   text,
  response_json jsonb,
  cleared_xml   text,                          -- ZATCA-stamped XML returned on clearance
  status        text,                          -- CLEARED | REPORTED | WARNING | rejected | error
  http_status   int,
  error_summary text,
  created_at    timestamptz not null default now()
);
create index if not exists zatca_sub_invoice_idx on public.zatca_submissions(invoice_id, created_at desc);

alter table public.zatca_submissions enable row level security;
-- Read = finance staff; writes flow only through the server (admin client), so no write policy.
drop policy if exists zatca_sub_select on public.zatca_submissions;
create policy zatca_sub_select on public.zatca_submissions for select to authenticated
  using ((select public.has_permission('finance.view')));
