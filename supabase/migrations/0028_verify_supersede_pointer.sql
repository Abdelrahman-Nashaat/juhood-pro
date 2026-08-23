-- ============================================================================
-- 0028 — verify_certificate v5: the replacement certificate, named
--
-- A scan of a superseded certificate answered «صدرت نسخة أحدث؛ يُعتمد الإصدار الأحدث»
-- and stopped there. The reader — a client, or a municipality engineer checking a soil
-- report before a building permit — is holding paper that the page has just told them
-- not to rely on, with nothing to ask for instead. The pointer existed in the row
-- (`superseded_by`) and was simply never returned.
--
-- What is exposed, and why exactly this much:
--   • the replacement's cert_number and issued_at — enough to say "ask the lab for
--     JPR-CERT-2026-000NN issued on DD/MM/YYYY". A sequential number is worthless to
--     someone harvesting: looking it up returns the reduced payload (0020).
--   • NOT the replacement's verify_token. The opaque token stays the one and only key
--     to a full record, and an old document must not become a key to a newer one.
--
-- Chains are walked to the end (A→B→C reports C, not B), bounded at 10 hops: a reader
-- should not have to look up each link in turn, and an unbounded walk in a SECURITY
-- DEFINER function reachable by `anon` is a hang waiting for bad data to cause it.
-- ============================================================================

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
  v_next   public.certificates;
  v_target uuid;
  v_hop    int := 0;
  v_repl   jsonb := null;
begin
  if v_code = '' then
    return jsonb_build_object('found', false);
  end if;

  -- Rate cap, applied unconditionally (see 0020): callers that supply no IP all share
  -- one bucket rather than skipping the check.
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

  -- Walk to the end of the supersede chain. Bounded, and it stops the moment a link is
  -- missing or soft-deleted rather than reporting a document nobody can be handed.
  if v_cert.status = 'superseded' and v_cert.superseded_by is not null then
    -- An explicit cursor rather than reading v_next.superseded_by inside the query that
    -- also writes v_next: the two-step is unambiguous to read and cannot be broken by a
    -- later edit that reorders the assignment.
    v_target := v_cert.superseded_by;
    while v_target is not null and v_hop < 10 loop
      select * into v_next from public.certificates
        where id = v_target and deleted_at is null limit 1;
      exit when v_next.id is null;
      v_target := v_next.superseded_by;
      v_hop := v_hop + 1;
    end loop;
    if v_next.id is not null and v_next.id <> v_cert.id then
      v_repl := jsonb_build_object(
        'cert_number', v_next.cert_number,
        'issued_at',   v_next.issued_at,
        'status',      v_next.status
      );
    end if;
  end if;

  -- Guessable key (sequential cert number, or an internal serial) → authenticity only.
  if not v_full then
    return jsonb_build_object(
      'found',          true,
      'reduced',        true,
      'status',         v_cert.status,
      'subject_type',   v_cert.subject_type,
      'issued_at',      v_cert.issued_at,
      'company',        v_cert.snapshot->'company',
      'replacement',    v_repl,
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
    'replacement',    v_repl,
    'revoked_at',     case when v_cert.status = 'revoked' then v_cert.revoked_at else null end,
    'revoke_reason',  case when v_cert.status = 'revoked' then v_cert.revoke_reason else null end
  );
end $$;

grant execute on function public.verify_certificate(text, text, text) to anon, authenticated;
