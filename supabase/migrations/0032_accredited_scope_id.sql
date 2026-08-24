-- ============================================================================
-- 0032 — ‏`accredited_scope` بمفتاحٍ اصطناعيّ: مُشغِّل التدقيق كان يُسقط كل إدخال
-- ============================================================================
--
-- ‏**العيب:** أُنشئ الجدول في 0030 بمفتاحٍ أساسيٍّ نصّيّ (`test_key`)، وعليه
-- `audit_trigger()` ‏كبقيّة الجداول. وتلك الدالّة تكتب `new.id::text` — فكل إدخالٍ
-- ‏كان يسقط بـ`42703: record "new" has no field "id"`. أي أن زرّ «حفظ النطاق» في
-- ‏صفحة الإعدادات كان **يفشل دائمًا** بخطأ Postgres خام، والميزة كلّها معطَّلة.
--
-- ‏ولم يكشفه شيء ممّا كان: سبعة عشر اختبار وحدة تُثبت صحّة **القرار** على بيانات في
-- ‏الذاكرة، ولا واحد منها يمرّ بقاعدة بيانات. كشفه أوّلُ تشغيلٍ حاول أن يُفعِّل المسار
-- ‏الموجب فعلًا على بيئة الاختبار — `scripts/verify-accreditation-print.mjs`.
--
-- ‏**الدرس المسجَّل:** جدولٌ جديد عليه `audit_trigger` **يجب** أن يحمل `id uuid`.
-- ‏والمفتاح الطبيعيّ يبقى فريدًا بقيدٍ منفصل، فلا يتكرّر فحصٌ في النطاق.
--
-- ‏غير مُتلِف: الجدول فارغٌ في الإنتاج وبيئة الاختبار كليهما (تُحقِّق منه قبل التنفيذ).
-- ============================================================================

alter table public.accredited_scope drop constraint if exists accredited_scope_pkey;
alter table public.accredited_scope add column if not exists id uuid not null default gen_random_uuid();
alter table public.accredited_scope add primary key (id);
alter table public.accredited_scope add constraint accredited_scope_test_key_key unique (test_key);

comment on column public.accredited_scope.id is
  'مفتاح اصطناعيّ — audit_trigger() تكتب new.id، فجدولٌ مُدقَّق بلا هذا العمود يسقط كل إدخال فيه.';
