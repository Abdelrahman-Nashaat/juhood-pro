-- Juhood Pro — Migration 0019: unified archive listing.
-- The Archive page claimed «جميع المستندات في مكان واحد» but read only public.attachments,
-- silently omitting report attachments (separate table). A security_invoker view unions both
-- so pagination/filtering happen in SQL and each underlying table's RLS still applies per-user.

create or replace view public.archive_items
with (security_invoker = on) as
  select
    a.id,
    a.entity_type,
    a.entity_id,
    a.doc_type,
    a.name,
    a.size_bytes,
    a.created_at,
    a.uploaded_by
  from public.attachments a
  where a.deleted_at is null
  union all
  select
    ra.id,
    'report'::text        as entity_type,
    ra.report_id          as entity_id,
    'report_attachment'::text as doc_type,
    ra.name,
    ra.size_bytes,
    ra.created_at,
    null::uuid            as uploaded_by
  from public.report_attachments ra;

grant select on public.archive_items to authenticated;
