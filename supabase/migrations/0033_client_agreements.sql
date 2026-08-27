-- ============================================================================
-- 0033 — المبلغ المتّفق عليه مع العميل: يراه المحاسب وحده
-- ============================================================================
--
-- ‏**الطلب:** م. حمزة عبر واتساب — «عند إضافة العميل يُدخَل معه **المبلغ**، والمبلغ
-- ‏**يظهر للمحاسب فقط**، ويتتبّع النظام الدفعات ويسمح بتحديد **عدد الأقساط**».
--
-- ‏كان الموجود نصفَه: الفواتير والدفعات والأقساط مبنيّة (`invoices` · `payments` ·
-- `installments`)، ‏لكن **المبلغ المتّفق عليه مع العميل نفسه** لا مكان له. فكان المحاسب
-- ‏يعرف ما فُوتِر ولا يعرف ما اتُّفق عليه — ولا سبيل لأن يقول النظام «بقي كذا».
--
-- ‏**ولماذا جدولٌ منفصل لا عمودٌ في `clients`:** «يظهر للمحاسب فقط» شرطُ **وصولٍ** لا
-- ‏شرطُ عرض. وPostgres في Supabase يشغّل الجميع بدور `authenticated` واحد، فامتيازُ
-- ‏عمودٍ لا يفرّق بين محاسبٍ وفنّي. أمّا صفوفُ جدولٍ مستقلّ فتُحكَم بـRLS على
-- `has_permission('finance.view')` ‏فعلًا — فحتى استدعاءٌ مباشر بمفتاح فنّيٍّ لا يُرجع
-- ‏شيئًا. وإخفاءٌ في الواجهة وحدها ليس إخفاءً.
--
-- ‏**اتّفاقٌ واحد لكل عميل** (`unique`): «المبلغ المتّفق عليه» في هذا السياق قيمةُ
-- ‏التعاقد القائم. وتعديلُه يُسجَّل في `audit_log` بقيمته قبلَ وبعد، فتاريخُه محفوظ.
-- ============================================================================

create table if not exists public.client_agreements (
  id                 uuid primary key default gen_random_uuid(),
  client_id          uuid not null references public.clients(id) on delete cascade,
  agreed_amount      numeric(14,2) not null check (agreed_amount >= 0),
  currency           text not null default 'SAR' check (currency in ('SAR')),
  -- ‏عدد الأقساط المتّفق عليه — طلبٌ صريح. `null` يعني دفعةً واحدة.
  installments_count integer check (installments_count between 1 and 60),
  notes              text,
  deleted_at         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  created_by         uuid references public.employees(id)
);

-- ‏اتّفاقٌ قائمٌ واحد لكل عميل؛ والمحذوف لا يمنع إنشاء بديل.
create unique index if not exists client_agreements_client_uniq
  on public.client_agreements (client_id) where deleted_at is null;

create trigger trg_client_agreements_updated before update on public.client_agreements
  for each row execute function public.set_updated_at();

create trigger trg_client_agreements_audit after insert or update or delete on public.client_agreements
  for each row execute function public.audit_trigger();

alter table public.client_agreements enable row level security;

-- ‏القراءة لمن يرى المال. لا استثناء للمدير هنا: صلاحيته تشمل `finance.view` أصلًا.
drop policy if exists client_agreements_select on public.client_agreements;
create policy client_agreements_select on public.client_agreements
  for select using ((select public.has_permission('finance.view')) and deleted_at is null);

drop policy if exists client_agreements_insert on public.client_agreements;
create policy client_agreements_insert on public.client_agreements
  for insert with check ((select public.has_permission('finance.manage')));

drop policy if exists client_agreements_update on public.client_agreements;
create policy client_agreements_update on public.client_agreements
  for update using ((select public.has_permission('finance.manage')))
  with check ((select public.has_permission('finance.manage')));

/*
 * ‏**الحذف يمرّ بـ`app_soft_delete` لا بتحديثٍ مباشر.**
 *
 * ‏قِسْتُه ولم أفترضه: تحديثٌ يضع `deleted_at` يرسب بـ42501 «new row violates row-level
 * ‏security policy» — لأن سياسةَ القراءة تشترط `deleted_at is null`، فالصفُّ **بعد**
 * ‏التحديث يخرج من نطاق الرؤية. وهذا هو نفسه سلوكُ بقيّة جداول النظام، ولذلك وُجدت
 * `app_soft_delete` ‏أصلًا. فيُسجَّل الجدول في خريطة الصلاحيات ويُستعمل الإجراءُ نفسه.
 */
create or replace function public._entity_delete_perm(p_entity text)
returns text language sql immutable as $$
  select case p_entity
    when 'clients'            then 'clients.manage'
    when 'projects'           then 'projects.manage'
    when 'boreholes'          then 'projects.manage'
    when 'service_requests'   then 'requests.delete'
    when 'samples'            then 'requests.delete'
    when 'tests'              then 'requests.delete'
    when 'client_agreements'  then 'finance.manage'
  end;
$$;

comment on table public.client_agreements is
  'المبلغ المتّفق عليه مع العميل وعدد أقساطه — مرئيّ لحاملي finance.view وحدهم (طلب المالك عبر واتساب).';
