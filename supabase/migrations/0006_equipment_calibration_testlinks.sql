-- Juhood Pro — Migration 0006: Phase 4 supporting schema
--   equipment · calibrations · test_equipment · company_settings · test_links
--   + equipment.manage permission + calibration-gate helper.
-- Core tables (tests/samples/boreholes) are already in 0002 — NOT touched here.
-- Applied via the Supabase Management API. Idempotent where cheap.
-- Conventions reused from 0002: gen_serial_flat, set_updated_at(), audit_trigger(),
--   has_permission(), is_active_employee(); writes flow through RLS; created_by = auth.uid().

-- ============================================================================
-- Permissions (operations): equipment & calibration management
-- ============================================================================
insert into public.permissions(key, description, category) values
  ('equipment.manage','إدارة الأجهزة وسجل المعايرة','operations')
on conflict (key) do nothing;
insert into public.role_permissions(role, permission_key) values
  ('manager','equipment.manage'),('engineer','equipment.manage')
on conflict do nothing;

-- ============================================================================
-- equipment  (ISO 17025 asset register; code JPR-EQ-00001)
-- ============================================================================
create table if not exists public.equipment (
  id                   uuid primary key default gen_random_uuid(),
  code                 text unique,
  name_ar              text not null,
  name_en              text,
  category             text not null,        -- balance|oven|proving_ring|sieve_set|compaction_mold|load_frame|sand_cone|nuclear_gauge|ph_meter|cbr_apparatus|casagrande|titration|other
  serial_no            text,
  manufacturer         text,
  model                text,
  location             text,
  status               text not null default 'active',  -- active|out_of_service|retired
  requires_calibration boolean not null default true,
  notes                text,
  created_by           uuid not null default auth.uid() references public.employees(id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz
);
create index if not exists equipment_category_idx on public.equipment(category) where deleted_at is null;
create index if not exists equipment_status_idx on public.equipment(status) where deleted_at is null;

create or replace function public.assign_equipment_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.code is null then new.code := public.gen_serial_flat('JPR-EQ','equipment'); end if;
  return new;
end $$;
drop trigger if exists trg_equipment_code on public.equipment;
create trigger trg_equipment_code before insert on public.equipment
  for each row execute function public.assign_equipment_code();
drop trigger if exists trg_equipment_updated on public.equipment;
create trigger trg_equipment_updated before update on public.equipment
  for each row execute function public.set_updated_at();
drop trigger if exists trg_equipment_audit on public.equipment;
create trigger trg_equipment_audit after insert or update or delete on public.equipment
  for each row execute function public.audit_trigger();

-- ============================================================================
-- calibrations  (per-instrument calibration events)
-- ============================================================================
create table if not exists public.calibrations (
  id             uuid primary key default gen_random_uuid(),
  equipment_id   uuid not null references public.equipment(id) on delete cascade,
  calibrated_at  date not null,
  due_at         date,
  certificate_no text,
  calibrated_by  text,                       -- external calibration body
  result         text not null default 'pass', -- pass|conditional|fail
  attachment_url text,
  notes          text,
  created_by     uuid not null default auth.uid() references public.employees(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists calibrations_equipment_idx on public.calibrations(equipment_id);
create index if not exists calibrations_due_idx on public.calibrations(due_at);
drop trigger if exists trg_calibrations_updated on public.calibrations;
create trigger trg_calibrations_updated before update on public.calibrations
  for each row execute function public.set_updated_at();
drop trigger if exists trg_calibrations_audit on public.calibrations;
create trigger trg_calibrations_audit after insert or update or delete on public.calibrations
  for each row execute function public.audit_trigger();

-- Calibration gate helper: TRUE if the instrument needs no calibration, or has a
-- non-failed calibration whose validity window covers the given date.
create or replace function public.equipment_calibration_ok(p_equipment_id uuid, p_on date default current_date)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when not coalesce((select requires_calibration from public.equipment where id = p_equipment_id), true)
      then true
    else exists (
      select 1 from public.calibrations c
      where c.equipment_id = p_equipment_id
        and c.result <> 'fail'
        and c.calibrated_at <= p_on
        and (c.due_at is null or c.due_at >= p_on)
    )
  end;
$$;

-- ============================================================================
-- test_equipment  (which instruments produced a result → traceability + gate)
-- ============================================================================
create table if not exists public.test_equipment (
  test_id        uuid not null references public.tests(id) on delete cascade,
  equipment_id   uuid not null references public.equipment(id),
  calibration_id uuid references public.calibrations(id),
  created_at     timestamptz not null default now(),
  primary key (test_id, equipment_id)
);
create index if not exists test_equipment_equipment_idx on public.test_equipment(equipment_id);

-- ============================================================================
-- test_links  (cross-test provenance: a consuming test references a source test;
--   the frozen values themselves live in tests.raw_inputs.references[])
-- ============================================================================
create table if not exists public.test_links (
  id             uuid primary key default gen_random_uuid(),
  test_id        uuid not null references public.tests(id) on delete cascade,
  source_test_id uuid not null references public.tests(id) on delete restrict,
  relation       text not null,   -- proctor_ref | gradation_ref | atterberg_ref | moisture_ref
  created_at     timestamptz not null default now(),
  unique (test_id, source_test_id, relation)
);
create index if not exists test_links_test_idx on public.test_links(test_id);
create index if not exists test_links_source_idx on public.test_links(source_test_id);

-- ============================================================================
-- company_settings  (singleton; drives report/certificate chrome — no hardcoding)
-- ============================================================================
create table if not exists public.company_settings (
  id                boolean primary key default true,
  name_ar           text not null default 'شركة جهود برو المحدودة',
  name_en           text default 'Juhood Pro Co. Ltd',
  slogan_ar         text default 'جودة نختبرها.. وثقة نبني عليها',
  cr_number         text,
  vat_number        text,
  address           text default 'الدمام، المملكة العربية السعودية',
  phone             text default '+966 55 929 9897',
  email             text,
  website           text default 'jpro.sa',
  logo_url          text,
  report_footer_ar  text,
  accreditation_no  text,                -- ISO 17025 accreditation reference (when obtained)
  updated_by        uuid references public.employees(id),
  updated_at        timestamptz not null default now(),
  constraint company_settings_singleton check (id = true)
);
insert into public.company_settings(id) values (true) on conflict (id) do nothing;
drop trigger if exists trg_company_settings_updated on public.company_settings;
create trigger trg_company_settings_updated before update on public.company_settings
  for each row execute function public.set_updated_at();
drop trigger if exists trg_company_settings_audit on public.company_settings;
create trigger trg_company_settings_audit after insert or update or delete on public.company_settings
  for each row execute function public.audit_trigger();

-- ============================================================================
-- Soft-delete: register equipment with its delete permission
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
    when 'equipment'        then 'equipment.manage'
  end;
$$;

-- ============================================================================
-- RLS
-- ============================================================================
alter table public.equipment        enable row level security;
alter table public.calibrations     enable row level security;
alter table public.test_equipment   enable row level security;
alter table public.test_links       enable row level security;
alter table public.company_settings enable row level security;

-- equipment
drop policy if exists equipment_select on public.equipment;
create policy equipment_select on public.equipment for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
drop policy if exists equipment_insert on public.equipment;
create policy equipment_insert on public.equipment for insert to authenticated
  with check ((select public.has_permission('equipment.manage')));
drop policy if exists equipment_update on public.equipment;
create policy equipment_update on public.equipment for update to authenticated
  using ((select public.has_permission('equipment.manage')) and deleted_at is null)
  with check ((select public.has_permission('equipment.manage')) and deleted_at is null);

-- calibrations
drop policy if exists calibrations_select on public.calibrations;
create policy calibrations_select on public.calibrations for select to authenticated
  using ((select public.is_active_employee()));
drop policy if exists calibrations_insert on public.calibrations;
create policy calibrations_insert on public.calibrations for insert to authenticated
  with check ((select public.has_permission('equipment.manage')));
drop policy if exists calibrations_update on public.calibrations;
create policy calibrations_update on public.calibrations for update to authenticated
  using ((select public.has_permission('equipment.manage')))
  with check ((select public.has_permission('equipment.manage')));

-- test_equipment (linking is part of test entry)
drop policy if exists test_equipment_select on public.test_equipment;
create policy test_equipment_select on public.test_equipment for select to authenticated
  using ((select public.is_active_employee()));
drop policy if exists test_equipment_insert on public.test_equipment;
create policy test_equipment_insert on public.test_equipment for insert to authenticated
  with check ((select public.has_permission('tests.enter')));
drop policy if exists test_equipment_delete on public.test_equipment;
create policy test_equipment_delete on public.test_equipment for delete to authenticated
  using ((select public.has_permission('tests.enter')));

-- test_links (provenance written during test entry)
drop policy if exists test_links_select on public.test_links;
create policy test_links_select on public.test_links for select to authenticated
  using ((select public.is_active_employee()));
drop policy if exists test_links_insert on public.test_links;
create policy test_links_insert on public.test_links for insert to authenticated
  with check ((select public.has_permission('tests.enter')));
drop policy if exists test_links_delete on public.test_links;
create policy test_links_delete on public.test_links for delete to authenticated
  using ((select public.has_permission('tests.enter')));

-- company_settings (everyone active reads; manager-level edits)
drop policy if exists company_settings_select on public.company_settings;
create policy company_settings_select on public.company_settings for select to authenticated
  using ((select public.is_active_employee()));
drop policy if exists company_settings_update on public.company_settings;
create policy company_settings_update on public.company_settings for update to authenticated
  using ((select public.has_permission('employees.manage')))
  with check ((select public.has_permission('employees.manage')));
