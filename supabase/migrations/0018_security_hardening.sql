-- Juhood Pro — Migration 0018: security hardening (R1 audit findings)
--
-- 1) verify_certificate v3:
--    • per-IP daily rate cap (blocks bulk enumeration of sequential numbers AND unbounded
--      certificate_scans growth from bot floods),
--    • reduced payload for subject_serial lookups — internal report/test serials are sequential
--      and are NOT the printed verification code; they now confirm existence/status only.
--      The printed artifacts carry cert_number + verify_token → those keep the full payload.
-- 2) ZATCA immutability at the DB layer: once an invoice is chain-committed (zatca_icv set),
--    its signed financial content and its line items are frozen by triggers, and a cleared/
--    reported invoice cannot be soft-deleted. Previously this was JS-only: any finance.manage
--    JWT could PATCH invoice_items of a cleared invoice straight through RLS.
-- 3) Audit triggers on employees / employee_permissions / role_permissions — the most
--    security-sensitive mutations were the only unaudited ones.
-- 4) Archive storage DELETE narrowed to the uploading owner (the upload-rollback path);
--    any-active-employee could previously destroy any archived contract.
-- 5) REVOKE the default PUBLIC EXECUTE on internal SECURITY DEFINER helpers (defense in depth;
--    they are trigger/owner-context only). zatca_commit_issue stays service-role-only.
-- 6) Indexes: audit_log(created_at) — fastest-growing table, dashboard sorts by it;
--    certificate_scans(ip, created_at) — backs the rate cap.

