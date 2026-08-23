-- ============================================================================
-- 0030 — هويّة المختبر الرسمية: ترخيصٌ واعتمادٌ ونطاقٌ، كلٌّ في مكانه
-- ============================================================================
--
-- ‏**العيب المُصلَح:** كان في `company_settings` حقلٌ واحد اسمه `accreditation_no`
-- ‏وعنوانه في الواجهة «رقم ترخيص/اعتماد المختبر»، ويُطبع على كل وثيقة بعبارة
-- «ترخيص المختبر». وهذان **شيئان مختلفان تمامًا**:
--
--   ‏• **رخصة مزاولة المختبر** — من جهةٍ حكومية (البلدية/الوزارة)، تقول إن المنشأة
--     ‏مصرَّحٌ لها بالعمل. يطلبها مراجع «بلدي» على تقرير التربة.
--   ‏• **شهادة الاعتماد** (GAC أو المركز السعودي للاعتماد) — تقول إن المختبر أُثبتت
--     ‏كفاءتُه الفنّية وفق ISO/IEC 17025 **لنطاقٍ محدَّد من الطرق**، ولها مدّة صلاحية،
--     ‏ولها قواعد مكتوبة صارمة لطريقة ذكرها على التقارير.
--
-- ‏فإدخال رقم اعتماد في الحقل القديم كان يطبعه تحت عنوان **خاطئ**، ويُسقط كلَّ ما
-- ‏تشترطه قواعد الاعتماد معه. وهذا على وثيقةٍ رسمية تُسلَّم لعميل وتُرفع لجهة حكومية.
--
-- ‏**المصدر الأوّليّ للقواعد:** `GAC TN 6.0` — «Policy on the Use of the GAC logo, GAC
-- ‏endorsement and references to accreditation»، الإصدار 5.1 بتاريخ 7 نوفمبر 2021.
-- ‏وما يفرضه ويترجم إلى أعمدةٍ هنا:
--
--   §4.2  ‏الادّعاء يُذكر **مقرونًا برقم شهادة الجهة** ⇒ `accreditation_cert_no`
--   §4.2  ‏وبالاسم **كما هو في وثيقة النطاق** (قد يخالف الاسم التجاري) ⇒ `accreditation_name`
--   §4.2  ‏وبالموقع المعتمَد المذكور في الوثيقة ⇒ `accreditation_location`
--   §4.2  ‏ولا يُدَّعى لمن **لم يُمنح** الاعتماد بعد (طالبُ اعتمادٍ ممنوع) ⇒ التواريخ
--   §4.2  ‏ولا يُدَّعى على وثيقةٍ **لا يقع أيٌّ من عملها** في النطاق ⇒ `accredited_scope`
--   §4.2  ‏وإن اجتمع معتمَدٌ وغيرُ معتمَد، **يُميَّز غيرُ المعتمَد بوضوح** ⇒ `accredited_scope`
--   §4.2  ‏والرمز **لا يُستنسخ**: يُستعمل ما زوّدت به الجهة نفسها ⇒ `accreditation_symbol_url`
--   AC 12 ‏والاعتماد يُعلَّق ويُسحب ⇒ `valid_from` / `valid_to`، والحكم عند **تاريخ الفحص**
--
-- ⚠️ ‏لا يُرسَم رمزُ اعتمادٍ في هذا النظام ولا يُولَّد. خانةُ رفعٍ فقط، تُملأ بالملفّ
-- ‏الذي تُرسله الجهة. رمزٌ مرسومٌ عندنا مخالفةٌ صريحة لـ§4.2 مهما بلغت مطابقته.
--
-- ‏**وأرامكو:** `SAES-A-114 §5.1.2` (إصدار 28/4/2004) يشترط أن تُجرى فحوص القبول
-- ‏«by a Saudi Aramco-approved independent testing agency». فرقمُ اعتماد المختبر لدى
-- ‏أرامكو هويّةٌ ثالثة مستقلّة عن الاثنتين ⇒ `aramco_vendor_no`.
--
-- ‏**غير مُتلِف:** العمود القديم `accreditation_no` **يبقى** — تُنقل قيمته إلى
-- ‏`lab_license_no` (وهو المعنى الذي كان يُطبع به فعلًا) ويُعلَّم مهجورًا. ولقطات
-- ‏الشهادات القديمة تحمل المفتاح القديم في JSON مجمَّد، فلا يمسّها شيء.
-- ============================================================================

alter table public.company_settings
  add column if not exists lab_license_no          text,
  add column if not exists lab_license_authority   text,
  add column if not exists accreditation_body      text,
  add column if not exists accreditation_cert_no   text,
  add column if not exists accreditation_name      text,
  add column if not exists accreditation_location  text,
  add column if not exists accreditation_standard  text,
  add column if not exists accreditation_valid_from date,
  add column if not exists accreditation_valid_to   date,
  add column if not exists accreditation_symbol_url text,
  add column if not exists accreditation_scope_url  text,
  add column if not exists aramco_vendor_no        text;

-- ‏الجهة قيمةٌ من قائمة مغلقة: نصٌّ حرّ هنا يعني رمزًا لا نعرف قواعده.
alter table public.company_settings drop constraint if exists company_settings_accreditation_body_chk;
alter table public.company_settings add constraint company_settings_accreditation_body_chk
  check (accreditation_body is null or accreditation_body in ('gac','sac'));

-- ‏نافذةُ صلاحيةٍ مقلوبة تجعل الاعتماد صالحًا أبدًا أو أبدًا — تُمنع عند المصدر.
alter table public.company_settings drop constraint if exists company_settings_accreditation_window_chk;
alter table public.company_settings add constraint company_settings_accreditation_window_chk
  check (accreditation_valid_from is null or accreditation_valid_to is null
         or accreditation_valid_from <= accreditation_valid_to);

