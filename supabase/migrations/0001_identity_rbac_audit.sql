-- Juhood Pro — Migration 0001: identity, RBAC, audit log
-- Idempotent where cheap. Applied via Supabase Management API.

create extension if not exists pgcrypto;

-- ===== Enums =====
do $$ begin
  create type app_role as enum ('manager','engineer','technician','accountant');
exception when duplicate_object then null;
end $$;

-- ===== updated_at trigger helper =====
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ===== employees (app users; 1:1 with auth.users) =====
create table if not exists public.employees (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  email       text not null unique,
  phone       text,
  role        app_role not null default 'technician',
  job_title   text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references public.employees(id),
  deleted_at  timestamptz
);
drop trigger if exists trg_employees_updated on public.employees;
create trigger trg_employees_updated before update on public.employees
  for each row execute function public.set_updated_at();

-- ===== permissions catalog =====
create table if not exists public.permissions (
  key         text primary key,
  description text not null,
  category    text not null
);

-- role default permissions
create table if not exists public.role_permissions (
  role           app_role not null,
  permission_key text not null references public.permissions(key) on delete cascade,
  primary key (role, permission_key)
);

-- per-employee overrides (grant/revoke over the role default)
create table if not exists public.employee_permissions (
  employee_id    uuid not null references public.employees(id) on delete cascade,
  permission_key text not null references public.permissions(key) on delete cascade,
  granted        boolean not null,
  granted_by     uuid references public.employees(id),
  created_at     timestamptz not null default now(),
  primary key (employee_id, permission_key)
);

-- ===== SECURITY DEFINER helpers (bypass RLS to avoid policy recursion) =====
create or replace function public.is_active_employee()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.employees
    where id = auth.uid() and is_active and deleted_at is null);
$$;

create or replace function public.current_employee_role()
returns app_role language sql stable security definer set search_path = public as $$
  select role from public.employees
    where id = auth.uid() and is_active and deleted_at is null;
$$;

create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'manager' from public.employees
    where id = auth.uid() and is_active and deleted_at is null), false);
$$;

-- role default unless overridden per-employee
create or replace function public.has_permission(p_key text)
returns boolean language sql stable security definer set search_path = public as $$
  with me as (
    select id, role from public.employees
    where id = auth.uid() and is_active and deleted_at is null
  )
  select coalesce(
    (select ep.granted from public.employee_permissions ep, me
       where ep.employee_id = me.id and ep.permission_key = p_key),
    (select true from public.role_permissions rp, me
       where rp.role = me.role and rp.permission_key = p_key),
    false
  );
$$;

-- ===== audit log (append-only; written by service-role/definer only) =====
create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.employees(id),
  action      text not null,
  entity_type text not null,
  entity_id   text,
  summary     text,
  before      jsonb,
  after       jsonb,
  ip          text,
  created_at  timestamptz not null default now()
);
create index if not exists audit_log_entity_idx on public.audit_log(entity_type, entity_id);
create index if not exists audit_log_actor_idx  on public.audit_log(actor_id, created_at desc);

-- ===== auto-create employee profile on new auth user =====
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.employees (id, full_name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce((new.raw_user_meta_data->>'role')::app_role, 'technician')
  )
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===== RLS =====
alter table public.employees            enable row level security;
alter table public.permissions          enable row level security;
alter table public.role_permissions     enable row level security;
alter table public.employee_permissions enable row level security;
alter table public.audit_log            enable row level security;

-- employees: any active employee reads the directory; only manager writes
drop policy if exists employees_select on public.employees;
create policy employees_select on public.employees for select to authenticated
  using (public.is_active_employee());
drop policy if exists employees_insert on public.employees;
create policy employees_insert on public.employees for insert to authenticated
  with check (public.is_manager());
drop policy if exists employees_update on public.employees;
create policy employees_update on public.employees for update to authenticated
  using (public.is_manager()) with check (public.is_manager());
drop policy if exists employees_delete on public.employees;
create policy employees_delete on public.employees for delete to authenticated
  using (public.is_manager());

-- permissions + role_permissions: readable by all authenticated; manager writes
drop policy if exists perms_select on public.permissions;
create policy perms_select on public.permissions for select to authenticated using (true);
drop policy if exists perms_manage on public.permissions;
create policy perms_manage on public.permissions for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

drop policy if exists roleperms_select on public.role_permissions;
create policy roleperms_select on public.role_permissions for select to authenticated using (true);
drop policy if exists roleperms_manage on public.role_permissions;
create policy roleperms_manage on public.role_permissions for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- employee_permissions: self or manager reads; manager writes
drop policy if exists empperms_select on public.employee_permissions;
create policy empperms_select on public.employee_permissions for select to authenticated
  using (employee_id = auth.uid() or public.is_manager());
drop policy if exists empperms_manage on public.employee_permissions;
create policy empperms_manage on public.employee_permissions for all to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- audit_log: manager or own actor reads; no client writes (service-role only)
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated
  using (public.is_manager() or actor_id = auth.uid());

-- ===== seed: permissions catalog =====
insert into public.permissions(key, description, category) values
  ('requests.create','إنشاء طلبات اختبار','requests'),
  ('requests.edit','تعديل الطلبات','requests'),
  ('requests.delete','حذف الطلبات','requests'),
  ('tests.enter','إدخال نتائج الاختبارات','tests'),
  ('tests.review','مراجعة واعتماد نتائج الاختبارات','tests'),
  ('reports.create','إنشاء التقارير','reports'),
  ('reports.edit','تعديل التقارير','reports'),
  ('reports.delete','حذف التقارير','reports'),
  ('reports.approve','اعتماد التقارير وإصدار الشهادة','reports'),
  ('clients.manage','إدارة العملاء','clients'),
  ('finance.view','عرض المبالغ والمدفوعات','finance'),
  ('finance.manage','إدارة المبالغ والدفعات والفواتير','finance'),
  ('employees.manage','إدارة الموظفين والصلاحيات','admin'),
  ('audit.view','عرض سجل التدقيق','admin')
on conflict (key) do nothing;

-- ===== seed: role defaults =====
insert into public.role_permissions(role, permission_key)
  select 'manager'::app_role, key from public.permissions
on conflict do nothing;

insert into public.role_permissions(role, permission_key) values
  ('engineer','requests.create'),('engineer','requests.edit'),
  ('engineer','tests.enter'),('engineer','tests.review'),
  ('engineer','reports.create'),('engineer','reports.edit'),('engineer','reports.approve'),
  ('engineer','clients.manage')
on conflict do nothing;

insert into public.role_permissions(role, permission_key) values
  ('technician','tests.enter'),('technician','reports.create')
on conflict do nothing;

insert into public.role_permissions(role, permission_key) values
  ('accountant','finance.view'),('accountant','finance.manage'),('accountant','clients.manage')
on conflict do nothing;
