import { formatSAR, formatDate } from "@/lib/utils";
import { tafqitSAR } from "@/lib/finance/tafqit";
import { ContactLine } from "@/components/company/contact-line";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Props = {
  invoice: any;
  items: any[];
  buyer: any;
  seller: any;
  qrDataUrl: string | null;
  /**
   * ‏رمزُ التتبّع الداخليّ — يُطبع **بديلًا** لا مرافقًا.
   *
   * ‏الجدول الذي وافق عليه م. حمزة يسمّي الفاتورة إحدى ثلاث معاملاتٍ لكلٍّ منها QR،
   * ‏وسطرُها فيه: «🧾 الفواتير — QR للتحقق من صحة الفاتورة + بيانات الدفع». وكانت
   * ‏الفاتورةُ الوحيدة بلا رمزٍ إطلاقًا: `zatca_qr` فارغٌ (وZATCA خارج النطاق بأمر
   * ‏المالك)، فلا يُطبع شيء.
   *
   * ‏**ولا يجتمعان على ورقةٍ واحدة**: مربّعان على فاتورةٍ ضريبية يجعل القارئ يمسح
   * ‏الخطأ ويظنّ أنه تحقّق من الزكاة. فإن وُجد رمزُ الزكاة فهو وحده.
   */
  trackQrDataUrl: string | null;
  originalNumber: string | null;
};

const NOTE_TITLE: Record<string, { ar: string; en: string }> = {
  credit: { ar: "إشعار دائن", en: "Credit Note" },
  debit: { ar: "إشعار مدين", en: "Debit Note" },
};

/** A4 tax invoice (فاتورة ضريبية) — bilingual, ZATCA-aligned (seller/buyer VAT, VAT breakdown,
 *  QR, amount in words). Print isolation via #invoice (see globals.css @media print). */