comment on column public.company_settings.accreditation_no is
  'مهجور منذ 0030 — استُبدل بـ lab_license_no (رخصة المزاولة) وبحقول accreditation_* (الاعتماد). يبقى للتوافق مع لقطات الشهادات القديمة.';
comment on column public.company_settings.lab_license_no is
  'رقم رخصة مزاولة المختبر لدى الجهة الحكومية — يُطبع على كل وثيقة تحت عنوان «ترخيص المختبر».';
comment on column public.company_settings.accreditation_symbol_url is
  'رمز الاعتماد كما زوّدت به الجهة نفسها (GAC TN 6.0 §4.2). لا يُرسَم ولا يُولَّد.';

-- ‏نقلٌ لمعنى القيمة القديمة إلى عمودها الصحيح. القيمة كانت تُطبع «ترخيص المختبر»،
-- ‏فمكانها الصحيح هو رخصة المزاولة لا شهادة الاعتماد.
update public.company_settings
   set lab_license_no = accreditation_no
 where lab_license_no is null and accreditation_no is not null;

-- ============================================================================
-- ‏نطاق الاعتماد — طريقةً طريقة
-- ============================================================================
-- ‏الاعتماد **ليس صفةً للمختبر** بل لطرقٍ بعينها في وثيقة النطاق. ومختبرٌ معتمَد
-- ‏لتحليل المناخل قد لا يكون معتمدًا لقرص التحميل. فبلا هذا الجدول يصير كلُّ ادّعاءٍ
-- ‏على كلّ وثيقة إمّا ناقصًا أو كاذبًا، وكلاهما يخالف §4.2.
--
-- ‏والصفّ الغائب يعني «خارج النطاق» — وهو التخلّف الآمن: لا يُدَّعى ما لم يُثبَت.
create table if not exists public.accredited_scope (
  test_key    text primary key,
  standard    text,                    -- ‏الطريقة كما وردت في وثيقة النطاق حرفيًّا
  valid_from  date,
  valid_to    date,
  note        text,
  updated_by  uuid references public.employees(id),
  updated_at  timestamptz not null default now(),
  constraint accredited_scope_window_chk
    check (valid_from is null or valid_to is null or valid_from <= valid_to)
);

comment on table public.accredited_scope is
  'الطرق المشمولة بوثيقة نطاق الاعتماد. صفٌّ غائب = خارج النطاق (تخلّفٌ آمن). GAC TN 6.0 §4.2.';

drop trigger if exists trg_accredited_scope_updated on public.accredited_scope;
create trigger trg_accredited_scope_updated before update on public.accredited_scope
  for each row execute function public.set_updated_at();
drop trigger if exists trg_accredited_scope_audit on public.accredited_scope;
create trigger trg_accredited_scope_audit after insert or update or delete on public.accredited_scope
  for each row execute function public.audit_trigger();

alter table public.accredited_scope enable row level security;

-- ‏القراءة لكل موظّف: الوثيقة التي يطبعها تعتمد على هذا الجدول، فمنعُ قراءته يعني
-- ‏وثيقةً تُطبع بلا علامةٍ يستحقّها المختبر.
drop policy if exists accredited_scope_read on public.accredited_scope;
create policy accredited_scope_read on public.accredited_scope
  for select to authenticated using (true);

-- ‏الكتابة بصلاحية إدارة الموظّفين — نفس بوّابة `company_settings`، لأن هذا امتدادها.
drop policy if exists accredited_scope_write on public.accredited_scope;
create policy accredited_scope_write on public.accredited_scope
  for all to authenticated
  using (public.has_permission('employees.manage'))
  with check (public.has_permission('employees.manage'));

-- ============================================================================
-- ‏لقطة الشهادة تحمل هويّة اليوم كاملةً
-- ============================================================================
-- ‏اللقطة تُجمَّد ببصمة SHA-256، وهي ما يراه ماسحُ الرمز بعد سنوات. فإن لم تحمل حالة
-- ‏الاعتماد **يوم الإصدار**، صارت شهادةٌ صدرت تحت اعتمادٍ ساري لا تُثبت ذلك، وصارت
-- ‏أخرى صدرت بلا اعتماد لا تُميَّز عنها. وكلاهما يهدم الغرض من التجميد.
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

  loop
    v_token := replace(gen_random_uuid()::text, '-', '') || substr(replace(gen_random_uuid()::text,'-',''), 1, 8);
    exit when not exists (select 1 from public.certificates where verify_token = v_token);
  end loop;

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
      -- ‏المهجور يبقى في اللقطة لأن شهاداتٍ سابقة تحمله، فيقرأ القارئُ المفتاح نفسه.
      'accreditation_no', v_co.accreditation_no,
      'lab_license_no',   v_co.lab_license_no,
      'lab_license_authority', v_co.lab_license_authority,
      'aramco_vendor_no', v_co.aramco_vendor_no,
      'accreditation', case when v_co.accreditation_body is null then null else
        jsonb_strip_nulls(jsonb_build_object(
          'body',       v_co.accreditation_body,
          'cert_no',    v_co.accreditation_cert_no,
          'name',       v_co.accreditation_name,
          'location',   v_co.accreditation_location,
          'standard',   v_co.accreditation_standard,
          'valid_from', v_co.accreditation_valid_from,
          'valid_to',   v_co.accreditation_valid_to
        )) end,
      'slogan',           v_co.slogan_ar
    ))
  );
  v_hash := encode(digest(convert_to(v_snap::text, 'UTF8'), 'sha256'), 'hex');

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
