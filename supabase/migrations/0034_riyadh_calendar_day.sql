-- ============================================================================
-- ‏**يومُ التقويم في القاعدة هو يومُ الرياض — لا يومُ UTC.**
--
-- ‏قاعدةُ المشروع تعمل بمنطقة `UTC` (مُقاسة: `current_setting('TimeZone') = 'UTC'`).
-- ‏والمختبر في الدمّام، أي `Asia/Riyadh` = UTC+3 بلا توقيتٍ صيفيّ. فبين **٠٠:٠٠ و٠٣:٠٠
-- ‏بتوقيت الرياض** تكون `current_date` في القاعدة هي **يوم أمس**، و`to_char(now(),'YYYY')`
-- ‏في ليلة رأس السنة هي **السنة الماضية**.
--
-- ‏وهذا ليس فرضًا نظريًّا؛ قِيس على قاعدة الاختبار نفسها:
--
--   to_char(timestamptz '2026-12-31 22:30:00+00','YYYY')                              ⇒ 2026
--   to_char((timestamptz '2026-12-31 22:30:00+00') at time zone 'Asia/Riyadh','YYYY')  ⇒ 2027
--
-- ‏وأثرُه يقع على وثائقَ تخرج للعميل ولجهة الاعتماد:
--
--   • `service_requests.received_date` و`samples.received_date` — تاريخُ استلامٍ في
--     ‏سلسلة الحيازة يُسجَّل **يومًا قبل** الاستلام الفعليّ.
--   • `invoices.issue_date` — فاتورةٌ تُصدَر ليلًا تحمل تاريخ أمس.
--   • `gen_serial_year` — `JPR-CERT-2026-00030` تُصدَر في ١ يناير ٢٠٢٧، ثم عند
--     ‏الساعة الثالثة يتبدّل نطاقُ العدّاد إلى `certificate:2027` فيعود الترقيم إلى
--     ‏`00001`: **انقطاعٌ في سجلّ الشهادات** لا يُقبل في مختبرٍ يمشي نحو الاعتماد.
--   • `equipment_calibration_ok(p_on default current_date)` — صلاحيةُ معايرةٍ تُحكَم
--     ‏على اليوم الخطأ ثلاثَ ساعاتٍ **كلَّ يوم**.
--
-- ‏وطبقةُ التطبيق كانت صحيحةً وحدَها (`riyadhTodayIso()` في `src/lib/utils`)، فكان
-- ‏«اليوم» يختلف بين الطبقتين ثلاثَ ساعاتٍ يوميًّا. والحقولُ المذكورة **اختيارية** في
-- ‏نماذج الإدخال، فالافتراضُ هو المسار الطبيعيّ لا الاستثناء.
--
-- ‏لا يُعاد كتابةُ أيّ صفّ: تغييرُ `default` يمسّ الإدخالَ الجديد وحدَه، والصفوفُ
-- ‏القديمة تبقى كما سُجّلت (ولا نعرف أيُّها وقع في تلك الساعات، فلا نخمّن).
-- ============================================================================

-- ‏دالّةٌ واحدة تُقرأ في كلّ موضع — نسختان من التعريف نفسه تتباعدان.
create or replace function public.riyadh_today()
returns date language sql stable set search_path = public as $$
  select (now() at time zone 'Asia/Riyadh')::date;
$$;

comment on function public.riyadh_today() is
  'اليوم التقويميّ في الدمّام (Asia/Riyadh). القاعدة تعمل بـUTC، فـcurrent_date تسبقه بيوم بين ٠٠:٠٠ و٠٣:٠٠.';

-- ── الأرقام التسلسلية ────────────────────────────────────────────────────────
create or replace function public.gen_serial_year(p_prefix text, p_scope text)
returns text language plpgsql security definer set search_path = public as $$
declare y text := to_char(public.riyadh_today(),'YYYY');
begin
  return p_prefix||'-'||y||'-'||lpad(public.next_counter(p_scope||':'||y)::text, 5, '0');
end $$;

-- ── تواريخُ الاستلام والإصدار ────────────────────────────────────────────────
alter table public.service_requests  alter column received_date set default public.riyadh_today();
alter table public.samples           alter column received_date set default public.riyadh_today();
alter table public.invoices          alter column issue_date    set default public.riyadh_today();
alter table public.installment_plans alter column start_date    set default public.riyadh_today();

-- ── الدوالّ ذاتُ الافتراض اليوميّ ────────────────────────────────────────────
-- ‏الجسدُ منقولٌ كما هو من `0006` و`0003`؛ **المتغيّرُ هو الافتراضُ وحدَه**.
create or replace function public.equipment_calibration_ok(p_equipment_id uuid, p_on date default public.riyadh_today())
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

create or replace function public.gen_installments(p_invoice uuid, p_count int, p_start date default public.riyadh_today(), p_frequency text default 'monthly')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_plan uuid; v_total numeric(14,2); v_each numeric(14,2); v_acc numeric(14,2) := 0; v_amt numeric(14,2); i int; v_due date;
begin
  if not public.has_permission('finance.manage') then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_count < 1 then raise exception 'count must be >= 1' using errcode = '22023'; end if;
  select total into v_total from public.invoices where id = p_invoice and deleted_at is null;
  if v_total is null then raise exception 'invoice not found' using errcode = '22023'; end if;

  delete from public.installment_plans where invoice_id = p_invoice;  -- replace existing
  insert into public.installment_plans(invoice_id, count, frequency, start_date)
    values (p_invoice, p_count, p_frequency, p_start) returning id into v_plan;

  v_each := round(v_total / p_count, 2);
  for i in 1..p_count loop
    v_due := (case p_frequency
      when 'biweekly' then p_start + ((i-1)*14)::int
      else (p_start + make_interval(months => i-1))::date end);
    if i < p_count then v_amt := v_each; v_acc := v_acc + v_each;
    else v_amt := v_total - v_acc; end if;  -- last installment absorbs rounding
    insert into public.installments(plan_id, invoice_id, seq, due_date, amount)
      values (v_plan, p_invoice, i, v_due, v_amt);
  end loop;
  perform public.recompute_installments_for_invoice(p_invoice);  -- reflect any existing payments
  return v_plan;
end $$;
