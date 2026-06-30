-- Juhood Pro — Migration 0009: Phase 5 report engine
--   reports · report_tests · report_attachments
--   + approval/immutability guard trigger + serial + private storage bucket.
-- Reuses the report.* permissions already seeded in 0001 (reports.edit / reports.approve /
-- reports.delete) — NO new permission. Core tables (tests/samples/boreholes) untouched.
-- Conventions reused: gen_serial_year, set_updated_at(), audit_trigger(), has_permission(),
--   is_active_employee(); writes flow through RLS; created_by = auth.uid().
-- Applied via the Supabase Management API. Idempotent where cheap.

-- ============================================================================
-- reports  (block-based report / consolidated soil study; serial JPR-RPT-2026-00001)
--   content jsonb = { blocks: [...] }  (typed blocks; see src/lib/reports/blocks.ts)
--   approval_snapshot jsonb = frozen { recomputed numbers + narrative } at approval (decision F/K)
-- ============================================================================
create table if not exists public.reports (
  id                   uuid primary key default gen_random_uuid(),
  serial               text unique,                          -- JPR-RPT-YYYY-NNNNN; NULL for templates
  report_type          text not null default 'soil_study',   -- single_test | soil_study
  is_template          boolean not null default false,
  template_name        text,
  title                text not null default 'تقرير',
  client_id            uuid references public.clients(id),
  project_id           uuid references public.projects(id),
  request_id           uuid references public.service_requests(id),
  status               text not null default 'draft',         -- draft | in_review | approved | rejected
  content              jsonb not null default '{"blocks":[]}'::jsonb,
  language             text not null default 'ar',            -- ar | bi (bilingual)
  passed               boolean,
  version              integer not null default 1,
  supersedes_report_id uuid references public.reports(id),
  remarks              text,
  performed_by         uuid references public.employees(id),
  performed_at         timestamptz,
  reviewed_by          uuid references public.employees(id),
  reviewed_at          timestamptz,
  approved_by          uuid references public.employees(id),
  approved_at          timestamptz,
  approval_snapshot    jsonb,
  created_by           uuid not null default auth.uid() references public.employees(id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz,
  constraint reports_type_chk   check (report_type in ('single_test','soil_study')),
  constraint reports_status_chk check (status in ('draft','in_review','approved','rejected'))
);
create index if not exists reports_status_idx   on public.reports(status)      where deleted_at is null;
create index if not exists reports_type_idx     on public.reports(report_type) where deleted_at is null;
create index if not exists reports_project_idx  on public.reports(project_id)  where deleted_at is null;
create index if not exists reports_request_idx  on public.reports(request_id)  where deleted_at is null;
create index if not exists reports_template_idx on public.reports(is_template) where deleted_at is null;
create index if not exists reports_created_idx  on public.reports(created_at desc) where deleted_at is null;

-- Serial: assigned on insert for real reports only (templates have no serial).
create or replace function public.assign_report_serial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.serial is null and not new.is_template then
    new.serial := public.gen_serial_year('JPR-RPT','report');
  end if;
  return new;
end $$;
drop trigger if exists trg_reports_serial on public.reports;
create trigger trg_reports_serial before insert on public.reports
  for each row execute function public.assign_report_serial();

drop trigger if exists trg_reports_updated on public.reports;
create trigger trg_reports_updated before update on public.reports
  for each row execute function public.set_updated_at();
drop trigger if exists trg_reports_audit on public.reports;
create trigger trg_reports_audit after insert or update or delete on public.reports
  for each row execute function public.audit_trigger();

-- ============================================================================
-- Approval / immutability guard (mirrors 0007 tests_review_guard).
--   (1) Any review/approval state change requires reports.approve.
--   (2) An APPROVED report is frozen: content/approval_snapshot/passed cannot change
--       while it stays 'approved'. The only legal way to edit is to fork it back to
--       'draft' (the app bumps version) and re-submit for review (decision K).
-- ============================================================================
create or replace function public.reports_review_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.status is distinct from old.status and new.status in ('approved','rejected'))
     or (new.reviewed_by is distinct from old.reviewed_by)
     or (new.approved_by is distinct from old.approved_by)
     or (new.reviewed_at is distinct from old.reviewed_at)
     or (new.approved_at is distinct from old.approved_at) then
    if not public.has_permission('reports.approve') then
      raise exception 'forbidden: report review/approval requires the reports.approve permission' using errcode = '42501';
    end if;
  end if;

  if old.status = 'approved' and new.status = 'approved' and (
        new.content is distinct from old.content
     or new.approval_snapshot is distinct from old.approval_snapshot
     or new.passed is distinct from old.passed) then
    raise exception 'forbidden: an approved report is immutable — fork it to draft to edit' using errcode = '42501';
  end if;

  return new;
