-- ============================================================================
-- 0039 — ‏كبحُ تكرار المسح كان لا يقع على الرمز المطبوع إطلاقًا
-- ============================================================================
--
-- ‏عيبٌ أدخلتُه في 0038 وأنا أُغلق بابَ الإغراق، فتركتُه مفتوحًا: شرطُ الكبح كان
-- ‏يقارن **النصَّ المُدخَل** بعمود `cert_number`، والإدخالُ يكتب في ذلك العمود **رقمَ
-- ‏الشهادة**. فالمسحُ بالرمز المطبوع (`verify_token`، أربعون محرفًا) لا يطابق صفًّا
-- ‏قطّ ⇒ الكبحُ يعمل للمجهول وحدَه، ولا يعمل في الحالة التي كُتب من أجلها.
--
-- ‏والأثرُ هو بعينه ما أردتُ منعه: رمزٌ مسرَّب يُمسح ملايين المرّات يكتب ملايين الصفوف.
--
-- ‏فصار التطابقُ على `certificate_id`، والإدخالُ عبارةً واحدة `insert … where not exists`.
-- ‏وبقيةُ الدالّة كما هي حرفًا.
-- ============================================================================

create or replace function public.verify_certificate(
  p_code text,
  p_ip   text default null,
  p_ua   text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_code    text := btrim(coalesce(p_code, ''));
  v_cert    public.certificates;
  v_bucket  text;
  v_full    boolean := false;   -- true only when resolved by the opaque token
  v_guesses int;
  v_next    public.certificates;
  v_target  uuid;
  v_hop     int := 0;
  v_repl    jsonb := null;
  -- ‏سقفُ التخمين وحدَه. المسحُ بالرمز المطبوع لا يمرّ من هنا.
  c_guess_cap constant int := 60;
begin
  if v_code = '' then
    return jsonb_build_object('found', false);
  end if;

  v_bucket := coalesce(nullif(btrim(coalesce(p_ip, '')), ''), '(no-ip)');

  -- ‏(١) الرمزُ المطبوع أوّلًا — **قبل أيّ عدّ**. من يحمله مخوَّلٌ بحكم حمله إيّاه.
  select * into v_cert from public.certificates
    where verify_token = v_code and deleted_at is null limit 1;

  if v_cert.id is not null then
    v_full := true;
  else
    -- ‏(٢) ما ليس رمزًا مطبوعًا فهو تخمينٌ محتمَل: يُعدّ **ذرّيًّا** قبل أن يُبحث عنه.
    insert into public.verify_guess_counters as g (bucket, day, n)
      values (v_bucket, public.riyadh_today(), 1)
      on conflict (bucket, day) do update set n = g.n + 1
      returning g.n into v_guesses;

    -- ‏كنسٌ رخيص: لا يقع إلّا عند أوّل محاولةٍ في اليوم لهذا الدلو.
    if v_guesses = 1 then
      delete from public.verify_guess_counters where day < public.riyadh_today() - 7;
    end if;

    if v_guesses > c_guess_cap then
      return jsonb_build_object('found', false, 'rate_limited', true);
    end if;

    select * into v_cert from public.certificates
      where upper(cert_number) = upper(v_code) and deleted_at is null limit 1;
    if v_cert.id is null then
      select * into v_cert from public.certificates
        where upper(subject_serial) = upper(v_code) and deleted_at is null
        order by (status = 'valid') desc, issued_at desc limit 1;
    end if;
  end if;

  /*
   * ‏**كبحُ التكرار — يُطابَق على الشهادة لا على النصّ المُدخَل.**
   *
   * ‏كان الشرطُ `cert_number = left(v_code,80)`، والإدخالُ يكتب `cert_number` **رقمَ
   * ‏الشهادة**. فحين يُفتح السجلُّ بالرمز المطبوع يكون `v_code` هو `verify_token`
   * (‏أربعون محرفًا) ولا صفَّ يحمله في ذلك العمود ⇒ **لا يُطابِق شيئًا أبدًا، والكبحُ لا
   * ‏يقع في الحالة التي كُتب من أجلها بعينها**: رمزٌ مطبوعٌ مسرَّب يُمسح مليون مرّة
   * ‏فيكتب مليون صفّ.
   *
   * ‏فصار التطابقُ على `certificate_id` للمعروف، وعلى النصّ للمجهول (‏`not_found` لا
   * ‏شهادةَ له). و`insert … select … where not exists` **عبارةٌ واحدة**: سباقٌ نادرٌ
   * ‏يكتب صفًّا زائدًا لا أكثر — وهذا سجلٌّ لا حارسُ حماية، فالحدُّ الحقيقيّ في العدّاد.
   */
  if v_cert.id is null then
    insert into public.certificate_scans(cert_number, result, ip, user_agent)
    select left(v_code, 80), 'not_found', v_bucket, p_ua
    where not exists (
      select 1 from public.certificate_scans s
       where s.ip = v_bucket
         and s.certificate_id is null
         and s.cert_number = left(v_code, 80)
         and s.created_at > now() - interval '1 minute'
    );
    return jsonb_build_object('found', false);
  end if;

  insert into public.certificate_scans(certificate_id, cert_number, result, ip, user_agent)
  select v_cert.id, v_cert.cert_number, v_cert.status::text, v_bucket, p_ua
  where not exists (
    select 1 from public.certificate_scans s
     where s.ip = v_bucket
       and s.certificate_id = v_cert.id
       and s.created_at > now() - interval '1 minute'
  );

  -- Walk to the end of the supersede chain. Bounded, and it stops the moment a link is
  -- missing or soft-deleted rather than reporting a document nobody can be handed.
  if v_cert.status = 'superseded' and v_cert.superseded_by is not null then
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
      'accreditation',  v_cert.snapshot->'accreditation',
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
    'accreditation',  v_cert.snapshot->'accreditation',
    'decision_rule',  v_cert.snapshot->'decision_rule',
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

revoke all on function public.verify_certificate(text, text, text) from public;
revoke all on function public.verify_certificate(text, text, text) from anon;
revoke all on function public.verify_certificate(text, text, text) from authenticated;
grant execute on function public.verify_certificate(text, text, text) to service_role;