-- ============================================================================
-- 1) verify_certificate v3
-- ============================================================================
create or replace function public.verify_certificate(
  p_code text,
  p_ip   text default null,
  p_ua   text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_code      text := btrim(coalesce(p_code, ''));
  v_cert      public.certificates;
  v_by_serial boolean := false;
  v_recent    int;
begin
  if v_code = '' then
    return jsonb_build_object('found', false);
  end if;

  -- Per-IP daily cap. 60 scans/day is far above legitimate use; when exceeded we neither
  -- answer nor log (logging would let the flood grow the table anyway).
  if p_ip is not null and p_ip <> '' then
    select count(*) into v_recent
      from public.certificate_scans
      where ip = p_ip and created_at > now() - interval '24 hours';
    if v_recent >= 60 then
      return jsonb_build_object('found', false, 'rate_limited', true);
    end if;
  end if;

  select * into v_cert from public.certificates
    where verify_token = v_code and deleted_at is null limit 1;
  if v_cert.id is null then
    select * into v_cert from public.certificates
      where upper(cert_number) = upper(v_code) and deleted_at is null limit 1;
  end if;
  if v_cert.id is null then
    select * into v_cert from public.certificates
      where upper(subject_serial) = upper(v_code) and deleted_at is null
      order by (status = 'valid') desc, issued_at desc limit 1;
    v_by_serial := v_cert.id is not null;
  end if;

  if v_cert.id is null then
    insert into public.certificate_scans(cert_number, result, ip, user_agent)
      values (left(v_code, 80), 'not_found', p_ip, p_ua);
    return jsonb_build_object('found', false);
  end if;

  insert into public.certificate_scans(certificate_id, cert_number, result, ip, user_agent)
    values (v_cert.id, v_cert.cert_number, v_cert.status::text, p_ip, p_ua);

  -- Internal-serial lookup → existence + status only. Deliberately NO cert_number (it would let
  -- serial enumeration escalate to full-payload lookups), no title (may name the client/project),
  -- no client/project/results.
  if v_by_serial then
    return jsonb_build_object(
      'found',          true,
      'reduced',        true,
      'status',         v_cert.status,
      'subject_type',   v_cert.subject_type,
      'subject_serial', v_cert.subject_serial,
      'issued_at',      v_cert.issued_at,
      'revoked_at',     case when v_cert.status = 'revoked' then v_cert.revoked_at else null end,
      'revoke_reason',  case when v_cert.status = 'revoked' then v_cert.revoke_reason else null end
    );
  end if;

  -- Hand-picked safe payload (token / cert_number — both printed on the artifact itself).
  -- NEVER spread the row / snapshot wholesale.
  return jsonb_build_object(
    'found',          true,
    'cert_number',    v_cert.cert_number,
    'status',         v_cert.status,
    'title',          v_cert.title,
    'subject_type',   v_cert.subject_type,
    'subject_serial', v_cert.subject_serial,
    'issued_at',      v_cert.issued_at,
    'issued_by_name', v_cert.snapshot->>'issued_by_name',
    'client_name',    v_cert.snapshot->>'client_name',
    'project_name',   v_cert.snapshot->>'project_name',
    'summary',        v_cert.snapshot->>'summary',
    'standards',      v_cert.snapshot->'standards',
    'signatories',    v_cert.snapshot->'signatories',
    'company',        v_cert.snapshot->'company',
    'test_type',      v_cert.snapshot->>'test_type',
    'standard',       v_cert.snapshot->>'standard',
    'sample_code',    v_cert.snapshot->>'sample_code',
    'results',        v_cert.snapshot->'results',
    'passed',         v_cert.snapshot->'passed',
    'report_type',    v_cert.snapshot->>'report_type',
    'report_tests',   v_cert.snapshot->'report_tests',
    'content_hash',   v_cert.content_hash,
    'revoked_at',     case when v_cert.status = 'revoked' then v_cert.revoked_at else null end,
    'revoke_reason',  case when v_cert.status = 'revoked' then v_cert.revoke_reason else null end
  );
end $$;

grant execute on function public.verify_certificate(text, text, text) to anon, authenticated;

-- ============================================================================
-- 2) ZATCA immutability triggers
-- ============================================================================
create or replace function public.zatca_guard_invoice_update()
returns trigger language plpgsql as $$
begin
  if old.zatca_icv is null then
    return new; -- not chain-committed yet → normal draft editing rules apply
  end if;

  -- The signed financial content (what the XML hash covers) is legally frozen.
  if new.client_id           is distinct from old.client_id
     or new.invoice_type     is distinct from old.invoice_type
     or new.invoice_number   is distinct from old.invoice_number
     or new.issue_date       is distinct from old.issue_date
     or new.supply_date      is distinct from old.supply_date
     or new.subtotal         is distinct from old.subtotal
     or new.vat_amount       is distinct from old.vat_amount
     or new.total            is distinct from old.total
     or new.note_type        is distinct from old.note_type
     or new.note_reason      is distinct from old.note_reason
     or new.original_invoice_id is distinct from old.original_invoice_id
     or new.zatca_icv        is distinct from old.zatca_icv
     or new.zatca_uuid       is distinct from old.zatca_uuid
     or new.zatca_pih        is distinct from old.zatca_pih
     or new.zatca_hash       is distinct from old.zatca_hash
     or new.zatca_env        is distinct from old.zatca_env
     or new.zatca_egs_id     is distinct from old.zatca_egs_id
  then
    raise exception 'هذه الفاتورة مُوقَّعة ضمن سلسلة هيئة الزكاة ولا يمكن تعديل محتواها المالي — أنشئ إشعارًا دائنًا/مدينًا للتصحيح'
      using errcode = '42501';
  end if;

  -- A chain-committed invoice may never be (soft-)deleted: the ICV/PIH chain references it.
  if new.deleted_at is not null and old.deleted_at is null then
    raise exception 'لا يمكن حذف فاتورة مُوقَّعة لدى هيئة الزكاة — أصدر إشعارًا دائنًا لإلغاء أثرها'
      using errcode = '42501';
  end if;

  return new;
end $$;

drop trigger if exists trg_invoices_zatca_guard on public.invoices;
create trigger trg_invoices_zatca_guard before update on public.invoices
  for each row execute function public.zatca_guard_invoice_update();