end $$;
drop trigger if exists trg_reports_review_guard on public.reports;
create trigger trg_reports_review_guard before update on public.reports
  for each row execute function public.reports_review_guard();

-- ============================================================================
-- report_tests  (which tests a report aggregates — queryability + impact)
-- ============================================================================
create table if not exists public.report_tests (
  report_id  uuid not null references public.reports(id) on delete cascade,
  test_id    uuid not null references public.tests(id) on delete restrict,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (report_id, test_id)
);
create index if not exists report_tests_test_idx on public.report_tests(test_id);

-- ============================================================================
-- report_attachments  (archive: each report saved with all its files — msg 48)
-- ============================================================================
create table if not exists public.report_attachments (
  id           uuid primary key default gen_random_uuid(),
  report_id    uuid not null references public.reports(id) on delete cascade,
  name         text not null,
  storage_path text not null,
  mime         text,
  size_bytes   bigint,
  uploaded_by  uuid not null default auth.uid() references public.employees(id),
  created_at   timestamptz not null default now()
);
create index if not exists report_attachments_report_idx on public.report_attachments(report_id);

-- ============================================================================
-- Soft-delete: register reports + report_attachments with their delete permission
-- (recreate the 0006 mapping, adding the new entities).
-- ============================================================================
create or replace function public._entity_delete_perm(p_entity text)
returns text language sql immutable as $$
  select case p_entity
    when 'clients'            then 'clients.manage'
    when 'projects'           then 'projects.manage'
    when 'boreholes'          then 'projects.manage'
    when 'service_requests'   then 'requests.delete'
    when 'samples'            then 'requests.delete'
    when 'tests'              then 'requests.delete'
    when 'equipment'          then 'equipment.manage'
    when 'reports'            then 'reports.delete'
    when 'report_attachments' then 'reports.edit'
  end;
$$;

-- ============================================================================
-- RLS
-- ============================================================================
alter table public.reports            enable row level security;
alter table public.report_tests       enable row level security;
alter table public.report_attachments enable row level security;

-- reports: all active staff read; create/edit gated by reports.edit (engineer+manager);
-- approval-permission + approved-immutability enforced by the guard trigger above.
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select to authenticated
  using ((select public.is_active_employee()) and deleted_at is null);
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated
  with check ((select public.has_permission('reports.edit')));
drop policy if exists reports_update on public.reports;
create policy reports_update on public.reports for update to authenticated
  using ((select public.has_permission('reports.edit')) and deleted_at is null)
  with check ((select public.has_permission('reports.edit')) and deleted_at is null);

-- report_tests (linking is part of report editing)
drop policy if exists report_tests_select on public.report_tests;
create policy report_tests_select on public.report_tests for select to authenticated
  using ((select public.is_active_employee()));
drop policy if exists report_tests_insert on public.report_tests;
create policy report_tests_insert on public.report_tests for insert to authenticated
  with check ((select public.has_permission('reports.edit')));
drop policy if exists report_tests_delete on public.report_tests;
create policy report_tests_delete on public.report_tests for delete to authenticated
  using ((select public.has_permission('reports.edit')));

-- report_attachments
drop policy if exists report_attachments_select on public.report_attachments;
create policy report_attachments_select on public.report_attachments for select to authenticated
  using ((select public.is_active_employee()));
drop policy if exists report_attachments_insert on public.report_attachments;
create policy report_attachments_insert on public.report_attachments for insert to authenticated
  with check ((select public.has_permission('reports.edit')));
drop policy if exists report_attachments_delete on public.report_attachments;
create policy report_attachments_delete on public.report_attachments for delete to authenticated
  using ((select public.has_permission('reports.edit')));

-- ============================================================================
-- Storage: private bucket for narrative images + attachments (decision K).
--   Uploads are additionally validated (MIME/size/SVG) in the server action.
-- ============================================================================
insert into storage.buckets (id, name, public) values ('report-assets','report-assets', false)
on conflict (id) do nothing;

drop policy if exists report_assets_read on storage.objects;
create policy report_assets_read on storage.objects for select to authenticated
  using (bucket_id = 'report-assets' and (select public.is_active_employee()));
drop policy if exists report_assets_write on storage.objects;
create policy report_assets_write on storage.objects for insert to authenticated
  with check (bucket_id = 'report-assets' and (select public.has_permission('reports.edit')));
drop policy if exists report_assets_delete on storage.objects;
create policy report_assets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'report-assets' and (select public.has_permission('reports.edit')));
