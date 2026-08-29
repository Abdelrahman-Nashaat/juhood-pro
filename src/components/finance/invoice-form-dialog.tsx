"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatSAR } from "@/lib/utils";
import { createInvoiceAction, updateInvoiceAction } from "@/lib/actions/finance";

// test_key is carried invisibly on auto-populated rows (from a service request's tests) so the
// invoice_items → tests traceability survives to the DB; it is never shown as an editable field.
import { prefillRows, EMPTY_ROW, type LineRow, type PrefillItem } from "@/lib/finance/invoice-line-prefill";

export type InvoiceEditorInvoice = {
  id: string;
  invoice_type: "standard" | "simplified";
  supply_date: string | null;
  due_date: string | null;
  notes: string | null;
};

/**
 * Create / edit an invoice with dynamic line items. Shared by the client financials tab (locked
 * client) and the /finance module (client selectable + type/dates). Edit is only offered for
 * drafts (the server also enforces it — issued invoices are immutable).
 */
export function InvoiceFormDialog({
  clientId, clients, requests = [], mode = "create", invoice, initialItems, serviceRequestId, headerNote, trigger,
}: {
  clientId?: string;
  clients?: { id: string; name: string }[];
  requests?: { id: string; serial: string | null; title: string | null }[];
  mode?: "create" | "edit";
  invoice?: InvoiceEditorInvoice;
  /**
   * ‏بنودٌ تُملأ بها الشاشة. و`unit_price` **اختياريّ فيها بقصد**: من لا يعرف السعر
   * ‏يحذف الحقل فيصل فارغًا، ولا يُكتب `0` نيابةً عن «لا أعرف» — انظر `invoice-line-prefill`.
   */
  initialItems?: PrefillItem[];
  /** When set (e.g. "invoice this request"), the new invoice is linked to this request automatically. */
  serviceRequestId?: string;
  /** Optional notice rendered at the top of the dialog (e.g. "this request is already invoiced"). */
  headerNote?: React.ReactNode;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();

  const [client, setClient] = React.useState(clientId ?? "");
  const [invoiceType, setInvoiceType] = React.useState<"standard" | "simplified">(invoice?.invoice_type ?? "standard");
  const [supplyDate, setSupplyDate] = React.useState(invoice?.supply_date ?? "");
  const [dueDate, setDueDate] = React.useState(invoice?.due_date ?? "");
  const [requestId, setRequestId] = React.useState<string>(serviceRequestId ?? "");
  const [rows, setRows] = React.useState<LineRow[]>(() => prefillRows(initialItems));

  const hintId = React.useId();

  const subtotal = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unit_price) || 0), 0);
  const vat = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unit_price) || 0) * (Number(r.vat_rate) || 0) / 100, 0);

  function update(i: number, key: keyof LineRow, val: string) {
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, [key]: val } : r)));
  }

  function reset() {
    setRows([{ ...EMPTY_ROW }]); setSupplyDate(""); setDueDate(""); setRequestId(serviceRequestId ?? "");
    if (!clientId) setClient("");
  }

  function submit() {
    if (!client) return toast.error("اختر العميل");
    // No || fallbacks here: a deliberate 0 quantity or 0% VAT (zero-rated) must reach the server
    // as entered — the schema rejects what is invalid, instead of silently billing 1 × 15%.
    const items: { description: string; test_key?: string; quantity: number; unit_price: number; vat_rate: number; discount: number }[] = [];
    for (const [i, r] of rows.entries()) {
      if (!r.description.trim()) continue;
      const quantity = Number(r.quantity), unit_price = Number(r.unit_price), vat_rate = Number(r.vat_rate);
      if (r.quantity.trim() === "" || !Number.isFinite(quantity)) return toast.error(`البند ${i + 1}: أدخل الكمية`);
      if (r.unit_price.trim() === "" || !Number.isFinite(unit_price)) return toast.error(`البند ${i + 1}: أدخل سعر الوحدة`);
      if (r.vat_rate.trim() === "" || !Number.isFinite(vat_rate)) return toast.error(`البند ${i + 1}: أدخل نسبة الضريبة`);
      items.push({ description: r.description, test_key: r.test_key, quantity, unit_price, vat_rate, discount: 0 });
    }
    if (items.length === 0) return toast.error("أضف بندًا واحدًا على الأقل");

    start(async () => {
      const payload = {
        client_id: client, invoice_type: invoiceType, supply_date: supplyDate, due_date: dueDate,
        service_request_id: requestId || "", items,
      };
      const res = mode === "edit" && invoice
        ? await updateInvoiceAction(invoice.id, payload)
        : await createInvoiceAction(payload);
      if (res.ok) {
        toast.success(mode === "edit" ? "تم تحديث الفاتورة" : "تم إنشاء الفاتورة (مسودة)");
        if (mode === "create") reset();
        setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button size="sm"><Plus className="h-4 w-4" /> فاتورة جديدة</Button>}
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "تعديل الفاتورة" : "فاتورة جديدة"}</DialogTitle>
          <DialogDescription>أضف بنود الخدمات. تُحسب الضريبة والإجمالي تلقائيًا. تُحفظ كمسودة حتى الاعتماد لدى الزكاة.</DialogDescription>
        </DialogHeader>

        {headerNote && (
          <div className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">{headerNote}</div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {clients && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label>العميل</Label>
              <Select value={client} onValueChange={setClient}>
                <SelectTrigger aria-label="العميل"><SelectValue placeholder="اختر العميل" /></SelectTrigger>
                <SelectContent>
                  {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label>نوع الفاتورة</Label>
            <Select value={invoiceType} onValueChange={(v) => setInvoiceType(v as "standard" | "simplified")}>
              <SelectTrigger aria-label="نوع الفاتورة"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="standard">ضريبية (منشأة B2B)</SelectItem>
                <SelectItem value="simplified">مبسطة (فرد B2C)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>تاريخ التوريد (اختياري)</Label>
            <Input type="date" dir="ltr" value={supplyDate} onChange={(e) => setSupplyDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>تاريخ الاستحقاق (اختياري)</Label>
            <Input type="date" dir="ltr" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          {requests.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label>ربط بطلب (اختياري)</Label>
              <Select value={requestId} onValueChange={setRequestId}>
                <SelectTrigger aria-label="ربط بطلب (اختياري)"><SelectValue placeholder="بدون" /></SelectTrigger>
                <SelectContent>
                  {requests.map((r) => <SelectItem key={r.id} value={r.id}>{r.serial} — {r.title ?? "طلب"}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="hidden gap-2 text-xs font-semibold text-muted-foreground sm:grid sm:grid-cols-[1fr_5rem_7rem_5rem_2rem]">
            <span>الوصف</span><span>الكمية</span><span>سعر الوحدة</span><span>الضريبة %</span><span></span>
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_5rem_7rem_5rem_2rem] sm:items-center">
              <Input placeholder="وصف الخدمة" value={r.description} onChange={(e) => update(i, "description", e.target.value)} />
              <Input type="number" min="0" step="0.001" dir="ltr" value={r.quantity} onChange={(e) => update(i, "quantity", e.target.value)} />
              <Input type="number" min="0" step="0.01" dir="ltr" value={r.unit_price} onChange={(e) => update(i, "unit_price", e.target.value)} />
              <Input type="number" min="0" max="100" step="0.01" dir="ltr" value={r.vat_rate} onChange={(e) => update(i, "vat_rate", e.target.value)} />
              <Button type="button" variant="ghost" size="icon" onClick={() => setRows((rs) => rs.length > 1 ? rs.filter((_, idx) => idx !== i) : rs)} aria-label="حذف البند">
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setRows((rs) => [...rs, { ...EMPTY_ROW }])}>
            <Plus className="h-4 w-4" /> إضافة بند
          </Button>
        </div>

        <div className="flex flex-col items-end gap-1 border-t border-border pt-3 text-sm">
          <div className="flex w-56 justify-between"><span className="text-muted-foreground">المجموع قبل الضريبة</span><span>{formatSAR(subtotal)}</span></div>
          <div className="flex w-56 justify-between"><span className="text-muted-foreground">ضريبة القيمة المضافة</span><span>{formatSAR(vat)}</span></div>
          <div className="flex w-56 justify-between font-bold text-navy"><span>الإجمالي</span><span>{formatSAR(subtotal + vat)}</span></div>
        </div>

        {/*
          ‏زرٌّ معطَّلٌ بلا سبب طريقٌ مسدود: بعد أن صارت الأسعارُ تصل **فارغة** من صفحة
          ‏الطلب، يفتح المحاسبُ الحوارَ فيجد الحفظ معطَّلًا ولا شيء يقول لماذا. فالسببُ
          ‏مكتوبٌ، ومربوطٌ بالزرّ بـ`aria-describedby` ليُقرأ صوتيًّا أيضًا.
        */}
        <DialogFooter className="flex-col items-stretch gap-2 sm:flex-row sm:items-center">
          {subtotal <= 0 && (
            <p id={hintId} className="text-xs text-muted-foreground sm:me-auto">
              أدخل سعر الوحدة لبندٍ واحد على الأقل — الحفظ معطَّل ما دام الإجمالي صفرًا.
            </p>
          )}
          <Button onClick={submit} disabled={pending || subtotal <= 0} aria-describedby={subtotal <= 0 ? hintId : undefined}>{pending ? "جارٍ الحفظ…" : mode === "edit" ? "حفظ التعديلات" : "إنشاء الفاتورة"}</Button>
          <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
