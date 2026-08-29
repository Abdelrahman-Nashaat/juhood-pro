-- Juhood Pro — Migration 0036: خريطةُ صلاحيات الحذف تصير **جدولًا يُضاف إليه**،
-- ‏لا `case` يُعاد كتابتُها كاملةً في كل هجرة فتسقط منها أسطرُ من سبقها.
--
-- ‏**كيف انكشف:** هجرةُ `0035` تقول للمحاسب «احذف الدفعات أوّلًا». فمشيتُ المخرجَ الذي
-- ‏تَعِد به الرسالة بدل افتراضه، فرجع: `unknown entity payments`.
--
-- ‏والسبب أنّ `_entity_delete_perm` أُعيد تعريفُها **بالكامل** في ستّ هجرات، وكلُّ مرّة
-- ‏من نسخةٍ في ذهن كاتبها لا من النسخة الحيّة:
--   0003 ‏أضافت `invoices` و`payments` · 0006 ‏أعادت الكتابة فأسقطتهما وأضافت `equipment`
--   0009 ‏أضافت `reports` و`report_attachments` · 0021 ‏أضافت `borehole_strata`
--   0033 ‏أعادت الكتابة من قاعدةٍ قديمة فأسقطت **أربعًا**: `borehole_strata` و`equipment`
--        ‏و`reports` و`report_attachments` — وأضافت `client_agreements`.
--
-- ‏فالخريطةُ الحيّة سبعةُ مدخلات، والتطبيق ينادي **أحدَ عشرَ** كيانًا. أي أنّ خمسةَ أزرارِ
-- ‏حذفٍ حقيقيّة — الفاتورة · الدفعة · الجهاز · التقرير · طبقةُ الجسّة — كانت تُظهر
-- ‏«تعذّر تنفيذ العملية» **دائمًا**، لأنّ `unknown entity` ليست عربيّة فتسقط إلى الرسالة
-- ‏العامّة. لا شيء يحمرّ في أي بوابة: الدالّة سليمة، والسياسات سليمة، والمفقود سطرٌ.
--
-- ‏والعلاج ليس سطرًا سابعًا وثامنًا في `case` تُعاد كتابتها مرّةً سابعة. العلاج أن يصير
-- ‏الشكلُ نفسُه **غيرَ قابلٍ للإسقاط**: صفوفٌ تُضاف بـ`on conflict do nothing`، فالهجرة
-- ‏التالية تُضيف كيانَها ولا تملك أن تمسّ ما قبله.

create table if not exists public.entity_delete_perms (
  entity     text primary key,
  permission text not null
);
alter table public.entity_delete_perms enable row level security;
-- ‏تُقرأ من داخل `_entity_delete_perm` وهي `security definer`؛ ولا حاجةَ لقراءةٍ مباشرة
-- ‏من العميل، فلا سياسةَ سماحٍ — والجدولُ إعدادٌ لا بيانات.

insert into public.entity_delete_perms(entity, permission) values
  ('clients',            'clients.manage'),
  ('projects',           'projects.manage'),
  ('boreholes',          'projects.manage'),
  ('borehole_strata',    'projects.manage'),
  ('service_requests',   'requests.delete'),
  ('samples',            'requests.delete'),
  ('tests',              'requests.delete'),
  ('equipment',          'equipment.manage'),
  ('reports',            'reports.delete'),
  ('report_attachments', 'reports.edit'),
  ('invoices',           'finance.manage'),
  ('payments',           'finance.manage'),
  ('client_agreements',  'finance.manage')
on conflict (entity) do update set permission = excluded.permission;

-- ‏`stable` لا `immutable`: صارت تقرأ صفًّا. و`security definer` لتُقرأ الخريطة رغم RLS.
create or replace function public._entity_delete_perm(p_entity text)
returns text language sql stable security definer set search_path = public as $$
  select permission from public.entity_delete_perms where entity = p_entity;
$$;
