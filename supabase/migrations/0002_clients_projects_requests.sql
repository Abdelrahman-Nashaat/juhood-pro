-- Juhood Pro — Migration 0002: operations core
--   clients · projects · boreholes · service_requests · samples · tests (framework)
--   + race-safe serial counters, generic audit trigger, soft-delete/restore helpers.
-- Financials live in a SEPARATE migration (0003) so accountant-only isolation is tested alone.
-- Applied via Supabase Management API. Idempotent where cheap.
-- Convention: writes flow through the RLS-enforced user client (defense in depth);
--   created_by defaults to auth.uid() so provenance can't be spoofed by the client.

-- ============================================================================
-- Enums
-- ============================================================================
do $$ begin create type client_type as enum
  ('individual','company','government','consultant','contractor'); exception when duplicate_object then null; end $$;
do $$ begin create type project_status as enum
  ('active','completed','on_hold','cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type request_status as enum
  ('new','in_progress','under_review','completed','delivered','cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type request_priority as enum
  ('low','normal','high','urgent'); exception when duplicate_object then null; end $$;
do $$ begin create type sample_type as enum
  ('disturbed','undisturbed','rock_core','water','aggregate','concrete','asphalt','other'); exception when duplicate_object then null; end $$;
do $$ begin create type sample_status as enum
  ('received','assigned','in_progress','tested','reported','disposed'); exception when duplicate_object then null; end $$;
do $$ begin create type test_status as enum
  ('pending','in_progress','completed','reviewed','approved','rejected'); exception when duplicate_object then null; end $$;

-- ============================================================================
-- Permission additions (operations); manager + engineer get project management
-- ============================================================================
insert into public.permissions(key, description, category) values
  ('projects.manage','إدارة المشاريع والجسّات والعينات','operations')
on conflict (key) do nothing;
insert into public.role_permissions(role, permission_key) values
  ('manager','projects.manage'),('engineer','projects.manage')
on conflict do nothing;

-- ============================================================================
-- Race-safe counters (RLS on, NO policy → reachable only via the DEFINER fns)
-- ============================================================================
create table if not exists public.counters (
  scope text primary key,
  value bigint not null default 0
);
alter table public.counters enable row level security;

create or replace function public.next_counter(p_scope text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  insert into public.counters(scope, value) values (p_scope, 1)
  on conflict (scope) do update set value = public.counters.value + 1
  returning value into v;
  return v;
end $$;
-- NOTE: counters increment even across rolled-back txns (gaps are acceptable for
-- human-facing serials like JPR-2026-00001). ZATCA invoice ICV / PIH hash-chain
-- needs a GAP-FREE, commit-atomic mechanism — do NOT reuse this for that (see 0003).

create or replace function public.gen_serial_year(p_prefix text, p_scope text)
returns text language plpgsql security definer set search_path = public as $$
declare y text := to_char(now(),'YYYY');
begin
  return p_prefix||'-'||y||'-'||lpad(public.next_counter(p_scope||':'||y)::text, 5, '0');
end $$;

create or replace function public.gen_serial_flat(p_prefix text, p_scope text)
returns text language plpgsql security definer set search_path = public as $$
begin
  return p_prefix||'-'||lpad(public.next_counter(p_scope)::text, 5, '0');
end $$;

-- ============================================================================
-- Generic append-only audit trigger (actor = JWT subject)
-- ============================================================================
create or replace function public.audit_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_actor  uuid := auth.uid();
  v_action text;
begin
  if tg_op = 'DELETE' then
    insert into public.audit_log(actor_id, action, entity_type, entity_id, before)
      values (v_actor, 'delete', tg_table_name, old.id::text, to_jsonb(old));
    return old;
  elsif tg_op = 'UPDATE' then
    -- distinguish soft-delete/restore from a normal edit for a readable log
    v_action := case
      when old.deleted_at is null and new.deleted_at is not null then 'soft_delete'
      when old.deleted_at is not null and new.deleted_at is null then 'restore'
      else 'update' end;
    insert into public.audit_log(actor_id, action, entity_type, entity_id, before, after)
      values (v_actor, v_action, tg_table_name, new.id::text, to_jsonb(old), to_jsonb(new));
    return new;
  else
    insert into public.audit_log(actor_id, action, entity_type, entity_id, after)
      values (v_actor, 'insert', tg_table_name, new.id::text, to_jsonb(new));
    return new;
  end if;
end $$;

-- ============================================================================
-- clients  (staff-readable directory; money lives in 0003, NOT here)
-- ============================================================================
create table if not exists public.clients (
  id              uuid primary key default gen_random_uuid(),
  code            text unique,
  client_type     client_type not null default 'company',
  name_ar         text not null,
  name_en         text,
  cr_number       text,                 -- السجل التجاري
  vat_number      text,                 -- الرقم الضريبي (15 رقم)
  national_address text,                -- العنوان الوطني الموحد
  city            text,
  district        text,
  street          text,
  building_no     text,
  postal_code     text,
  phone           text,
  email           text,
  contact_person  text,
  contact_phone   text,
  notes           text,
  is_active       boolean not null default true,
  created_by      uuid not null default auth.uid() references public.employees(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index if not exists clients_active_idx on public.clients(is_active) where deleted_at is null;
create index if not exists clients_name_idx on public.clients(name_ar);

create or replace function public.assign_client_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.code is null then new.code := public.gen_serial_flat('JPR-C','client'); end if;
  return new;
end $$;
drop trigger if exists trg_clients_code on public.clients;
create trigger trg_clients_code before insert on public.clients
  for each row execute function public.assign_client_code();
drop trigger if exists trg_clients_updated on public.clients;
create trigger trg_clients_updated before update on public.clients
  for each row execute function public.set_updated_at();
drop trigger if exists trg_clients_audit on public.clients;
create trigger trg_clients_audit after insert or update or delete on public.clients
  for each row execute function public.audit_trigger();

-- ============================================================================
-- projects → boreholes hierarchy
-- ============================================================================
create table if not exists public.projects (
  id           uuid primary key default gen_random_uuid(),
  code         text unique,
  client_id    uuid not null references public.clients(id),
  name_ar      text not null,
  name_en      text,
  description  text,
  location     text,
  city         text,
  consultant   text,
  contractor   text,
  status       project_status not null default 'active',
  start_date   date,
  end_date     date,
  created_by   uuid not null default auth.uid() references public.employees(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index if not exists projects_client_idx on public.projects(client_id) where deleted_at is null;

create or replace function public.assign_project_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.code is null then new.code := public.gen_serial_year('JPR-P','project'); end if;
  return new;
end $$;
drop trigger if exists trg_projects_code on public.projects;
create trigger trg_projects_code before insert on public.projects
  for each row execute function public.assign_project_code();
drop trigger if exists trg_projects_updated on public.projects;
create trigger trg_projects_updated before update on public.projects
  for each row execute function public.set_updated_at();
drop trigger if exists trg_projects_audit on public.projects;
create trigger trg_projects_audit after insert or update or delete on public.projects
  for each row execute function public.audit_trigger();

create table if not exists public.boreholes (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects(id) on delete cascade,
  code              text not null,
  location          text,
  easting           numeric,
  northing          numeric,
  latitude          numeric,
  longitude         numeric,
  ground_elevation  numeric,
  total_depth       numeric,
  water_table_depth numeric,
  drilling_method   text,
  drilled_date      date,
  notes             text,
  created_by        uuid not null default auth.uid() references public.employees(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz
);
create index if not exists boreholes_project_idx on public.boreholes(project_id) where deleted_at is null;
drop trigger if exists trg_boreholes_updated on public.boreholes;
create trigger trg_boreholes_updated before update on public.boreholes
  for each row execute function public.set_updated_at();
drop trigger if exists trg_boreholes_audit on public.boreholes;
create trigger trg_boreholes_audit after insert or update or delete on public.boreholes
  for each row execute function public.audit_trigger();

-- ============================================================================
-- service_requests  (auto serial JPR-2026-00001)
-- ============================================================================
create table if not exists public.service_requests (
  id             uuid primary key default gen_random_uuid(),
  serial         text unique,
  client_id      uuid not null references public.clients(id),
  project_id     uuid references public.projects(id),
  title          text,
  request_type   text,
  description    text,
  priority       request_priority not null default 'normal',
  status         request_status not null default 'new',
  received_date  date not null default current_date,
  due_date       date,
  assigned_to    uuid references public.employees(id),
  created_by     uuid not null default auth.uid() references public.employees(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create index if not exists requests_client_idx on public.service_requests(client_id) where deleted_at is null;
create index if not exists requests_status_idx on public.service_requests(status) where deleted_at is null;
create index if not exists requests_assigned_idx on public.service_requests(assigned_to) where deleted_at is null;

create or replace function public.assign_request_serial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.serial is null then new.serial := public.gen_serial_year('JPR','request'); end if;
  return new;
end $$;
drop trigger if exists trg_requests_serial on public.service_requests;
create trigger trg_requests_serial before insert on public.service_requests
  for each row execute function public.assign_request_serial();
drop trigger if exists trg_requests_updated on public.service_requests;
create trigger trg_requests_updated before update on public.service_requests
  for each row execute function public.set_updated_at();
drop trigger if exists trg_requests_audit on public.service_requests;
create trigger trg_requests_audit after insert or update or delete on public.service_requests
  for each row execute function public.audit_trigger();

-- ============================================================================
-- samples  (chain-of-custody)
-- ============================================================================
create table if not exists public.samples (
  id              uuid primary key default gen_random_uuid(),
  code            text unique,
  request_id      uuid references public.service_requests(id) on delete set null,
  project_id      uuid references public.projects(id),
  borehole_id     uuid references public.boreholes(id),
  sample_type     sample_type not null default 'disturbed',
  description     text,
  source_location text,
  depth_from      numeric,
  depth_to        numeric,
  station         text,
  received_date   date not null default current_date,
  received_by     uuid references public.employees(id),
  condition       text,
  status          sample_status not null default 'received',
  notes           text,
  created_by      uuid not null default auth.uid() references public.employees(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index if not exists samples_request_idx on public.samples(request_id) where deleted_at is null;
create index if not exists samples_project_idx on public.samples(project_id) where deleted_at is null;

create or replace function public.assign_sample_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.code is null then new.code := public.gen_serial_year('JPR-S','sample'); end if;
  return new;
end $$;
drop trigger if exists trg_samples_code on public.samples;
create trigger trg_samples_code before insert on public.samples
  for each row execute function public.assign_sample_code();
drop trigger if exists trg_samples_updated on public.samples;
create trigger trg_samples_updated before update on public.samples
  for each row execute function public.set_updated_at();
drop trigger if exists trg_samples_audit on public.samples;
create trigger trg_samples_audit after insert or update or delete on public.samples
  for each row execute function public.audit_trigger();

-- ============================================================================
-- tests  (data-driven framework: raw_inputs/computed JSONB; calc engine in Phase 4)
-- ============================================================================
create table if not exists public.tests (
  id             uuid primary key default gen_random_uuid(),
  sample_id      uuid references public.samples(id) on delete cascade,
  request_id     uuid references public.service_requests(id),
  test_key       text not null,           -- proctor | cbr | sieve | atterberg | moisture | field_density | plate_load | chemical | ...
  standard       text,                    -- e.g. ASTM D1557
  method_version text,                    -- ISO 17025 method version pinned to the result
  status         test_status not null default 'pending',
  assigned_to    uuid references public.employees(id),
  raw_inputs     jsonb not null default '{}'::jsonb,
  computed       jsonb not null default '{}'::jsonb,
  passed         boolean,
  remarks        text,
  performed_by   uuid references public.employees(id),
  performed_date date,
  reviewed_by    uuid references public.employees(id),
  reviewed_at    timestamptz,
  approved_by    uuid references public.employees(id),
  approved_at    timestamptz,
  created_by     uuid not null default auth.uid() references public.employees(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create index if not exists tests_sample_idx on public.tests(sample_id) where deleted_at is null;
create index if not exists tests_request_idx on public.tests(request_id) where deleted_at is null;
create index if not exists tests_key_idx on public.tests(test_key) where deleted_at is null;
drop trigger if exists trg_tests_updated on public.tests;
create trigger trg_tests_updated before update on public.tests
  for each row execute function public.set_updated_at();
drop trigger if exists trg_tests_audit on public.tests;
create trigger trg_tests_audit after insert or update or delete on public.tests
  for each row execute function public.audit_trigger();

-- ============================================================================
-- Soft-delete / restore (gated by the entity's delete permission; bypasses the
-- "with check (deleted_at is null)" guard on the UPDATE policies below)
-- ============================================================================
create or replace function public._entity_delete_perm(p_entity text)
returns text language sql immutable as $$
  select case p_entity
    when 'clients'          then 'clients.manage'
    when 'projects'         then 'projects.manage'
    when 'boreholes'        then 'projects.manage'
    when 'service_requests' then 'requests.delete'
    when 'samples'          then 'requests.delete'
    when 'tests'            then 'requests.delete'
  end;
$$;

create or replace function public.app_soft_delete(p_entity text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare perm text := public._entity_delete_perm(p_entity);
begin
  if perm is null then raise exception 'unknown entity %', p_entity using errcode='22023'; end if;
  if not public.has_permission(perm) then raise exception 'forbidden' using errcode='42501'; end if;
  execute format('update public.%I set deleted_at = now() where id = $1 and deleted_at is null', p_entity) using p_id;
end $$;

create or replace function public.app_restore(p_entity text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare perm text := public._entity_delete_perm(p_entity);
begin
  if perm is null then raise exception 'unknown entity %', p_entity using errcode='22023'; end if;
  if not public.has_permission(perm) then raise exception 'forbidden' using errcode='42501'; end if;
  execute format('update public.%I set deleted_at = null where id = $1', p_entity) using p_id;
end $$;

-- ============================================================================
-- RLS
--   SELECT: any active employee, non-deleted rows only.
--   WRITE : gated by permission; UPDATE "with check (deleted_at is null)" blocks
--           soft-delete-via-edit, so deletion must go through app_soft_delete().
--   row-independent calls wrapped in (select ...) → hoisted to an initplan.
-- ============================================================================
alter table public.clients          enable row level security;
alter table public.projects         enable row level security;
alter table public.boreholes        enable row level security;
alter table public.service_requests enable row level security;
alter table public.samples          enable row level security;
alter table public.tests            enable row level security;

-- clients
drop policy if exists clients_select on public.clients;
create policy clients_select on public.clients for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
drop policy if exists clients_insert on public.clients;
create policy clients_insert on public.clients for insert to authenticated
  with check ((select public.has_permission('clients.manage')));
drop policy if exists clients_update on public.clients;
create policy clients_update on public.clients for update to authenticated
  using ((select public.has_permission('clients.manage')) and deleted_at is null)
  with check ((select public.has_permission('clients.manage')) and deleted_at is null);

-- projects
drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
drop policy if exists projects_insert on public.projects;
create policy projects_insert on public.projects for insert to authenticated
  with check ((select public.has_permission('projects.manage')));
drop policy if exists projects_update on public.projects;
create policy projects_update on public.projects for update to authenticated
  using ((select public.has_permission('projects.manage')) and deleted_at is null)
  with check ((select public.has_permission('projects.manage')) and deleted_at is null);

-- boreholes
drop policy if exists boreholes_select on public.boreholes;
create policy boreholes_select on public.boreholes for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
drop policy if exists boreholes_insert on public.boreholes;
create policy boreholes_insert on public.boreholes for insert to authenticated
  with check ((select public.has_permission('projects.manage')));
drop policy if exists boreholes_update on public.boreholes;
create policy boreholes_update on public.boreholes for update to authenticated
  using ((select public.has_permission('projects.manage')) and deleted_at is null)
  with check ((select public.has_permission('projects.manage')) and deleted_at is null);

-- service_requests
drop policy if exists requests_select on public.service_requests;
create policy requests_select on public.service_requests for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
drop policy if exists requests_insert on public.service_requests;
create policy requests_insert on public.service_requests for insert to authenticated
  with check ((select public.has_permission('requests.create')));
drop policy if exists requests_update on public.service_requests;
create policy requests_update on public.service_requests for update to authenticated
  using ((select public.has_permission('requests.edit')) and deleted_at is null)
  with check ((select public.has_permission('requests.edit')) and deleted_at is null);

-- samples
drop policy if exists samples_select on public.samples;
create policy samples_select on public.samples for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
drop policy if exists samples_insert on public.samples;
create policy samples_insert on public.samples for insert to authenticated
  with check ((select public.has_permission('requests.edit')) or (select public.has_permission('tests.enter')));
drop policy if exists samples_update on public.samples;
create policy samples_update on public.samples for update to authenticated
  using (((select public.has_permission('requests.edit')) or (select public.has_permission('tests.enter'))) and deleted_at is null)
  with check (((select public.has_permission('requests.edit')) or (select public.has_permission('tests.enter'))) and deleted_at is null);

-- tests
drop policy if exists tests_select on public.tests;
create policy tests_select on public.tests for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
drop policy if exists tests_insert on public.tests;
create policy tests_insert on public.tests for insert to authenticated
  with check ((select public.has_permission('tests.enter')));
drop policy if exists tests_update on public.tests;
create policy tests_update on public.tests for update to authenticated
  using ((select public.has_permission('tests.enter')) and deleted_at is null)
  with check ((select public.has_permission('tests.enter')) and deleted_at is null);
