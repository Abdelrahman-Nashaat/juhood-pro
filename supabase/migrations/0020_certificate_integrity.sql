-- ============================================================================
-- 0020 — Certificate integrity: live company facts + non-enumerable verification
--
-- Two defects found by reading the code against the real letterhead:
--
-- (1) issue_certificate() froze a company block that was HARDCODED in migration 0005.
--     Every certificate issued since then carries `+966 55 929 9897` — the number that
--     was replaced when the official letterhead was applied to company_settings. The
--     snapshot must stay frozen (that is the whole point of content_hash), but it has
--     to freeze the CURRENT truth, read from company_settings at issue time.
--     Certificates already issued are left exactly as they are.
--
-- (2) verify_certificate() could be enumerated. The per-IP cap only ran when p_ip was
--     supplied, and the RPC is granted to `anon` with p_ip defaulting to null — so a
--     direct call skipped the cap entirely. Combined with sequential JPR-CERT-YYYY-NNNNN
--     numbers accepted as lookup keys, anyone could walk 00001..N and harvest client
--     names, project names and results.
--
--     Fix, without invalidating a single printed certificate:
--       • the opaque verify_token stays the ONLY key that returns the full payload;
--       • cert_number and subject_serial return existence + status + issuing company —
--         enough to answer "is this document genuine?", worthless for harvesting;
--       • the rate cap now always applies: calls with no IP share one bucket instead
--         of escaping the check.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) issue_certificate — freeze the CURRENT company facts, not 0005's literals
-- ----------------------------------------------------------------------------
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
  v_co    record;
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
  select * into v_co from public.company_settings where id = true;

  v_num := public.gen_serial_year('JPR-CERT','certificate');

  -- unique opaque token (gen_random_uuid is core pg_catalog → no pgcrypto dependency)
  loop
    v_token := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text,'-',''), 1, 8);
    exit when not exists (select 1 from public.certificates where verify_token = v_token);
  end loop;

  -- Enrich the caller-supplied snapshot with authoritative issue-time facts. The company
  -- block is read live so the certificate records who the lab WAS on the day it signed.
  v_snap := coalesce(p_snapshot, '{}'::jsonb) || jsonb_build_object(
    'cert_number',    v_num,
    'issued_at',      now(),
    'issued_by_name', v_me.full_name,
    'issued_by_role', v_me.role,
    'company', jsonb_strip_nulls(jsonb_build_object(
      'name_ar',          v_co.name_ar,
      'name_en',          v_co.name_en,
      'phone',            v_co.phone,
      'email',            v_co.email,
      'web',              v_co.website,
      'address',          v_co.address,
      'cr_number',        v_co.cr_number,
      'vat_number',       v_co.vat_number,
      'accreditation_no', v_co.accreditation_no,
      'slogan',           v_co.slogan_ar
    ))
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

-- ----------------------------------------------------------------------------
-- 2) verify_certificate v4 — full payload for the opaque token only
-- ----------------------------------------------------------------------------
create or replace function public.verify_certificate(
  p_code text,
  p_ip   text default null,
  p_ua   text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_code   text := btrim(coalesce(p_code, ''));
  v_cert   public.certificates;
  v_bucket text;
  v_full   boolean := false;   -- true only when resolved by the opaque token
  v_recent int;
begin
  if v_code = '' then
    return jsonb_build_object('found', false);
  end if;

  -- Rate cap, applied unconditionally. Callers that supply no IP (a direct RPC call, which
  -- is exactly how enumeration would be attempted) all share one bucket rather than
  -- skipping the check, which is what v3 did.
  v_bucket := coalesce(nullif(btrim(coalesce(p_ip, '')), ''), '(no-ip)');
  select count(*) into v_recent
    from public.certificate_scans
    where ip = v_bucket and created_at > now() - interval '24 hours';
  if v_recent >= 60 then
    return jsonb_build_object('found', false, 'rate_limited', true);
  end if;

  -- 1) opaque token → full payload   2) cert number   3) subject serial → latest, prefer valid
  select * into v_cert from public.certificates
    where verify_token = v_code and deleted_at is null limit 1;
  if v_cert.id is not null then
    v_full := true;
  else
    select * into v_cert from public.certificates
      where upper(cert_number) = upper(v_code) and deleted_at is null limit 1;
    if v_cert.id is null then
      select * into v_cert from public.certificates
        where upper(subject_serial) = upper(v_code) and deleted_at is null
        order by (status = 'valid') desc, issued_at desc limit 1;
    end if;
  end if;

  if v_cert.id is null then
    insert into public.certificate_scans(cert_number, result, ip, user_agent)
      values (left(v_code, 80), 'not_found', v_bucket, p_ua);
    return jsonb_build_object('found', false);
  end if;

  insert into public.certificate_scans(certificate_id, cert_number, result, ip, user_agent)
    values (v_cert.id, v_cert.cert_number, v_cert.status::text, v_bucket, p_ua);

  -- Guessable key (sequential cert number, or an internal serial) → authenticity only.
  -- Enough to answer "is this document genuine, and who issued it?", and worthless to
  -- someone walking the number space: no client, no project, no results.
  if not v_full then
    return jsonb_build_object(
      'found',          true,
      'reduced',        true,
      'status',         v_cert.status,
      'subject_type',   v_cert.subject_type,
      'issued_at',      v_cert.issued_at,
      'company',        v_cert.snapshot->'company',
      'revoked_at',     case when v_cert.status = 'revoked' then v_cert.revoked_at else null end,
      'revoke_reason',  case when v_cert.status = 'revoked' then v_cert.revoke_reason else null end
    );
  end if;

  -- Resolved by the unguessable token printed on the artifact → hand-picked safe payload.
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
