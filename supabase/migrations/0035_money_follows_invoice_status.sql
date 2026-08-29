-- Juhood Pro — Migration 0035: حركةُ السداد تتبع حالة الفاتورة، من القاعدة لا من الواجهة.
--
-- ‏**ما قِيس، لا ما قُرئ.** بتوكِن محاسبٍ حقيقيّ على REST مباشرةً (`verify-rls-finance.mjs`):
-- ‏دفعةٌ على فاتورةٍ **ملغاة** رجعت `201` وأُصدر لها إيصال `RCT-2026-00006`. أي أنّ
-- ‏الحارس كان يعيش في مكانين لا ثالثَ لهما: زرّ الواجهة، و`recordPaymentAction`. وكلاهما
-- ‏يُتجاوَز بطلبٍ واحد.
--
-- ‏وأثرُه ليس «صفًّا زائدًا»: `recompute_invoice_paid` **ترجع مبكرًا** إذا كانت الفاتورة
-- ‏ملغاة، فلا يتحرّك `paid_amount`. فالنتيجة إيصالٌ مطبوعٌ بمبلغٍ مقبوض، وفاتورةٌ تقول
-- ‏إنّ المدفوع صفر — سجلٌّ متناقضٌ مع نفسه، وهو أسوأ من المنع ومن القبول معًا.
--
-- ‏والحكمُ نفسُه المكتوب في `lib/finance/payment-eligibility`، منقولًا إلى الطبقة التي
-- ‏لا يتجاوزها أحد.

-- ‏الاتّجاه الأوّل: لا حركةَ سدادٍ على فاتورةٍ ملغاة أو محذوفة أو غير موجودة.
-- ‏ويخدم الجدولين معًا لأنّ كليهما يحمل `invoice_id`.
create or replace function public.assert_invoice_accepts_money()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_status public.invoice_status; v_deleted timestamptz; v_found boolean;
begin
  if new.invoice_id is null then return new; end if;   -- ‏دفعةٌ عامّة على حساب العميل: مسموحة
  select true, status, deleted_at into v_found, v_status, v_deleted
    from public.invoices where id = new.invoice_id;
  if not coalesce(v_found, false) or v_deleted is not null then
    raise exception 'الفاتورة غير موجودة أو محذوفة — لا تُسجَّل عليها حركة سداد.' using errcode = '22023';
  end if;
  if v_status = 'cancelled' then
    raise exception 'الفاتورة ملغاة — لا تُسجَّل عليها دفعات ولا أقساط.' using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists trg_payments_invoice_status on public.payments;
create trigger trg_payments_invoice_status before insert or update of invoice_id, amount on public.payments
  for each row execute function public.assert_invoice_accepts_money();

drop trigger if exists trg_install_plans_invoice_status on public.installment_plans;
create trigger trg_install_plans_invoice_status before insert on public.installment_plans
  for each row execute function public.assert_invoice_accepts_money();

-- ‏والاتّجاه الآخر — وهو نصفُ الثغرة المنسيّ: لو مُنع الدخولُ من الباب وبقي الشبّاك،
-- ‏لأُلغيت فاتورةٌ **عليها دفعات** فصارت الحالةُ نفسَها بالضبط: إيصالٌ قائم و`paid_amount`
-- ‏مجمَّد. فالإلغاء يقف حتى تُزال الدفعات — والرسالة تقول الطريق، لا «غير مصرَّح».
create or replace function public.assert_cancel_has_no_payments()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled'
     and exists (select 1 from public.payments
                 where invoice_id = new.id and deleted_at is null) then
    raise exception 'لا تُلغى فاتورةٌ عليها دفعات مسجَّلة — احذف الدفعات أوّلًا، أو أصدر إشعارًا دائنًا.'
      using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists trg_invoices_cancel_guard on public.invoices;
create trigger trg_invoices_cancel_guard before update of status on public.invoices
  for each row execute function public.assert_cancel_has_no_payments();
