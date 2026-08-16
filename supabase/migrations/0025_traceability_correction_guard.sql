-- Juhood Pro — Migration 0025: تصحيح أثر القياس بعد الاعتماد — إقفال المسار الخلفي.
--
-- الخلفية: بوابة إصدار الشهادة تطالب بـ`performed_date` وبجهاز معاير سارٍ يوم التنفيذ،
-- والإصدار يقع **بعد** الاعتماد — بينما التطبيق كان يجمّد الحقلين عند الاعتماد ولا مسار
-- «سحب اعتماد» في المنتج. فكان اختبارٌ اعتُمد ناقص الأثر لا يُشهَّد أبدًا. فُتح المسار الآن
-- في `lib/tests/traceability-edit.ts` بحدٍّ جديد: **الشهادة السارية** لا الاعتماد.
--
-- وهذه الهجرة تجعل قاعدة البيانات تقول ما يقوله التطبيق بالضبط. وإلّا بقيت فجوتان:
--   ١. سياسة RLS على `tests`/`test_equipment` مشروطة بـ`tests.enter` وحدها، وحارس 0007
--      يقفل `raw_inputs`/`computed`/`passed` على المعتمد ولا يذكر `performed_date`. أي أن
--      فنّيًّا يملك `tests.enter` كان يستطيع — عبر REST مباشرة — تغيير تاريخ تنفيذ اختبار
--      معتمد وأجهزته، فيقلب حكم التتبّع بعد توقيع المراجع. (فجوة سابقة لهذا التغيير.)
--   ٢. ولا شيء كان يمنع تغيير الأثر تحت **شهادة سارية**، ولقطتها موقَّعة بـ`content_hash`:
--      الوثيقة الصادرة تبقى كما هي بينما السجلّ الحيّ يخالفها بلا أثر للتغيير.
--
-- ملاحظة نطاق: الشرط يقتصر على تغيّر `performed_date` فعليًّا (و`test_equipment`)، فلا يمسّ
-- الحذف الناعم ولا أي تحديث آخر على صفّ الاختبار.

-- ===== هل على الاختبار شهادة سارية — مباشرةً أو داخل تقرير مُشهَّد يضمّه؟ =====
-- نظير `lib/tests/certified.ts` حرفًا بحرف. `security definer` كي يرى الشهادات بمعزل عن
-- صلاحية القارئ: غياب الرؤية ليس غيابًا للشهادة.
create or replace function public.test_has_valid_certificate(p_test_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.certificates c
     where c.status = 'valid' and c.deleted_at is null
       and (
            (c.subject_type = 'test' and c.subject_id = p_test_id)
         or (c.subject_type = 'report' and c.subject_id in (
              select rt.report_id from public.report_tests rt where rt.test_id = p_test_id))
       )
  );
$$;

-- ===== tests.performed_date =====
create or replace function public.tests_traceability_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.performed_date is distinct from old.performed_date then
    if public.test_has_valid_certificate(old.id) then
      raise exception 'forbidden: a valid certificate exists — revoke it before correcting the performed date'
        using errcode = '42501';
    end if;
    if old.status = 'approved' and not public.has_permission('tests.review') then
      raise exception 'forbidden: correcting an approved test''s performed date requires the tests.review permission'
        using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_tests_traceability_guard on public.tests;
create trigger trg_tests_traceability_guard before update on public.tests
  for each row execute function public.tests_traceability_guard();

-- ===== test_equipment =====
-- ‏يغطّي الإدراج والحذف والتحديث. الصفّ المرجعي في الحذف هو OLD وفي غيره NEW.
create or replace function public.test_equipment_traceability_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_test_id uuid := case when tg_op = 'DELETE' then old.test_id else new.test_id end;
  v_status  text;
begin
  -- ‏حذفٌ متتالٍ من حذف الاختبار نفسه: الأب زال، فلا أثرَ قياسٍ يُحمى هنا. بلا هذا الشرط
  -- ‏يصير حذف اختبارٍ مُشهَّد مستحيلًا لسببٍ يتحدث عن أجهزته.
  if not exists (select 1 from public.tests t where t.id = v_test_id) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if public.test_has_valid_certificate(v_test_id) then
    raise exception 'forbidden: a valid certificate exists — revoke it before changing the linked instruments'
      using errcode = '42501';
  end if;

  select t.status::text into v_status from public.tests t where t.id = v_test_id;
  if v_status = 'approved' and not public.has_permission('tests.review') then
    raise exception 'forbidden: changing an approved test''s instruments requires the tests.review permission'
      using errcode = '42501';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists trg_test_equipment_traceability_guard on public.test_equipment;
create trigger trg_test_equipment_traceability_guard
  before insert or update or delete on public.test_equipment
  for each row execute function public.test_equipment_traceability_guard();

-- ‏`test_has_valid_certificate` تعيش في `public`، وPostgREST يعرض كل دالة فيها على الـAPI
-- ‏تلقائيًّا لـ`anon`/`authenticated`. لا يستدعيها إلا الحارسان أعلاه — وهما SECURITY DEFINER
-- ‏فينفّذان بصلاحية المالك — فسحبُ التنفيذ يُغلق سطحَ تحقّقٍ من الشهادات بلا مقابل، وثغرة
-- ‏تعداد الشهادات (P0-1) ما زالت مفتوحة.
--
-- ⚠️ `from anon, authenticated` وحدها **لا تكفي**: بوستجرس يمنح EXECUTE لـ`PUBLIC` افتراضيًّا
-- ‏على كل دالة جديدة، والدوران يرثانه. جرّبتُها فبقي النداء المباشر ناجحًا. لا بدّ من `public`.
revoke execute on function public.test_has_valid_certificate(uuid) from public, anon, authenticated;
