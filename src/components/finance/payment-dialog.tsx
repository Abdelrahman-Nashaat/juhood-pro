"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatSAR } from "@/lib/utils";
import { PAYMENT_METHOD_AR, type Invoice, type PaymentMethod } from "@/lib/types";
import { recordPaymentAction } from "@/lib/actions/finance";

/** Record a payment against one of the given invoices. Prop-driven so it is shared by the client
 *  financials tab and the /finance module. */
export function PaymentDialog({
  clientId, invoices, defaultInvoiceId, trigger, open: openProp, onOpenChange,
}: {
  clientId: string;
  invoices: Invoice[];
  defaultInvoiceId?: string;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
}) {
  const router = useRouter();
  const [openState, setOpenState] = React.useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openState;
  const setOpen = (v: boolean) => (controlled ? onOpenChange?.(v) : setOpenState(v));
  const [pending, start] = React.useTransition();
  const [invoiceId, setInvoiceId] = React.useState(defaultInvoiceId ?? (invoices.length === 1 ? invoices[0].id : ""));
  /*
   * ‏`useId` لا معرّفٌ حرفيّ: هذا الحوار يُصَيّر **مرّةً لكلّ صفّ فاتورة** في
   * ‏تبويب العميل، فمعرّفٌ ثابت يتكرّر في الصفحة ويربط التسمية بأوّل حقل وجده.
   * ‏وهو نفسُ ما يفعله `NumField` في بقيّة النماذج.
   */
  const uid = React.useId();
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState<PaymentMethod>("bank_transfer");
  const [reference, setReference] = React.useState("");

  // reflect a (re)opened default invoice without an effect (adjust state during render on prop change)
  const [syncedDefault, setSyncedDefault] = React.useState(defaultInvoiceId);
  if (defaultInvoiceId !== syncedDefault) {
    setSyncedDefault(defaultInvoiceId);
    if (defaultInvoiceId) setInvoiceId(defaultInvoiceId);
  }

  function submit() {
    start(async () => {
      const res = await recordPaymentAction({ client_id: clientId, invoice_id: invoiceId || "", amount: Number(amount), method, reference });
      if (res.ok) {
        toast.success("تم تسجيل الدفعة");
        setAmount(""); setReference(""); setOpen(false); router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>تسجيل دفعة</DialogTitle>
          <DialogDescription>سيُحدَّث رصيد الفاتورة وحالة القسط تلقائيًا.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {invoices.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <Label>الفاتورة</Label>
              <Select value={invoiceId} onValueChange={setInvoiceId}>
                <SelectTrigger aria-label="الفاتورة"><SelectValue placeholder="اختر الفاتورة" /></SelectTrigger>
                <SelectContent>
                  {invoices.map((i) => (
                    <SelectItem key={i.id} value={i.id}>{i.invoice_number} — {formatSAR(i.total)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${uid}-amount`}>المبلغ (ر.س)</Label>
            <Input id={`${uid}-amount`} type="number" min="0" step="0.01" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>طريقة الدفع</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
              <SelectTrigger aria-label="طريقة الدفع"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(PAYMENT_METHOD_AR) as PaymentMethod[]).map((m) => (
                  <SelectItem key={m} value={m}>{PAYMENT_METHOD_AR[m]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${uid}-reference`}>مرجع / رقم العملية (اختياري)</Label>
            <Input id={`${uid}-reference`} dir="ltr" value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={pending || !amount || (invoices.length > 0 && !invoiceId)}>
            {pending ? "جارٍ الحفظ…" : "تسجيل"}
          </Button>
          <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
