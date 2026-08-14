-- 0022 — the public verification page tells you WHEN the test was performed.
--
-- Until now `verify_certificate` returned `issued_at` only. A client scanning the QR on a
-- compaction certificate could confirm the document was genuine but not which day's work it
-- attested to — so it could not be matched to a pour, a layer, or a chainage. ISO 17025
-- §7.8.2.1(g) puts the date of performance in the report; this puts it in the verification.
--
-- Added ONLY to the full payload (resolved by the unguessable `verify_token` printed on the
-- artifact). The reduced payload — returned for guessable keys such as the sequential
-- certificate number — deliberately stays authenticity-only: adding a date there would hand
-- someone walking `JPR-CERT-2026-00001..N` a work-schedule of the lab's clients.
--
-- Reads the snapshot, never a live join: the certificate attests to what was frozen at
-- issuance, and a later edit of the test must not change what a certificate says.
-- Certificates issued before this returns null here, which the page renders as «—».

create or replace function public.verify_certificate(p_code text, p_ip text default null, p_ua text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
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
  -- someone walking the number space: no client, no project, no results, no dates of work.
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
    'performed_date', v_cert.snapshot->>'performed_date',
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
end $function$;
