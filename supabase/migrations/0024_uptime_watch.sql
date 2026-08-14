-- ============================================================================
-- 0024 — حارس التشغيل (P0-4 «مراقبة تشغيل»)
--
-- ‏`/api/health` يردّ 503 حين تسقط القاعدة منذ زمن — ولا أحد يسأله. وصندوق الأخطاء
-- ‏(0023) لا يلتقط أسوأ حالة على الإطلاق: **الخادم نفسه لا يعمل**، فلا كود يعمل ليكتب
-- ‏شيئًا. الجواب هنا أن يسأل طرفٌ ثانٍ: قاعدة البيانات آلة أخرى، فتستطيع أن تشهد على
-- ‏سقوط Vercel، وVercel يستطيع أن يشهد على سقوطها. لا حساب خارجي ولا اشتراك.
--
-- ‏لماذا لا نكتفي بمراقب سحابي: لأنه يحتاج حسابًا لا أملكه. هذا الحارس يعمل الآن،
-- ‏ويبقى نافعًا حتى بعد إضافة مراقب خارجي — فهو يكتب **تاريخ** التعطّل داخل المنتج،
-- ‏والسؤال «هل كان الموقع واقفًا أمس الساعة ٢ فجرًا؟» لا جواب له اليوم إطلاقًا.
--
-- ‏قيد صريح: التنبيه يصل عبر جرس التطبيق، فيُقرأ **بعد** عودة الموقع لا أثناء توقّفه.
-- ‏تنبيهٌ إلى الهاتف أثناء التوقّف يحتاج حسابًا خارجيًّا (UptimeRobot أو ما شابه).
-- ============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ‏دوال pg_net تعيش في مخطّط `net` غير المكشوف عبر PostgREST؛ والمنع صريح هنا حتى لا
-- ‏تتحوّل يومًا إلى وسيلة طلبات صادرة من عميل مسجَّل (SSRF).
revoke all on all functions in schema net from anon, authenticated;

create table if not exists public.uptime_checks (
  id          bigint generated always as identity primary key,
  checked_at  timestamptz not null default now(),
  request_id  bigint,
  status_code int,
  ok          boolean,          -- null = بانتظار الجواب
  note        text
);

create index if not exists uptime_checks_recent_idx on public.uptime_checks(checked_at desc);

alter table public.uptime_checks enable row level security;

drop policy if exists uptime_checks_select on public.uptime_checks;
create policy uptime_checks_select on public.uptime_checks for select to authenticated
  using ((select public.is_manager()) or (select public.has_permission('audit.view')));

revoke insert, update, delete on public.uptime_checks from anon, authenticated;

-- ----------------------------------------------------------------------------
-- نبضة كل خمس دقائق: تقيّم جواب النبضة السابقة، ثم تُطلق التالية.
-- ‏الترتيب مقصود — pg_net غير متزامن، فالجواب يصل بعد انتهاء الاستدعاء الذي أطلقه.
-- ----------------------------------------------------------------------------
create or replace function public.uptime_tick() returns void
language plpgsql security definer set search_path = public, net, extensions as $$
declare
  v_url        text := 'https://juhood-pro.vercel.app/api/health';
  v_prev       public.uptime_checks;
  v_status     int;
  v_timed_out  boolean;
  v_ok         boolean;
  v_was_ok     boolean;
  v_down_since timestamptz;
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

    -- الحالة السابقة المستقرّة (لمعرفة أن هذا **تحوّل** لا استمرار)
    select c.ok into v_was_ok from public.uptime_checks c
     where c.id < v_prev.id and c.ok is not null order by c.id desc limit 1;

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

    -- التحوّل إلى تعافٍ: نقول كم دام التوقّف، فهذا هو الخبر المفيد فعلًا.
    if v_ok = true and v_was_ok = false then
      select min(c.checked_at) into v_down_since
        from public.uptime_checks c
       where c.ok = false and c.checked_at > now() - interval '7 days';
      insert into public.notifications (recipient_id, kind, title, body, entity_type, entity_id, href)
      select e.id, 'system_error', 'عاد الموقع للعمل',
             'انقطاع منذ ' || to_char(v_down_since at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') ||
             ' بتوقيت الرياض (' || greatest(1, round(extract(epoch from (now() - v_down_since)) / 60)) || ' دقيقة).',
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

-- كل خمس دقائق. الاسم ثابت حتى تكون إعادة التشغيل idempotent.
select cron.unschedule('uptime-tick') where exists (select 1 from cron.job where jobname = 'uptime-tick');
select cron.schedule('uptime-tick', '*/5 * * * *', $$select public.uptime_tick();$$);
