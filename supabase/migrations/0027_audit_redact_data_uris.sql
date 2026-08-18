-- ============================================================================
-- 0027 — سجلّ التدقيق لا يبتلع الصور المضمَّنة
--
-- ‏`audit_trigger()` يكتب `to_jsonb(old)` و`to_jsonb(new)` كاملَين. و`company_settings`
-- ‏يحمل صورتَين مخزَّنتَين data URI — الشعار، والآن ختم الشركة — حدّ كلٍّ منهما 300KB.
-- ‏فكل حفظٍ لإعدادات الشركة كان سيكتب **نسختَين** من كل صورة في `audit_log`: قرابة
-- ‏١٫٢ ميجابايت في الصفّ الواحد، تتراكم مع كل تعديل، وتجعل `/audit` غير قابل للقراءة.
--
-- ‏وغرض التدقيق «من غيّر ماذا ومتى» لا أرشفة الصور. فتُستبدل قيمةُ أي حقل نصّي يبدأ
-- ‏بـ`data:` ويتجاوز ٥١٢ حرفًا ببصمة md5 وطولها: **التغيير يبقى مكتشَفًا وقابلًا
-- ‏للمقارنة** (بصمتان مختلفتان ⇒ صورة مختلفة) بلا حمل الحمولة. لا يمسّ هذا أي حقل آخر.
-- ============================================================================

create or replace function public.audit_redact(p jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case when p is null then null else (
    select coalesce(
      jsonb_object_agg(
        e.k,
        case
          when jsonb_typeof(e.v) = 'string'
               and left(e.v #>> '{}', 5) = 'data:'
               and length(e.v #>> '{}') > 512
          then to_jsonb('data-uri:md5:' || md5(e.v #>> '{}') || ':' || length(e.v #>> '{}') || 'ch')
          else e.v
        end
      ),
      '{}'::jsonb
    )
    from jsonb_each(p) as e(k, v)
  ) end
$$;

comment on function public.audit_redact(jsonb) is
  'يستبدل صور data URI الطويلة ببصمة md5 وطولها قبل كتابتها في audit_log — التغيير يبقى مكتشفًا بلا حمل الصورة.';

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
      values (v_actor, 'delete', tg_table_name, old.id::text, public.audit_redact(to_jsonb(old)));
    return old;
  elsif tg_op = 'UPDATE' then
    v_old := public.audit_redact(to_jsonb(old));
    v_new := public.audit_redact(to_jsonb(new));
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
      values (v_actor, 'insert', tg_table_name, new.id::text, public.audit_redact(to_jsonb(new)));
    return new;
  end if;
end $$;
