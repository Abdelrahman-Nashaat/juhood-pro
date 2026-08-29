-- ============================================================================
-- 0037 — «انقطاع منذ … (١٠ دقيقة)» كان رقمًا واثقًا وخاطئًا
--
-- ‏حارسُ التشغيل (0024) يعمل: ٤٢٢٦ نبضة في ١٥ يومًا، منها اثنتان فاشلتان. لكنّ
-- ‏**رسالة التعافي** التي تصل المدير تحمل رقمًا لم يُقَس:
--
--   ‏١) `now() - v_down_since` — و`now()` هي لحظةُ النبضة التي **اكتشفت** العودة،
--      ‏لا لحظةَ العودة. والاكتشاف متأخّرٌ نبضةً كاملة (pg_net غير متزامن: نبضةٌ
--      ‏تُطلق الطلب، والتي تليها تقرأ جوابه). فالانقطاعُ الحقيقيّ في 2026-08-28 كان
--      ‏**نبضةً واحدة** (٠٦:٠٥ فشلت، ٠٦:١٠ نجحت) وطُبع للمدير: **«١٠ دقيقة»**.
--      ‏ضِعفُ الواقع — وهو الصنفُ نفسُه الذي أُزيل من المال هذا الأسبوع: رقمٌ واثقٌ
--      ‏لا يُميَّز عن الصحيح.
--
--   ‏٢) `min(checked_at) where ok = false and checked_at > now() - interval '7 days'`
--      ‏— **نافذةٌ زمنية لا انقطاعٌ واحد**. انقطاعان في أسبوع ⇒ رسالةُ تعافي الثاني
--      ‏تقيس من بداية **الأوّل**. عندنا نجا هذا صدفةً لا تصميمًا: بين الانقطاعين
--      ‏١٣ يومًا. ولو وقعا في يومين لقالت الرسالة «منذ ٤٨ ساعة» عن دقائق.
--
-- ‏والعلاج يقول ما نعرفه فقط: المدى **بين آخر نبضةٍ سليمة قبل السقوط وأوّل نبضةٍ
-- ‏سليمة بعده** — لأنّ ما بينهما لا يُعرف، وحدُّه الأعلى هو كلّ ما يصحّ ادّعاؤه.
-- ============================================================================

create or replace function public.uptime_tick() returns void
language plpgsql security definer set search_path = public, net, extensions as $$
declare
  v_url        text := 'https://juhood-pro.vercel.app/api/health';
  v_prev       public.uptime_checks;
  v_status     int;
  v_timed_out  boolean;
  v_ok         boolean;
  v_was_ok     boolean;
  v_prev_ok_id bigint;
  v_last_good  timestamptz;
  v_down_since timestamptz;
  v_max_min    int;
  v_ref        text;
  v_fp         text := substr(md5('uptime.health_check_failed'), 1, 16);
  v_new_req    bigint;
