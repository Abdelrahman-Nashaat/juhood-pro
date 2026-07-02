-- Juhood Pro — Migration 0012: make audit_trigger() robust for tables WITHOUT deleted_at.
--
-- Bug: the generic audit_trigger() (0002) read old.deleted_at / new.deleted_at directly in the
-- UPDATE branch to classify soft-delete/restore. For tables that have no deleted_at column
-- (e.g. company_settings — a singleton config row), plpgsql raises
--   "record \"old\" has no field \"deleted_at\"" on EVERY update.
-- It went unnoticed because company_settings had only ever been inserted, never updated.
--
-- Fix: probe the column via to_jsonb(row) ? 'deleted_at' (key existence) before comparing, and
-- read the value with ->>. Behaviour is identical for tables that DO have deleted_at.

create or replace function public.audit_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_action text;
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op = 'DELETE' then
    insert into public.audit_log(actor_id, action, entity_type, entity_id, before)
      values (v_actor, 'delete', tg_table_name, old.id::text, to_jsonb(old));
    return old;
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    -- distinguish soft-delete/restore from a normal edit ONLY when the table has deleted_at
    v_action := case
      when (v_old ? 'deleted_at')
        and (v_old->>'deleted_at') is null and (v_new->>'deleted_at') is not null then 'soft_delete'
      when (v_old ? 'deleted_at')
        and (v_old->>'deleted_at') is not null and (v_new->>'deleted_at') is null then 'restore'
      else 'update' end;
    insert into public.audit_log(actor_id, action, entity_type, entity_id, before, after)
      values (v_actor, v_action, tg_table_name, new.id::text, v_old, v_new);
    return new;
  else
    insert into public.audit_log(actor_id, action, entity_type, entity_id, after)
      values (v_actor, 'insert', tg_table_name, new.id::text, to_jsonb(new));
    return new;
  end if;
end $$;
