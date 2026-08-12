-- 0021 — Boreholes get a real surface: per-project codes, a stratigraphic log table,
-- and a borehole link on tests so one SPT run = one borehole (not one row per interval).
--
-- WHY the borehole link on `tests` instead of a sample per interval:
--   a 15 m hole is 10–30 SPT intervals. Modelling each as a sample+test would mean the
--   technician hand-creates 30 samples and the engineer approves 30 tests to close ONE hole.
--   SPT is stored the way `proctor` and `plate_load` already store their point arrays:
--   one row, raw_inputs holding the depth-indexed increments. Recovered samples stay
--   independent `samples` rows (they already carry borehole_id + depth_from/to), so a sieve
--   or atterberg on the split-spoon sample from 3.00–3.45 m still attaches to its own sample.
--
-- Conventions reused from 0002: next_counter(), set_updated_at(), audit_trigger(),
-- partial indexes `where deleted_at is null`, RLS via has_permission()/is_active_employee().
-- Boreholes have NO delete policy (soft-delete flows through update) — borehole_strata mirrors that.

-- ============================================================================
-- 1. Per-project borehole codes  (BH-01, BH-02 … within each project)
-- ============================================================================
-- gen_serial_flat/gen_serial_year are GLOBAL counters. A boring log reads "BH-01" on a
-- two-borehole villa job, never "BH-00047", so the counter is scoped per project.
create or replace function public.gen_borehole_code(p_project_id uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  return 'BH-' || lpad(public.next_counter('borehole:' || p_project_id::text)::text, 2, '0');
end $$;

create or replace function public.assign_borehole_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.code is null or btrim(new.code) = '' then
    new.code := public.gen_borehole_code(new.project_id);
  end if;
  return new;
end $$;

drop trigger if exists trg_boreholes_code on public.boreholes;
create trigger trg_boreholes_code before insert on public.boreholes
  for each row execute function public.assign_borehole_code();

-- Two BH-01 in one project is a data-integrity failure that reaches the printed log.
create unique index if not exists boreholes_project_code_uidx
  on public.boreholes(project_id, code) where deleted_at is null;

-- ============================================================================
-- 2. borehole_strata — the stratigraphic log
-- ============================================================================
-- Until now the strata lived ONLY inside a report block's JSON, which meant they were
-- unqueryable and two reports on the same hole could disagree about the ground. They are
-- now project data; the report block reads them and freezes a copy at approval.
create table if not exists public.borehole_strata (
  id             uuid primary key default gen_random_uuid(),
  borehole_id    uuid not null references public.boreholes(id) on delete cascade,
  depth_from     numeric not null,
  depth_to       numeric not null,
  description_ar text not null default '',
  description_en text,
  uscs           text,               -- USCS group symbol (ASTM D2487), e.g. SM, CL, GW
  consistency    text,               -- very soft / soft / … (cohesive) or very loose / loose / … (granular)
  color          text,
  moisture       text,
  notes          text,
  created_by     uuid not null default auth.uid() references public.employees(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  constraint borehole_strata_depth_order check (depth_to > depth_from),
  constraint borehole_strata_depth_nonneg check (depth_from >= 0)
);
-- Overlap/gap between layers is checked in the app (with an Arabic explanation and a visual
-- warning on the log) rather than by an EXCLUDE constraint: editing a boundary one row at a
-- time would transiently overlap and be refused, which is friction with no safety gain.
create index if not exists borehole_strata_borehole_idx
  on public.borehole_strata(borehole_id, depth_from) where deleted_at is null;

drop trigger if exists trg_borehole_strata_updated on public.borehole_strata;
create trigger trg_borehole_strata_updated before update on public.borehole_strata
  for each row execute function public.set_updated_at();
drop trigger if exists trg_borehole_strata_audit on public.borehole_strata;
create trigger trg_borehole_strata_audit after insert or update or delete on public.borehole_strata
  for each row execute function public.audit_trigger();

-- ============================================================================
-- 3. tests.borehole_id — one SPT run per borehole
-- ============================================================================
alter table public.tests
  add column if not exists borehole_id uuid references public.boreholes(id);
create index if not exists tests_borehole_idx
  on public.tests(borehole_id) where deleted_at is null;

-- ============================================================================
-- 4. Soft-delete permission map — recreate 0009's version, adding borehole_strata
-- ============================================================================
create or replace function public._entity_delete_perm(p_entity text)
returns text language sql immutable as $$
  select case p_entity
    when 'clients'            then 'clients.manage'
    when 'projects'           then 'projects.manage'
    when 'boreholes'          then 'projects.manage'
    when 'borehole_strata'    then 'projects.manage'
    when 'service_requests'   then 'requests.delete'
    when 'samples'            then 'requests.delete'
    when 'tests'              then 'requests.delete'
    when 'equipment'          then 'equipment.manage'
    when 'reports'            then 'reports.delete'
    when 'report_attachments' then 'reports.edit'
  end;
$$;

-- ============================================================================
-- 5. RLS — mirrors boreholes exactly (read: any active employee; write: projects.manage)
-- ============================================================================
alter table public.borehole_strata enable row level security;

drop policy if exists borehole_strata_select on public.borehole_strata;
create policy borehole_strata_select on public.borehole_strata for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
drop policy if exists borehole_strata_insert on public.borehole_strata;
create policy borehole_strata_insert on public.borehole_strata for insert to authenticated
  with check ((select public.has_permission('projects.manage')));
drop policy if exists borehole_strata_update on public.borehole_strata;
create policy borehole_strata_update on public.borehole_strata for update to authenticated
  using ((select public.has_permission('projects.manage')) and deleted_at is null)
  with check ((select public.has_permission('projects.manage')) and deleted_at is null);
