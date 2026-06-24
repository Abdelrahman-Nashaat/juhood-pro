-- Juhood Pro — Migration 0004: effective-permissions RPC for UI gating
-- Single source of truth that mirrors has_permission() exactly (override wins over
-- role default). The UI uses this to show/hide actions; the DB RLS still enforces.
create or replace function public.my_permissions()
returns setof text language sql stable security definer set search_path = public as $$
  with me as (
    select id, role from public.employees
    where id = auth.uid() and is_active and deleted_at is null
  )
  select p.key
  from public.permissions p, me
  where coalesce(
    (select ep.granted from public.employee_permissions ep
       where ep.employee_id = me.id and ep.permission_key = p.key),
    (select true from public.role_permissions rp
       where rp.role = me.role and rp.permission_key = p.key),
    false
  );
$$;
