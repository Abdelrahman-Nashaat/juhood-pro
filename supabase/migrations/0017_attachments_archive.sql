-- Juhood Pro — Migration 0017: generic archive attachments (spec §4 «أرشيف — حفظ جميع التقارير والعقود»)
--
-- One table for every non-report document: client contracts, request field sheets,
-- test photos, correspondence… (report-specific assets stay in report_attachments).

create table if not exists public.attachments (
  id           uuid primary key default gen_random_uuid(),
  entity_type  text not null check (entity_type in ('client','service_request','test','project','sample')),
  entity_id    uuid not null,
  doc_type     text not null default 'other' check (doc_type in ('contract','field_sheet','photo','correspondence','other')),
  name         text not null,
  storage_path text not null,
  mime_type    text,
  size_bytes   bigint,
  uploaded_by  uuid references public.employees(id),
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

create index if not exists attachments_entity_idx on public.attachments(entity_type, entity_id) where deleted_at is null;
create index if not exists attachments_type_idx on public.attachments(doc_type) where deleted_at is null;

alter table public.attachments enable row level security;

drop policy if exists attachments_select on public.attachments;
create policy attachments_select on public.attachments for select to authenticated
  using (public.is_active_employee());

drop policy if exists attachments_insert on public.attachments;
create policy attachments_insert on public.attachments for insert to authenticated
  with check (public.is_active_employee() and uploaded_by = auth.uid());

-- soft delete/restore by the uploader or a manager
drop policy if exists attachments_update on public.attachments;
create policy attachments_update on public.attachments for update to authenticated
  using (uploaded_by = auth.uid() or public.is_manager())
  with check (uploaded_by = auth.uid() or public.is_manager());

-- audit every archive mutation
drop trigger if exists trg_attachments_audit on public.attachments;
create trigger trg_attachments_audit after insert or update or delete on public.attachments
  for each row execute function public.audit_trigger();

-- ===== storage bucket + policies =====
insert into storage.buckets (id, name, public) values ('archive', 'archive', false)
on conflict (id) do nothing;

drop policy if exists archive_objects_read on storage.objects;
create policy archive_objects_read on storage.objects for select to authenticated
  using (bucket_id = 'archive' and public.is_active_employee());

drop policy if exists archive_objects_insert on storage.objects;
create policy archive_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'archive' and public.is_active_employee());

drop policy if exists archive_objects_delete on storage.objects;
create policy archive_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'archive' and public.is_active_employee());
