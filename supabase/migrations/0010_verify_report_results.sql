-- Juhood Pro — Migration 0010: expose an APPROVED report/study certificate's headline on the
-- public verification page. The report snapshot stores ONLY Tier-A certified results (built by
-- issueCertificateForReportAction from the frozen approval_snapshot), so surfacing them is safe.
-- Additive: re-creates verify_certificate adding report_type/report_tests to the hand-picked
-- payload; everything else is byte-for-byte identical to 0008.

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
    -- test-certificate headline facts (Tier-A certified results only)
    'test_type',      v_cert.snapshot->>'test_type',
    'standard',       v_cert.snapshot->>'standard',
    'sample_code',    v_cert.snapshot->>'sample_code',
    'results',        v_cert.snapshot->'results',
    'passed',         v_cert.snapshot->'passed',
    -- report/study-certificate headline facts (Tier-A certified, per-test breakdown)
    'report_type',    v_cert.snapshot->>'report_type',
    'report_tests',   v_cert.snapshot->'report_tests',
    'content_hash',   v_cert.content_hash,
    'revoked_at',     case when v_cert.status = 'revoked' then v_cert.revoked_at else null end,
    'revoke_reason',  case when v_cert.status = 'revoked' then v_cert.revoke_reason else null end
  );
end $$;

grant execute on function public.verify_certificate(text, text, text) to anon, authenticated;
