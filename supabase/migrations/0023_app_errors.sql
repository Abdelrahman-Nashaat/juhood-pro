-- ============================================================================
-- 0023 — صندوق أخطاء التشغيل (P0-4 «الرصد»)
--
-- المشكلة المعالَجة، حرفيًّا: خطأ في الإنتاج **لا يُرى إلا إذا اشتكى مستخدم على
-- واتساب**. سجلّات Vercel تحتوي الخطأ فعلًا، لكن لا أحد في المختبر يفتحها، ولا
-- إشعار يخرج منها. هذا الجدول يجعل الخطأ مرئيًّا **داخل المنتج** لمن يملك
-- `audit.view`، ويُشعر المدير عند ظهور بصمة خطأ جديدة.
--
-- قرارات مقصودة:
--   • صفٌّ لكل **حدوث** لا لكل مجموعة. التجميع يتمّ بالعرض عبر `fingerprint`.
--     السبب: `ref` و`digest` مفاتيح بحثٍ لحادثة بعينها — «الرمز الذي رآه المستخدم
--     على الشاشة» لا يمكن إيجاده إن احتفظنا بآخر حدوث فقط.
--   • الاحتفاظ محدود بالتشذيب اليومي (cron الثالثة فجرًا) — لا نموّ بلا سقف.
--   • الكتابة بدور الخدمة حصرًا (لا سياسة insert أصلًا). القراءة للمدير/`audit.view`.
--   • `stack` و`context` **مُعتَّمان قبل الكتابة** في `src/lib/observability/log.ts`
--     (لا أجسام طلبات، ولا أخطاء مزوّد خامّة، ولا قيم مفاتيح سرّية).
--
-- ملاحظة مثبتة تجريبيًّا على بناء إنتاجي (لا تُخمَّن): Next يولّد `digest` لأخطاء
-- تصيير الصفحات (RSC) فقط — وهو نفسه الذي يظهر للمستخدم في حدّ الخطأ. أخطاء
-- معالِجات المسارات وإجراءات الخادم تصل بلا `digest` إطلاقًا؛ لذلك نصدر `ref`
-- خاصًّا بنا لكل حادثة، وهو ما يُبحث به دائمًا.
-- ============================================================================

create table if not exists public.app_errors (
  id              uuid primary key default gen_random_uuid(),
  occurred_at     timestamptz not null default now(),
  level           text not null default 'error' check (level in ('error','warn')),
  source          text not null check (source in ('request','action','job','client')),
  event           text not null,
  message         text not null,
  ref             text not null unique,
  digest          text,
  fingerprint     text not null,
  route           text,
  method          text,
  stack           text,
  employee_id     uuid references public.employees(id) on delete set null,
  deployment      text,
  context         jsonb not null default '{}'::jsonb,
  acknowledged_at timestamptz,
  acknowledged_by uuid references public.employees(id) on delete set null
);

create index if not exists app_errors_recent_idx on public.app_errors(occurred_at desc);
create index if not exists app_errors_group_idx  on public.app_errors(fingerprint, occurred_at desc);
create index if not exists app_errors_digest_idx on public.app_errors(digest) where digest is not null;
create index if not exists app_errors_open_idx   on public.app_errors(occurred_at desc) where acknowledged_at is null;

alter table public.app_errors enable row level security;

-- القراءة: المدير أو من يملك `audit.view` (نفس بوّابة سجلّ التدقيق — صلاحية إدارية
-- قائمة، ولا داعي لاختراع صلاحية ثانية لا تختلف عنها سلوكيًّا).
drop policy if exists app_errors_select on public.app_errors;
create policy app_errors_select on public.app_errors for select to authenticated
  using ((select public.is_manager()) or (select public.has_permission('audit.view')));

-- التأشير كـ«مُعالَج» هو التعديل الوحيد المسموح من الواجهة.
drop policy if exists app_errors_ack on public.app_errors;
create policy app_errors_ack on public.app_errors for update to authenticated
  using ((select public.is_manager()) or (select public.has_permission('audit.view')))
  with check ((select public.is_manager()) or (select public.has_permission('audit.view')));

-- لا سياسة insert/delete: الكتابة بدور الخدمة فقط، والحذف بالتشذيب المجدول.
revoke insert, delete on public.app_errors from anon, authenticated;
