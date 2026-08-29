"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight, Printer, FileCode, ShieldCheck, Send, RefreshCw, Plus, CalendarClock, Trash2, AlertTriangle, Pencil,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableEmpty } from "@/components/ui/table";
import { PaymentDialog } from "@/components/finance/payment-dialog";
import { canRecordPaymentOn } from "@/lib/finance/payment-eligibility";
import { InstallmentsDialog } from "@/components/finance/installments-dialog";
import { InvoiceFormDialog } from "@/components/finance/invoice-form-dialog";
import { formatSAR, formatDate } from "@/lib/utils";
import { tafqitSAR } from "@/lib/finance/tafqit";
import { ZATCA_STATUS_AR, ZATCA_STATUS_TONE, ZATCA_KIND_AR } from "@/lib/finance/zatca-status";
import {
  INVOICE_STATUS_AR, INVOICE_STATUS_TONE, PAYMENT_METHOD_AR, INSTALLMENT_STATUS_AR,
  type Invoice, type InvoiceStatus, type PaymentMethod, type InstallmentStatus,
} from "@/lib/types";
import { issueInvoiceAction, resubmitInvoiceAction } from "@/lib/actions/zatca";
import { deleteInvoiceAction, createNoteAction } from "@/lib/actions/finance";
import { DeletePaymentButton } from "@/components/finance/delete-payment-button";
import { CancelInvoiceButton } from "@/components/finance/cancel-invoice-button";

type Inv = {
  id: string; invoice_number: string | null; invoice_type: "standard" | "simplified"; note_type: string | null;
  status: InvoiceStatus; zatca_status: string | null; zatca_icv: number | null; zatca_uuid: string | null;
  issue_date: string | null; supply_date: string | null; due_date: string | null;
  subtotal: number; vat_amount: number; total: number; paid_amount: number; notes: string | null;
  original_invoice_id: string | null; zatca_cleared_at: string | null; client_id: string;
};
type Item = { id: string; description: string; test_key: string | null; quantity: number; unit_price: number; discount: number; vat_rate: number; line_subtotal: number; line_vat: number; line_total: number };
type Client = { id: string; name_ar: string; name_en: string | null; vat_number: string | null; cr_number: string | null; street: string | null; building_no: string | null; district: string | null; city: string | null; postal_code: string | null };
type Pay = { id: string; receipt_number: string | null; paid_at: string; amount: number; method: PaymentMethod };
type Inst = { id: string; seq: number; due_date: string; amount: number; status: InstallmentStatus };
type Sub = { id: number; kind: string; status: string | null; http_status: number | null; error_summary: string | null; created_at: string };

const DOC_LABEL: Record<string, string> = { credit: "إشعار دائن (381)", debit: "إشعار مدين (383)" };