create or replace function public.zatca_guard_invoice_items()
returns trigger language plpgsql as $$
declare v_icv bigint;
begin
  select zatca_icv into v_icv from public.invoices where id = coalesce(new.invoice_id, old.invoice_id);
  if v_icv is not null then
    raise exception 'بنود فاتورة مُوقَّعة لدى هيئة الزكاة لا تُعدَّل — أنشئ إشعارًا دائنًا/مدينًا للتصحيح'
      using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_invoice_items_zatca_guard on public.invoice_items;
create trigger trg_invoice_items_zatca_guard before insert or update or delete on public.invoice_items
  for each row execute function public.zatca_guard_invoice_items();

-- ============================================================================
-- 3) Audit triggers on the RBAC surface
--    employees has an id → generic audit_trigger(); the two permission tables have
--    composite PKs and NO id column (audit_trigger() would crash on new.id), so they
--    get a variant that derives entity_id from the composite key.
-- ============================================================================
drop trigger if exists trg_employees_audit on public.employees;
create trigger trg_employees_audit after insert or update or delete on public.employees
  for each row execute function public.audit_trigger();

create or replace function public.audit_trigger_rbac()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_row   jsonb := to_jsonb(coalesce(new, old));
  v_eid   text := coalesce(
    v_row->>'id',
    nullif(concat_ws(':', v_row->>'employee_id', v_row->>'role', v_row->>'permission_key'), '')
  );
begin
  if tg_op = 'DELETE' then
    insert into public.audit_log(actor_id, action, entity_type, entity_id, before)
      values (v_actor, 'delete', tg_table_name, v_eid, to_jsonb(old));
    return old;
  elsif tg_op = 'UPDATE' then
    insert into public.audit_log(actor_id, action, entity_type, entity_id, before, after)
      values (v_actor, 'update', tg_table_name, v_eid, to_jsonb(old), to_jsonb(new));
    return new;
  else
    insert into public.audit_log(actor_id, action, entity_type, entity_id, after)
      values (v_actor, 'insert', tg_table_name, v_eid, to_jsonb(new));
    return new;
  end if;
end $$;

drop trigger if exists trg_employee_permissions_audit on public.employee_permissions;
create trigger trg_employee_permissions_audit after insert or update or delete on public.employee_permissions
  for each row execute function public.audit_trigger_rbac();

drop trigger if exists trg_role_permissions_audit on public.role_permissions;
create trigger trg_role_permissions_audit after insert or update or delete on public.role_permissions
  for each row execute function public.audit_trigger_rbac();

-- ============================================================================
-- 4) Archive storage DELETE → uploading owner only (upload-rollback path).
--    App-level deletion is a soft delete on public.attachments; objects are retained.
-- ============================================================================
drop policy if exists archive_objects_delete on storage.objects;
create policy archive_objects_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'archive'
    and public.is_active_employee()
    and (owner = (select auth.uid()) or owner_id = (select auth.uid()::text))
  );

-- ============================================================================
-- 5) Lock down internal SECURITY DEFINER helpers (PostgreSQL grants EXECUTE to
--    PUBLIC by default). These run in trigger/owner context only.
-- ============================================================================
revoke execute on function public.next_counter(text) from public, anon, authenticated;
revoke execute on function public.gen_serial_year(text, text) from public, anon, authenticated;
revoke execute on function public.gen_serial_flat(text, text) from public, anon, authenticated;
revoke execute on function public.recompute_invoice_paid(uuid) from public, anon, authenticated;
revoke execute on function public.recompute_installment_paid(uuid) from public, anon, authenticated;
revoke execute on function public.recompute_installments_for_invoice(uuid) from public, anon, authenticated;

revoke execute on function public.zatca_commit_issue(uuid, uuid, bigint, bigint, text, text, uuid, text, text, text, text, date)
  from public, anon, authenticated;
grant execute on function public.zatca_commit_issue(uuid, uuid, bigint, bigint, text, text, uuid, text, text, text, text, date)
  to service_role;

-- ============================================================================
-- 6) Indexes
-- ============================================================================
create index if not exists audit_log_created_idx on public.audit_log (created_at desc);
create index if not exists cert_scans_ip_time_idx on public.certificate_scans (ip, created_at desc);
