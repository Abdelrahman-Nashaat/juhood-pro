-- Juhood Pro — Migration 0005: certification & public verification
--   certificates (official "معتمد" seal) + certificate_scans (public verification log)
--   + issue/revoke/verify SECURITY DEFINER functions. verify_certificate is the SOLE
--   anonymous gate (granted to anon) and returns ONLY safe public fields.
-- Applied via Supabase Management API. Idempotent where cheap.
--
-- DESIGN NOTES
--  * No direct INSERT/UPDATE RLS policies on certificates: every write flows through a
--    permission-checked DEFINER function. SELECT is staff-only; the public never touches
--    the table — it calls verify_certificate() (an RPC) which hand-picks safe columns.
--  * Scans are an append-only log; the per-cert scan COUNT is derived (count(*)), NOT a
--    denormalized column — so an anonymous scan is a single INSERT and never spams
--    audit_log nor bumps the cert's updated_at (the audit trigger lives on certificates).
--  * QR encodes the PRODUCTION verify URL (https://jpro.sa/verify/<cert_number>) regardless
--    of the issuing environment, so a printed stamp is never a dead link (see src/lib/cert).
--  * Snapshot is the immutable source of truth for what was certified; content_hash (sha256)
--    binds it so post-issue tampering is detectable. Live joins are NOT used at verify time.

-- ============================================================================
-- Enum
-- ============================================================================
do $$ begin create type certificate_status as enum
  ('valid','revoked','superseded'); exception when duplicate_object then null; end $$;

-- ============================================================================
-- certificates
-- ============================================================================
create table if not exists public.certificates (
  id             uuid primary key default gen_random_uuid(),
  cert_number    text unique,                 -- JPR-CERT-2026-00001 (gen_serial_year)
  verify_token   text unique not null,        -- opaque, non-enumerable alternate lookup
  subject_type   text not null,               -- service_request | report | test | document
  subject_id     uuid,                        -- soft polymorphic ref (no FK: future tables)
  subject_serial text,                        -- human serial of the subject (e.g. JPR-2026-00001)
  title          text not null,
  client_id      uuid references public.clients(id),
  project_id     uuid references public.projects(id),
  snapshot       jsonb not null default '{}'::jsonb,  -- immutable certified facts
  content_hash   text not null,               -- sha256 hex of snapshot (integrity)
  status         certificate_status not null default 'valid',
  issued_by      uuid not null default auth.uid() references public.employees(id),
  issued_at      timestamptz not null default now(),
  revoked_by     uuid references public.employees(id),
  revoked_at     timestamptz,
  revoke_reason  text,
  superseded_by  uuid references public.certificates(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create index if not exists certs_subject_idx on public.certificates(subject_type, subject_id) where deleted_at is null;
create index if not exists certs_subject_serial_idx on public.certificates(subject_serial) where deleted_at is null;
create index if not exists certs_client_idx on public.certificates(client_id) where deleted_at is null;
create index if not exists certs_status_idx on public.certificates(status) where deleted_at is null;
create index if not exists certs_issued_idx on public.certificates(issued_at desc) where deleted_at is null;

drop trigger if exists trg_certificates_updated on public.certificates;
create trigger trg_certificates_updated before update on public.certificates
  for each row execute function public.set_updated_at();
drop trigger if exists trg_certificates_audit on public.certificates;
create trigger trg_certificates_audit after insert or update or delete on public.certificates
  for each row execute function public.audit_trigger();

-- ============================================================================
-- certificate_scans  (public verification log; append-only, written by DEFINER only)
--   Conscious tradeoff: not_found scans store an attacker-controlled p_code, so this is
--   an unbounded-growth vector — acceptable at this lab's scale; rate-limit if abused.
-- ============================================================================
create table if not exists public.certificate_scans (
  id             bigint generated always as identity primary key,
  certificate_id uuid references public.certificates(id) on delete set null,
  cert_number    text,
  result         text not null,               -- valid | revoked | superseded | not_found
  ip             text,
  user_agent     text,
  created_at     timestamptz not null default now()
);
create index if not exists cert_scans_cert_idx on public.certificate_scans(certificate_id, created_at desc);

-- ============================================================================
-- issue_certificate — permission-gated; supersedes any prior valid cert for the subject
-- ============================================================================
create or replace function public.issue_certificate(
  p_subject_type   text,
  p_subject_id     uuid,
  p_subject_serial text,
  p_title          text,
  p_client_id      uuid,
  p_project_id     uuid,
  p_snapshot       jsonb
) returns public.certificates
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id    uuid := gen_random_uuid();
  v_num   text;
  v_token text;
  v_me    record;
  v_snap  jsonb;
  v_hash  text;
  v_row   public.certificates;
begin
  if not public.has_permission('reports.approve') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_subject_type is null or p_title is null then
    raise exception 'subject_type and title are required' using errcode = '22023';
  end if;

  select id, full_name, role into v_me from public.employees where id = auth.uid();

  v_num := public.gen_serial_year('JPR-CERT','certificate');

  -- unique opaque token (gen_random_uuid is core pg_catalog → no pgcrypto dependency)
  loop
    v_token := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text,'-',''), 1, 8);
    exit when not exists (select 1 from public.certificates where verify_token = v_token);
  end loop;

  -- enrich the caller-supplied snapshot with authoritative issue-time facts
  v_snap := coalesce(p_snapshot, '{}'::jsonb) || jsonb_build_object(
    'cert_number',    v_num,
    'issued_at',      now(),
    'issued_by_name', v_me.full_name,
    'issued_by_role', v_me.role,
    'company', jsonb_build_object(
      'name_ar', 'شركة جهود برو المحدودة',
      'name_en', 'Juhood Pro Company Limited',
      'phone',   '+966 55 929 9897',
      'web',     'www.jpro.sa',
      'slogan',  'جودة نختبرها.. وثقة نبني عليها'
    )
  );
  v_hash := encode(digest(convert_to(v_snap::text, 'UTF8'), 'sha256'), 'hex');

  -- Insert the new cert FIRST so superseded_by can reference it (FK), then mark the
  -- prior live cert(s) for this subject as superseded (excluding the row just inserted).
  insert into public.certificates(
    id, cert_number, verify_token, subject_type, subject_id, subject_serial,
    title, client_id, project_id, snapshot, content_hash, status, issued_by, issued_at
  ) values (
    v_id, v_num, v_token, p_subject_type, p_subject_id, p_subject_serial,
    p_title, p_client_id, p_project_id, v_snap, v_hash, 'valid', auth.uid(), now()
  ) returning * into v_row;

  if p_subject_id is not null then
    update public.certificates
      set status = 'superseded', superseded_by = v_id
      where subject_type = p_subject_type and subject_id = p_subject_id
        and status = 'valid' and deleted_at is null and id <> v_id;
  end if;

  return v_row;
end $$;

-- ============================================================================
-- revoke_certificate — permission-gated; only a currently-valid cert can be revoked
-- ============================================================================
create or replace function public.revoke_certificate(p_id uuid, p_reason text)
returns public.certificates
language plpgsql security definer set search_path = public as $$
declare v_row public.certificates;
begin
  if not public.has_permission('reports.approve') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.certificates
    set status = 'revoked', revoked_by = auth.uid(), revoked_at = now(), revoke_reason = p_reason
    where id = p_id and status = 'valid' and deleted_at is null
    returning * into v_row;
  if v_row.id is null then
    raise exception 'certificate not found or not in a revocable (valid) state' using errcode = 'P0002';
  end if;
  return v_row;
end $$;

-- ============================================================================
-- verify_certificate — the SOLE anonymous gate. Returns ONLY safe public fields,
--   logs every scan, resolves by verify_token | cert_number | subject_serial.
-- ============================================================================
create or replace function public.verify_certificate(
  p_code text,
  p_ip   text default null,
  p_ua   text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_code text := btrim(coalesce(p_code, ''));
  v_cert public.certificates;
begin
  if v_code = '' then
    return jsonb_build_object('found', false);
  end if;

  -- 1) opaque token (exact)  2) cert number  3) subject serial → latest, prefer valid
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
  end if;

  if v_cert.id is null then
    insert into public.certificate_scans(cert_number, result, ip, user_agent)
      values (left(v_code, 80), 'not_found', p_ip, p_ua);
    return jsonb_build_object('found', false);
  end if;

  insert into public.certificate_scans(certificate_id, cert_number, result, ip, user_agent)
    values (v_cert.id, v_cert.cert_number, v_cert.status::text, p_ip, p_ua);

  -- Hand-picked safe payload. NEVER spread the row / snapshot wholesale.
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
    'content_hash',   v_cert.content_hash,
    'revoked_at',     case when v_cert.status = 'revoked' then v_cert.revoked_at else null end,
    'revoke_reason',  case when v_cert.status = 'revoked' then v_cert.revoke_reason else null end
  );
end $$;

-- verify_certificate is the only function intentionally reachable by anonymous visitors.
grant execute on function public.verify_certificate(text, text, text) to anon, authenticated;

-- ============================================================================
-- RLS  (SELECT staff-only; ALL writes via the DEFINER functions above)
-- ============================================================================
alter table public.certificates      enable row level security;
alter table public.certificate_scans enable row level security;

drop policy if exists certificates_select on public.certificates;
create policy certificates_select on public.certificates for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
-- (no insert/update/delete policies → direct table writes are blocked by RLS)

drop policy if exists cert_scans_select on public.certificate_scans;
create policy cert_scans_select on public.certificate_scans for select to authenticated
  using ((select public.is_manager()) or (select public.has_permission('audit.view')));
-- (no insert policy → scans are written only by verify_certificate, which is DEFINER)