export function InvoiceDetail({
  invoice, items, client, payments, installments, submissions, qrDataUrl, egsReady, originalNumber, canManage,
}: {
  invoice: Inv; items: Item[]; client: Client; payments: Pay[]; installments: Inst[]; submissions: Sub[];
  qrDataUrl: string | null; egsReady: boolean; env: string; originalNumber: string | null; canManage: boolean;
}) {
  // "Can be issued to ZATCA" = never issued (no ICV) and not cancelled — deliberately INDEPENDENT of
  // payment status: a draft that took a deposit flips to partially_paid, but must still be issuable.
  // The commit RPC (0013) already preserves any non-draft status through issuance, so this gate is
  // the only thing that decides it.
  const canIssue = invoice.zatca_icv == null && invoice.status !== "cancelled";
  // Edit/delete stay restricted to a pristine draft (no ICV, still 'draft' → no payments recorded).
  const isPureDraft = invoice.zatca_icv == null && invoice.status === "draft";
  /*
   * ‏**تسجيلُ دفعةٍ وإدارةُ أقساطٍ لا يقفان على الزكاة.**
   *
   * ‏كان الزرّان مشروطين بـ`zatca_icv != null` — أي **بإصدار الفاتورة لدى هيئة
   * ‏الزكاة**. والزكاة **خارج النطاق بأمر المالك**، فالعدّاد لا يُكتب أبدًا
   * ‏والزرّان **لا يظهران قطّ** في صفحة الفاتورة — وهي الموضع الطبيعيّ لهما.
   * ‏وتتبّعُ الدفعات وعددُ الأقساط طلبٌ صريحٌ من المالك عبر واتساب.
   *
   * ‏والشرط يناقض تصميمَ الملفّ نفسه المكتوب فوقه بسطرين: «مسودّةٌ قبضت
   * ‏عربونًا تنقلب إلى `partially_paid`» — فالتصميم يتوقّع دفعاتٍ على مسودّة.
   * ‏والمسار الآخر (تبويبُ العميل) يتيحهما بلا شرط أصلًا — فكان المنع في
   * ‏موضعٍ والإتاحة في آخر: نسختان من الإجراء نفسه اختلفتا.
   *
   * ‏والشرط الصحيح: **فاتورةٌ غير ملغاة** — من `canRecordPaymentOn`، وهي **الدالّة نفسُها**
   * ‏التي يقرأها `recordPaymentAction` و`createInstallmentsAction` قبل الكتابة. ولم
   * ‏يكن في الخادم شرطٌ أصلًا — فرفعُ الشرط الخطأ كشف أنّ الصحيح مفقود.
   */
  const canTakePayment = canManage && canRecordPaymentOn(invoice.status);
  const zatcaStatus = invoice.zatca_status ?? "not_submitted";
  const clientName = client.name_ar || client.name_en || "—";

  // issue-time buyer validation (standard/B2B needs a complete national address + VAT)
  const buyerComplete = !!(client.vat_number && client.street && client.city);
  const needsBuyer = invoice.invoice_type === "standard" && !buyerComplete;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/finance" aria-label="رجوع إلى المالية" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"><ArrowRight className="h-5 w-5" /></Link>
          <div>
            <h1 className="flex items-center gap-2 font-display text-xl font-bold text-navy">
              {invoice.invoice_number ?? "مسودة فاتورة"}
              {invoice.note_type && <span className="text-sm text-gold-600">{DOC_LABEL[invoice.note_type] ?? invoice.note_type}</span>}
            </h1>
            <div className="mt-1 flex items-center gap-2">
              <Badge tone={INVOICE_STATUS_TONE[invoice.status]}>{INVOICE_STATUS_AR[invoice.status]}</Badge>
              <Badge tone={ZATCA_STATUS_TONE[zatcaStatus]}>{ZATCA_STATUS_AR[zatcaStatus]}</Badge>
              {invoice.invoice_type === "simplified" && <span className="text-xs text-muted-foreground">مبسطة (B2C)</span>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {invoice.zatca_icv != null && (
            <>
              <Button asChild variant="outline" size="sm"><Link href={`/finance/invoices/${invoice.id}/print`} target="_blank"><Printer className="h-4 w-4" /> طباعة</Link></Button>
              <Button asChild variant="outline" size="sm"><a href={`/finance/invoices/${invoice.id}/xml`}><FileCode className="h-4 w-4" /> XML</a></Button>
            </>
          )}
          {canManage && isPureDraft && (
            <InvoiceFormDialog
              mode="edit"
              clientId={invoice.client_id}
              invoice={{ id: invoice.id, invoice_type: invoice.invoice_type, supply_date: invoice.supply_date, due_date: invoice.due_date, notes: invoice.notes }}
              initialItems={items.map((it) => ({ description: it.description, test_key: it.test_key ?? undefined, quantity: Number(it.quantity), unit_price: Number(it.unit_price), vat_rate: Number(it.vat_rate) }))}
              trigger={<Button variant="outline" size="sm"><Pencil className="h-4 w-4" /> تعديل</Button>}
            />
          )}
          {canManage && isPureDraft && <DeleteButton invoiceId={invoice.id} clientId={invoice.client_id} />}
          {/* ‏مسودّةٌ نقيّة تُحذف؛ وما بعدها **يُلغى** — والحالتان كانتا بلا زرٍّ للثانية. */}
          {/*
            ‏و`zatca_icv == null` شرطٌ صحيحٌ هنا لا نسخةٌ من العطب الذي أزلناه: فاتورةٌ
            ‏صادرةٌ لدى الهيئة **لا تُلغى** — تُصحَّح بإشعارٍ دائن. والزكاةُ مُطفأةٌ اليوم
            ‏فالشرط لا يمنع شيئًا، ويصير حارسًا يوم تُشغَّل. والفرق أنّ المشروط هنا قيدٌ
            ‏تفرضه الزكاة نفسُها، لا ميزةٌ عاملةٌ عُلِّقت عليها.
          */}
          {canManage && !isPureDraft && invoice.status !== "cancelled" && invoice.zatca_icv == null && <CancelInvoiceButton invoiceId={invoice.id} />}
        </div>
      </div>

      {originalNumber && (
        <p className="text-sm text-muted-foreground">
          إشعار مرتبط بالفاتورة الأصلية <Link className="font-mono text-navy hover:underline" href="/finance">{originalNumber}</Link>
        </p>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left: invoice body */}
        <div className="flex flex-col gap-5 lg:col-span-2">
          <Card>
            <CardHeader><CardTitle>بيانات الفاتورة</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              <Field label="العميل" value={clientName} />
              <Field label="الرقم الضريبي للعميل" value={client.vat_number ?? "—"} mono />
              <Field label="النوع" value={invoice.invoice_type === "standard" ? "ضريبية (B2B)" : "مبسطة (B2C)"} />
              <Field label="تاريخ الإصدار" value={formatDate(invoice.issue_date)} />
              <Field label="تاريخ التوريد" value={formatDate(invoice.supply_date)} />
              <Field label="تاريخ الاستحقاق" value={formatDate(invoice.due_date)} />
              {/*
                ‏**الملاحظات لم تكن تُعرض قطّ.** كانت تُقرأ من القاعدة وتُمرَّر إلى حوار
                ‏التعديل وحده — فالمحاسبُ يكتبها عند الإنشاء ثمّ لا يراها إلا بفتح
                ‏«تعديل»، وهو زرٌّ لا يظهر إلا على مسودّةٍ نقيّة. وانكشف حين وعد حوارُ
                ‏الإلغاء بأنّ السبب «يُحفظ في ملاحظاتها»: مُشِيَت الرحلةُ فإذا السببُ
                ‏محفوظٌ ولا يُرى. ووعدٌ لا يُرى كوعدٍ لم يقع.
              */}
              {invoice.notes?.trim() && (
                <div className="col-span-2 sm:col-span-3">
                  <p className="text-xs text-muted-foreground">ملاحظات</p>
                  <p className="whitespace-pre-line text-sm text-navy">{invoice.notes.trim()}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>البنود</CardTitle></CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>الوصف</TableHead><TableHead>الكمية</TableHead><TableHead>السعر</TableHead>
                    <TableHead>الخصم</TableHead><TableHead>الضريبة</TableHead><TableHead>الإجمالي</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((it) => (
                    <TableRow key={it.id}>
                      <TableCell className="text-sm">{it.description}</TableCell>
                      <TableCell className="text-sm">{Number(it.quantity)}</TableCell>
                      <TableCell className="text-sm">{formatSAR(it.unit_price)}</TableCell>
                      <TableCell className="text-sm">{Number(it.discount) > 0 ? formatSAR(it.discount) : "—"}</TableCell>
                      <TableCell className="text-sm">{formatSAR(it.line_vat)}</TableCell>
                      <TableCell className="text-sm font-semibold">{formatSAR(it.line_total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex flex-col items-end gap-1 border-t border-border p-4 text-sm">
                <Row label="المجموع قبل الضريبة" value={formatSAR(invoice.subtotal)} />
                <Row label="ضريبة القيمة المضافة (15%)" value={formatSAR(invoice.vat_amount)} />
                <Row label="الإجمالي شامل الضريبة" value={formatSAR(invoice.total)} bold />
                <p className="mt-2 w-full rounded-md bg-muted/50 px-3 py-2 text-center text-xs text-muted-foreground">{tafqitSAR(Number(invoice.total))}</p>
              </div>
            </CardContent>
          </Card>

          {/* Payments */}
          <Card>
            <CardHeader>
              <CardTitle>المدفوعات</CardTitle>
              {canTakePayment && (
                <PaymentDialog clientId={invoice.client_id} invoices={[invoice as unknown as Invoice]} defaultInvoiceId={invoice.id}
                  trigger={<Button variant="gold" size="sm"><Plus className="h-4 w-4" /> تسجيل دفعة</Button>} />
              )}
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader><TableRow><TableHead>السند</TableHead><TableHead>التاريخ</TableHead><TableHead>المبلغ</TableHead><TableHead>الطريقة</TableHead>{canManage && <TableHead className="w-10"><span className="sr-only">إجراءات</span></TableHead>}</TableRow></TableHeader>
                <TableBody>
                  {payments.length === 0 && <TableEmpty colSpan={canManage ? 5 : 4}>لا مدفوعات.</TableEmpty>}
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs">{p.receipt_number}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{formatDate(p.paid_at)}</TableCell>
                      <TableCell className="text-sm font-semibold text-green-700">{formatSAR(p.amount)}</TableCell>
                      <TableCell className="text-sm">{PAYMENT_METHOD_AR[p.method]}</TableCell>
                      {/* ‏الزرُّ هنا لأنّ الرسالة تُقرأ هنا: القاعدة تمنع إلغاء فاتورةٍ عليها
                          ‏دفعات وتقول «احذف الدفعات أوّلًا» — وكان الحذف متاحًا في تبويب
                          ‏العميل وحده، فالإرشادُ يُقرأ في مكانٍ لا سبيل فيه إلى تنفيذه. */}
                      {canManage && (
                        <TableCell className="p-1">
                          <DeletePaymentButton
                            clientId={invoice.client_id} invoiceId={invoice.id}
                            paymentId={p.id} receipt={p.receipt_number} amount={Number(p.amount)}
                          />
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {installments.length > 0 && (
            <Card>
              <CardHeader><CardTitle>الأقساط</CardTitle></CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader><TableRow><TableHead>#</TableHead><TableHead>الاستحقاق</TableHead><TableHead>المبلغ</TableHead><TableHead>الحالة</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {installments.map((x) => (
                      <TableRow key={x.id}>
                        <TableCell>{x.seq}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDate(x.due_date)}</TableCell>
                        <TableCell>{formatSAR(x.amount)}</TableCell>
                        <TableCell><Badge tone={x.status === "paid" ? "success" : x.status === "partial" ? "warning" : "neutral"}>{INSTALLMENT_STATUS_AR[x.status]}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: ZATCA panel */}
        <div className="flex flex-col gap-5">
          <ZatcaPanel
            invoice={invoice} zatcaStatus={zatcaStatus} qrDataUrl={qrDataUrl} egsReady={egsReady}
            needsBuyer={needsBuyer} canManage={canManage} submissions={submissions}
            items={items} canIssue={canIssue}
          />
          {canTakePayment && installments.length === 0 && (
            <ManageInstallmentsCard clientId={invoice.client_id} invoice={invoice as unknown as Invoice} />
          )}
        </div>
      </div>
    </div>
  );
}

function ZatcaPanel({
  invoice, zatcaStatus, qrDataUrl, egsReady, needsBuyer, canManage, submissions, items, canIssue,
}: {
  invoice: Inv; zatcaStatus: string; qrDataUrl: string | null; egsReady: boolean; needsBuyer: boolean;
  canManage: boolean; submissions: Sub[]; items: Item[]; canIssue: boolean;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const latestError = submissions.find((s) => s.error_summary)?.error_summary ?? null;

  function issue() {
    start(async () => {
      const res = await issueInvoiceAction(invoice.id);
      if (res.ok) {
        toast.success(`تم الاعتماد لدى الزكاة — ${ZATCA_STATUS_AR[res.zatcaStatus ?? "cleared"]}`);
        if (res.warning) toast.warning(res.warning, { duration: 12000 });
        router.refresh();
      } else toast.error(res.error);
    });
  }
  function resubmit() {
    start(async () => {
      const res = await resubmitInvoiceAction(invoice.id);
      if (res.ok) {
        toast.success("تمت إعادة الإرسال بنجاح");
        if (res.warning) toast.warning(res.warning, { duration: 12000 });
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Card className="border-navy/20">
      <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-gold-600" /> هيئة الزكاة والضريبة (فاتورة)</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">الحالة</span>
          <Badge tone={ZATCA_STATUS_TONE[zatcaStatus]}>{ZATCA_STATUS_AR[zatcaStatus]}</Badge>
        </div>
        {invoice.zatca_icv != null && (
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>عدّاد الفاتورة (ICV)</span><span className="font-mono">{invoice.zatca_icv}</span>
          </div>
        )}

        {/* QR */}
        {qrDataUrl && (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrDataUrl} alt="رمز الاستجابة السريعة" width={180} height={180} />
            <p className="text-[10px] text-muted-foreground">رمز QR المعتمد من الزكاة</p>
          </div>
        )}

        {/* Not yet issued → issue (independent of payment status; blocked only for cancelled) */}
        {canIssue && (
          <>
            {!egsReady && (
              <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">لم تُفعَّل وحدة إصدار الفواتير بعد — أكمِل الربط من صفحة الإعدادات.</p>
            )}
            {needsBuyer && (
              <p className="flex items-start gap-1.5 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                الفاتورة الضريبية (B2B) تتطلب رقمًا ضريبيًا وعنوانًا وطنيًا مكتملًا للعميل قبل الاعتماد.
              </p>
            )}
            {canManage && (
              <Button onClick={issue} disabled={pending || !egsReady || needsBuyer} className="w-full">
                <Send className="h-4 w-4" /> {pending ? "جارٍ الاعتماد…" : "اعتماد لدى الزكاة"}
              </Button>
            )}
          </>
        )}

        {/* Signed but not cleared → resubmit */}
        {zatcaStatus === "signed" && canManage && (
          <>
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">تم توقيع الفاتورة وتثبيتها في السلسلة، لكن لم يكتمل الإرسال للهيئة. يمكن إعادة المحاولة بأمان.</p>
            <Button onClick={resubmit} disabled={pending} variant="outline" className="w-full"><RefreshCw className="h-4 w-4" /> {pending ? "جارٍ…" : "إعادة الإرسال"}</Button>
          </>
        )}

        {/* Rejected → show errors + credit note */}
        {zatcaStatus === "rejected" && (
          <div className="flex flex-col gap-2">
            <div className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-800">
              <p className="mb-1 font-semibold">رفضت الهيئة الفاتورة:</p>
              <p className="whitespace-pre-wrap">{latestError ?? "بدون تفاصيل"}</p>
            </div>
            <p className="text-[11px] text-muted-foreground">رقم العدّاد مُستهلك — التصحيح يكون بإشعار دائن، لا بإعادة استخدام الرقم.</p>
            {canManage && <NoteDialog invoice={invoice} items={items} />}
          </div>
        )}

        {/* Cleared / reported → allow credit/debit note */}
        {(zatcaStatus === "cleared" || zatcaStatus === "reported") && canManage && (
          <NoteDialog invoice={invoice} items={items} />
        )}

        {/* submission history */}
        {submissions.length > 0 && (
          <div className="border-t border-border pt-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">سجل الإرسال</p>
            <ul className="flex flex-col gap-1 text-[11px] text-muted-foreground">
              {submissions.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2">
                  <span>
                    {ZATCA_KIND_AR[s.kind] ?? s.kind} — {ZATCA_STATUS_AR[s.status ?? ""] ?? s.status}
                    {s.http_status ? <span dir="ltr"> ({s.http_status})</span> : null}
                  </span>
                  <span className="text-muted-foreground/70">{formatDate(s.created_at)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function NoteDialog({ invoice, items }: { invoice: Inv; items: Item[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [noteType, setNoteType] = React.useState<"credit" | "debit">("credit");
  const [reason, setReason] = React.useState("");

  function create() {
    if (!reason.trim()) return toast.error("أدخل سبب الإشعار");
    start(async () => {
      const res = await createNoteAction({
        original_invoice_id: invoice.id, note_type: noteType, note_reason: reason,
        items: items.map((it) => ({ description: it.description, test_key: it.test_key ?? undefined, quantity: Number(it.quantity), unit_price: Number(it.unit_price), vat_rate: Number(it.vat_rate), discount: Number(it.discount) })),
      });
      if (!res.ok) { toast.error(res.error); return; }
      toast.success("تم إنشاء الإشعار كمسودة");
      setOpen(false);
      if (res.id) router.push(`/finance/invoices/${res.id}`);
      else router.refresh();
    });
  }

  return (
    <>
      <Button variant="outline" size="sm" className="w-full" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> إنشاء إشعار دائن/مدين</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>إشعار دائن / مدين</DialogTitle>
            <DialogDescription>يُنشأ كمسودة بنفس بنود الفاتورة الأصلية — عدِّلها ثم اعتمِدها لدى الزكاة.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>نوع الإشعار</Label>
              <Select value={noteType} onValueChange={(v) => setNoteType(v as "credit" | "debit")}>
                <SelectTrigger aria-label="نوع الإشعار"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="credit">دائن (381) — تخفيض/إلغاء</SelectItem>
                  <SelectItem value="debit">مدين (383) — زيادة</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>السبب</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب الإشعار" />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={create} disabled={pending}>{pending ? "جارٍ…" : "إنشاء المسودة"}</Button>
            <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ManageInstallmentsCard({ clientId, invoice }: { clientId: string; invoice: Invoice }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarClock className="h-4 w-4" /> جدول أقساط</div>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>إدارة الأقساط</Button>
        <InstallmentsDialog clientId={clientId} invoice={invoice} installments={[]} open={open} onOpenChange={setOpen} />
      </CardContent>
    </Card>
  );
}

function DeleteButton({ invoiceId, clientId }: { invoiceId: string; clientId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();

  function onDelete() {
    start(async () => {
      const res = await deleteInvoiceAction(invoiceId, clientId);
      if (res.ok) { toast.success("تم حذف المسودة"); router.push("/finance"); }
      else { toast.error(res.error); setOpen(false); }
    });
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Trash2 className="h-4 w-4 text-destructive" /> حذف
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف مسودة الفاتورة</DialogTitle>
            <DialogDescription>سيتم حذف هذه المسودة وجميع بنودها. هل أنت متأكد؟</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive" onClick={onDelete} disabled={pending}>
              {pending ? "جارٍ الحذف…" : "نعم، حذف"}
            </Button>
            <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`font-medium text-navy ${mono ? "font-mono text-xs" : ""}`}>{value}</p>
    </div>
  );
}
function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex w-64 justify-between ${bold ? "border-t border-border pt-1 font-bold text-navy" : "text-muted-foreground"}`}>
      <span>{label}</span><span>{value}</span>
    </div>
  );
}