begin
  select * into v_prev from public.uptime_checks where ok is null order by id desc limit 1;

  if v_prev.id is not null then
    select r.status_code, r.timed_out into v_status, v_timed_out
    from net._http_response r where r.id = v_prev.request_id;

    if v_status is null and v_timed_out is null then
      -- ‏لا جواب بعد: نمهله نبضة واحدة قبل الحكم، فما دون ذلك يُنتج إنذارات كاذبة.
      if v_prev.checked_at > now() - interval '9 minutes' then
        return;
      end if;
      v_ok := false;
    else
      v_ok := coalesce(v_status, 0) = 200;
    end if;

    -- ‏آخرُ نبضةٍ محسومة قبل هذه (لمعرفة أنّ هذا **تحوّل** لا استمرار)، ومعرّفُها —
    -- ‏وهو ما يحدّ الانقطاع الحاليّ عن كلّ انقطاعٍ سبقه.
    select c.ok, c.id into v_was_ok, v_prev_ok_id
      from public.uptime_checks c
     where c.id < v_prev.id and c.ok is not null
     order by c.id desc limit 1;

    update public.uptime_checks
       set ok = v_ok, status_code = v_status,
           note = case when coalesce(v_timed_out, false) then 'timeout'
                       when v_status is null then 'no response' end
     where id = v_prev.id;

    -- ‏التحوّل إلى سقوط: صفّ واحد في صندوق الأخطاء وجرس واحد — لا صفّ كل خمس دقائق.
    if v_ok = false and coalesce(v_was_ok, true) = true then
      v_ref := 'UP-' || upper(encode(gen_random_bytes(3), 'hex'));
      insert into public.app_errors (level, source, event, message, ref, fingerprint, route, method, deployment, context)
      values ('error', 'job', 'uptime.health_check_failed',
              'الموقع لم يستجب لفحص الصحّة — ' || coalesce(v_status::text, 'بلا جواب'),
              v_ref, v_fp, '/api/health', 'WATCHDOG', 'db-watchdog',
              jsonb_build_object('status_code', v_status, 'timed_out', coalesce(v_timed_out, false)));

      insert into public.notifications (recipient_id, kind, title, body, entity_type, entity_id, href)
      select e.id, 'system_error', 'الموقع لا يستجيب — ' || v_ref,
             'فحص الصحّة من قاعدة البيانات فشل. إن كنت تقرأ هذا فالموقع عاد للعمل.',
             'app_errors', v_fp, '/audit/errors?q=' || v_ref
        from public.employees e
       where e.role = 'manager' and e.is_active and e.deleted_at is null;
    end if;

    /*
     * ‏التحوّل إلى تعافٍ. المقياسُ **هذا الانقطاع وحدَه**: أوّلُ نبضةٍ فاشلة بعد آخر
     * ‏نبضةٍ سليمة (`id > v_last_good_id`) — لا `min` على نافذةِ سبعة أيام تبتلع
     * ‏انقطاعًا سابقًا. والمدّةُ تُقاس إلى **`v_prev.checked_at`** — لحظةِ النبضة التي
     * ‏نجحت — لا إلى `now()`؛ فبينهما نبضةٌ كاملة اكتُشِف فيها الجواب لا وقعت.
     * ‏وتُقال مدًى لا رقمًا: ما بين آخر سليمةٍ وأوّل سليمةٍ لا يُعرف، وحدُّه الأعلى
     * ‏هو كلّ ما يصحّ ادّعاؤه.
     */
    if v_ok = true and v_was_ok = false then
      select min(c.checked_at) into v_down_since
        from public.uptime_checks c
       where c.ok = false
         and c.id > coalesce((select max(g.id) from public.uptime_checks g
                               where g.ok = true and g.id < v_prev.id), 0);

      select max(g.checked_at) into v_last_good
        from public.uptime_checks g
       where g.ok = true and g.checked_at < v_down_since;

      v_max_min := greatest(1, round(extract(epoch from (v_prev.checked_at - coalesce(v_last_good, v_down_since))) / 60));

      insert into public.notifications (recipient_id, kind, title, body, entity_type, entity_id, href)
      select e.id, 'system_error', 'عاد الموقع للعمل',
             'الانقطاع بين ' ||
             to_char(coalesce(v_last_good, v_down_since) at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') ||
             ' و' || to_char(v_prev.checked_at at time zone 'Asia/Riyadh', 'HH24:MI') ||
             ' بتوقيت الرياض — ' || v_max_min || ' دقيقة على الأكثر.',
             'app_errors', v_fp, '/audit/errors?q=uptime'
        from public.employees e
       where e.role = 'manager' and e.is_active and e.deleted_at is null;
    end if;
  end if;

  select net.http_get(v_url, timeout_milliseconds => 8000) into v_new_req;
  insert into public.uptime_checks (request_id) values (v_new_req);

  delete from public.uptime_checks where checked_at < now() - interval '30 days';
end;
$$;

revoke all on function public.uptime_tick() from anon, authenticated;