export function TaxInvoiceDocument({ invoice, items, buyer, seller, qrDataUrl, trackQrDataUrl, originalNumber }: Props) {
  const paid = Number(invoice.paid_amount ?? 0);
  const total = Number(invoice.total ?? 0);
  const outstanding = Math.max(0, total - paid);
  const isSimplified = invoice.invoice_type === "simplified";
  const title = invoice.note_type ? NOTE_TITLE[invoice.note_type] : { ar: isSimplified ? "فاتورة ضريبية مبسطة" : "فاتورة ضريبية", en: isSimplified ? "Simplified Tax Invoice" : "Tax Invoice" };
  const sellerName = seller?.name_ar || seller?.name_en || "شركة جهود برو المحدودة";
  const sellerAddr = [seller?.building_no, seller?.street, seller?.district, seller?.city, seller?.postal_code].filter(Boolean).join("، ");
  const buyerName = buyer?.name_ar || buyer?.name_en || "—";
  const buyerAddr = [buyer?.building_no, buyer?.street, buyer?.district, buyer?.city, buyer?.postal_code].filter(Boolean).join("، ");

  return (
    <div id="invoice" data-print-root className="mx-auto w-[210mm] max-w-full bg-white p-8 text-navy" style={{ fontFamily: "var(--font-tajawal), sans-serif" }}>
      {/* Header */}
      <div className="flex items-start justify-between border-b-2 border-gold pb-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={seller?.logo_url ?? "/logo.png"} alt="جهود برو" className="h-14 w-14 rounded-lg border border-gold/40 object-cover" />
          {/* ‏قرار مكتوب لا إغفال: **لا ختم على الفاتورة الضريبية**. الفاتورة سطح ZATCA
              ‏وهي خارج النطاق بأمر صريح؛ واعتمادها الرسمي هو ختم الهيئة لا ختمنا. يُراجَع إن فُتح ZATCA. */}
          <div>
            <p className="font-display text-lg font-bold" style={{ color: "#01122C" }}>{sellerName}</p>
            <p className="text-xs text-muted-foreground">{seller?.name_en ?? "Juhood Pro Co. Ltd"}</p>
            <p className="text-[10px] text-gold-600">{seller?.slogan_ar ?? "جودة نختبرها.. وثقة نبني عليها"}</p>
          </div>
        </div>
        <div className="text-end">
          <p className="font-display text-xl font-bold" style={{ color: "#01122C" }}>{title.ar}</p>
          <p className="text-xs text-muted-foreground">{title.en}</p>
          <p className="mt-1 font-mono text-sm font-semibold">{invoice.invoice_number ?? "—"}</p>
        </div>
      </div>

      {/* Parties */}
      <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
        <Party title="البائع / Seller" name={sellerName} vat={seller?.vat_number} cr={seller?.cr_number} addr={sellerAddr} />
        {!isSimplified || buyer?.vat_number ? (
          <Party title="المشتري / Buyer" name={buyerName} vat={buyer?.vat_number} cr={buyer?.cr_number} addr={buyerAddr} />
        ) : (
          <div className="rounded-lg border border-border p-3">
            <p className="mb-1 text-xs font-bold text-gold-600">المشتري / Buyer</p>
            <p className="text-sm">{buyerName}</p>
          </div>
        )}
      </div>

      {/* Meta */}
      <div className="mt-4 grid grid-cols-4 gap-3 rounded-lg bg-muted/40 p-3 text-xs">
        <Meta label="تاريخ الإصدار / Issue" value={formatDate(invoice.issue_date)} />
        <Meta label="تاريخ التوريد / Supply" value={formatDate(invoice.supply_date ?? invoice.issue_date)} />
        <Meta label="عدّاد الفاتورة / ICV" value={invoice.zatca_icv != null ? String(invoice.zatca_icv) : "—"} />
        <Meta label="المعرّف / UUID" value={invoice.zatca_uuid ? String(invoice.zatca_uuid).slice(0, 8) + "…" : "—"} />
      </div>
      {originalNumber && <p className="mt-2 text-xs text-muted-foreground">بالإشارة إلى الفاتورة الأصلية / Ref. original invoice: <span className="font-mono">{originalNumber}</span> — {invoice.note_reason ?? ""}</p>}

      {/* Items */}
      <table className="mt-4 w-full border-collapse text-xs">
        <thead>
          <tr style={{ backgroundColor: "#01122C", color: "#fff" }}>
            <th className="border border-navy/20 p-2 text-start">الوصف / Description</th>
            <th className="border border-navy/20 p-2">الكمية</th>
            <th className="border border-navy/20 p-2">السعر</th>
            <th className="border border-navy/20 p-2">الخصم</th>
            <th className="border border-navy/20 p-2">الخاضع</th>
            <th className="border border-navy/20 p-2">الضريبة</th>
            <th className="border border-navy/20 p-2">الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, i) => (
            <tr key={it.id ?? i}>
              <td className="border border-border p-2">{it.description}</td>
              <td className="border border-border p-2 text-center">{Number(it.quantity)}</td>
              <td className="border border-border p-2 text-center">{formatSAR(it.unit_price)}</td>
              <td className="border border-border p-2 text-center">{Number(it.discount) > 0 ? formatSAR(it.discount) : "—"}</td>
              <td className="border border-border p-2 text-center">{formatSAR(it.line_subtotal)}</td>
              <td className="border border-border p-2 text-center">{formatSAR(it.line_vat)} ({Number(it.vat_rate)}%)</td>
              <td className="border border-border p-2 text-center font-semibold">{formatSAR(it.line_total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals + QR */}
      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="flex flex-col items-center gap-1">
          {qrDataUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrDataUrl} alt="رمز QR المعتمد من هيئة الزكاة" width={130} height={130} />
              <p className="text-[9px] text-muted-foreground">امسح للتحقق / Scan to verify</p>
            </>
          ) : trackQrDataUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={trackQrDataUrl} alt={`رمز تتبّع الفاتورة ${invoice.invoice_number ?? ""}`} width={130} height={130} />
              {/* ‏يقول ما هو: رمزُ تتبّعٍ داخليّ لا رمزُ اعتمادٍ ضريبيّ. والخلطُ بينهما
                  ‏يكسر قاعدة «بلا QR صالح = غير معتمد» من طرفها الآخر. */}
              <p className="text-[9px] text-muted-foreground">تتبّع داخليّ / Internal tracking</p>
            </>
          ) : null}
        </div>
        <div className="w-64 text-sm">
          <TotalRow label="المجموع قبل الضريبة / Subtotal" value={formatSAR(invoice.subtotal)} />
          <TotalRow label="ضريبة القيمة المضافة / VAT" value={formatSAR(invoice.vat_amount)} />
          <TotalRow label="الإجمالي شامل الضريبة / Total" value={formatSAR(invoice.total)} bold />
          {/*
            ‏**بيانات الدفع تُطبع حين تكون هناك دفعة.** طلبُ المالك يقرن بالفاتورة
            ‏«بيانات الدفع»، وكان المدفوعُ والمتبقّي داخل التطبيق للمحاسب وحده —
            ‏والعميلُ الذي دفع دفعةً يستلم ورقةً تقول الإجمالَ وكأنه لم يدفع.
            ‏وفاتورةٌ لم يُدفع منها شيء تبقى كما كانت بالضبط، فلا سطرَ زائد بلا معنى.
          */}
          {paid > 0 && (
            <>
              <TotalRow label="المدفوع / Paid" value={formatSAR(paid)} />
              <TotalRow label="المتبقّي / Outstanding" value={formatSAR(outstanding)} bold />
            </>
          )}
        </div>
      </div>
      <p className="mt-3 rounded-md border border-gold/40 bg-gold/5 px-3 py-2 text-center text-xs font-medium">{tafqitSAR(Number(invoice.total))}</p>

      {/* Footer */}
      <div className="mt-6 border-t border-border pt-3 text-center text-[10px] text-muted-foreground">
        {/* ‏عرضٌ فقط — لا يمسّ حقول الفاتورة الضريبية. والبديل المكتوب سابقًا كان الهاتف القديم. */}
        <ContactLine parts={[seller?.phone, seller?.website, seller?.email]} />
        <p>{seller?.address ?? "الدمام، المملكة العربية السعودية"}</p>
      </div>
    </div>
  );
}

function Party({ title, name, vat, cr, addr }: { title: string; name: string; vat?: string | null; cr?: string | null; addr?: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="mb-1 text-xs font-bold text-gold-600">{title}</p>
      <p className="text-sm font-semibold">{name}</p>
      {vat && <p className="text-xs">الرقم الضريبي / VAT: <span className="font-mono">{vat}</span></p>}
      {cr && <p className="text-xs">السجل التجاري / CR: <span className="font-mono">{cr}</span></p>}
      {addr && <p className="mt-1 text-[11px] text-muted-foreground">{addr}</p>}
    </div>
  );
}
function Meta({ label, value }: { label: string; value: string }) {
  return <div><p className="text-[10px] text-muted-foreground">{label}</p><p className="font-medium">{value}</p></div>;
}
function TotalRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between py-1 ${bold ? "mt-1 border-t-2 border-navy font-bold" : "text-muted-foreground"}`} style={bold ? { color: "#01122C" } : undefined}>
      <span className="text-xs">{label}</span><span>{value}</span>
    </div>
  );
}
