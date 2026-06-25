"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Wallet, Receipt, CalendarClock, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { formatSAR, formatDate } from "@/lib/utils";
import {
  INVOICE_STATUS_AR, INVOICE_STATUS_TONE, INSTALLMENT_STATUS_AR,
  PAYMENT_METHOD_AR, type Invoice, type Payment, type Installment, type PaymentMethod,
} from "@/lib/types";
import {
  createInvoiceAction, recordPaymentAction, createInstallmentsAction,
  deleteInvoiceAction, deletePaymentAction,
} from "@/lib/actions/finance";

type Props = {
  clientId: string;
  invoices: Invoice[];
  payments: Payment[];
  installmentsByInvoice: Record<string, Installment[]>;
  requests: { id: string; serial: string | null; title: string | null }[];
};

export function ClientFinancials({ clientId, invoices, payments, installmentsByInvoice, requests }: Props) {
  const totalInvoiced = invoices.reduce((s, i) => s + Number(i.total), 0);
  const totalPaid = invoices.reduce((s, i) => s + Number(i.paid_amount), 0);
  const outstanding = totalInvoiced - totalPaid;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard icon={<Receipt className="h-5 w-5" />} label="إجمالي الفواتير" value={formatSAR(totalInvoiced)} tone="navy" />
        <SummaryCard icon={<Wallet className="h-5 w-5" />} label="إجمالي المدفوع" value={formatSAR(totalPaid)} tone="green" />
        <SummaryCard icon={<CalendarClock className="h-5 w-5" />} label="المتبقي" value={formatSAR(outstanding)} tone={outstanding > 0 ? "gold" : "green"} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>الفواتير</CardTitle>
          <NewInvoiceDialog clientId={clientId} requests={requests} />
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>رقم الفاتورة</TableHead>
                <TableHead>التاريخ</TableHead>
                <TableHead>الإجمالي (شامل الضريبة)</TableHead>
                <TableHead>المدفوع</TableHead>
                <TableHead>الحالة</TableHead>
                <TableHead>الأقساط</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.length === 0 && <TableEmpty colSpan={7}>لا توجد فواتير بعد.</TableEmpty>}
              {invoices.map((inv) => {
                const insts = installmentsByInvoice[inv.id] ?? [];
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs">{inv.invoice_number}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(inv.issue_date)}</TableCell>
                    <TableCell className="font-semibold">{formatSAR(inv.total)}</TableCell>
                    <TableCell className="text-sm">{formatSAR(inv.paid_amount)}</TableCell>
                    <TableCell><Badge tone={INVOICE_STATUS_TONE[inv.status]}>{INVOICE_STATUS_AR[inv.status]}</Badge></TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {insts.length > 0 ? `${insts.filter((x) => x.status === "paid").length}/${insts.length}` : "—"}
                    </TableCell>
                    <TableCell>
                      <InvoiceActions clientId={clientId} invoice={inv} installments={insts} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>المدفوعات</CardTitle>
          <PaymentDialog
            clientId={clientId}
            invoices={invoices}
            trigger={<Button variant="gold" size="sm"><Plus className="h-4 w-4" /> تسجيل دفعة</Button>}
          />
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>رقم السند</TableHead>
                <TableHead>التاريخ</TableHead>
                <TableHead>المبلغ</TableHead>
                <TableHead>طريقة الدفع</TableHead>
                <TableHead>الفاتورة</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.length === 0 && <TableEmpty colSpan={6}>لا توجد مدفوعات بعد.</TableEmpty>}
              {payments.map((p) => {
                const inv = invoices.find((i) => i.id === p.invoice_id);
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.receipt_number}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(p.paid_at)}</TableCell>
                    <TableCell className="font-semibold text-green-700">{formatSAR(p.amount)}</TableCell>
                    <TableCell className="text-sm">{PAYMENT_METHOD_AR[p.method]}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{inv?.invoice_number ?? "—"}</TableCell>
                    <TableCell><DeletePaymentButton clientId={clientId} paymentId={p.id} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: "navy" | "green" | "gold" }) {
  const toneCls = tone === "green" ? "text-green-700" : tone === "gold" ? "text-gold-600" : "text-navy";
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className={`flex h-11 w-11 items-center justify-center rounded-lg bg-muted ${toneCls}`}>{icon}</div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`font-display text-lg font-bold ${toneCls}`}>{value}</p>
      </div>
    </div>
  );
}

// ===== New invoice (with dynamic line items) =====
type LineRow = { description: string; quantity: string; unit_price: string; vat_rate: string };
const EMPTY_ROW: LineRow = { description: "", quantity: "1", unit_price: "", vat_rate: "15" };

function NewInvoiceDialog({ clientId, requests }: { clientId: string; requests: Props["requests"] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [rows, setRows] = React.useState<LineRow[]>([{ ...EMPTY_ROW }]);
  const [dueDate, setDueDate] = React.useState("");
  const [requestId, setRequestId] = React.useState<string>("");

  const subtotal = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unit_price) || 0), 0);
  const vat = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unit_price) || 0) * (Number(r.vat_rate) || 0) / 100, 0);

  function update(i: number, key: keyof LineRow, val: string) {
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, [key]: val } : r)));
  }

  function submit() {
    start(async () => {
      const res = await createInvoiceAction({
        client_id: clientId,
        due_date: dueDate,
        service_request_id: requestId || "",
        items: rows
          .filter((r) => r.description.trim())
          .map((r) => ({
            description: r.description,
            quantity: Number(r.quantity) || 1,
            unit_price: Number(r.unit_price) || 0,
            vat_rate: Number(r.vat_rate) || 15,
            discount: 0,
          })),
      });
      if (res.ok) {
        toast.success("تم إنشاء الفاتورة");
        setRows([{ ...EMPTY_ROW }]); setDueDate(""); setRequestId(""); setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus className="h-4 w-4" /> فاتورة جديدة</Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>فاتورة جديدة</DialogTitle>
          <DialogDescription>أضف بنود الخدمات. تُحسب الضريبة (15%) والإجمالي تلقائيًا.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label>تاريخ الاستحقاق</Label>
            <Input type="date" dir="ltr" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          {requests.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label>ربط بطلب (اختياري)</Label>
              <Select value={requestId} onValueChange={setRequestId}>
                <SelectTrigger><SelectValue placeholder="بدون" /></SelectTrigger>
                <SelectContent>
                  {requests.map((r) => (
                    <SelectItem key={r.id} value={r.id}>{r.serial} — {r.title ?? "طلب"}</SelectItem>
                  ))}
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

        <DialogFooter>
          <Button onClick={submit} disabled={pending || subtotal <= 0}>{pending ? "جارٍ الحفظ…" : "إنشاء الفاتورة"}</Button>
          <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ===== Per-invoice actions =====
function InvoiceActions({ clientId, invoice, installments }: { clientId: string; invoice: Invoice; installments: Installment[] }) {
  const router = useRouter();
  const [payOpen, setPayOpen] = React.useState(false);
  const [instOpen, setInstOpen] = React.useState(false);
  const [delPending, startDel] = React.useTransition();

  function del() {
    startDel(async () => {
      const res = await deleteInvoiceAction(invoice.id, clientId);
      if (res.ok) { toast.success("تم حذف الفاتورة"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="إجراءات"><MoreHorizontal className="h-4 w-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setPayOpen(true); }}>
            <Wallet className="h-4 w-4" /> تسجيل دفعة
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setInstOpen(true); }}>
            <CalendarClock className="h-4 w-4" /> إدارة الأقساط
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={(e) => { e.preventDefault(); del(); }} disabled={delPending}>
            <Trash2 className="h-4 w-4" /> حذف الفاتورة
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <PaymentDialog clientId={clientId} invoices={[invoice]} defaultInvoiceId={invoice.id} open={payOpen} onOpenChange={setPayOpen} />
      <InstallmentsDialog clientId={clientId} invoice={invoice} installments={installments} open={instOpen} onOpenChange={setInstOpen} />
    </>
  );
}

// ===== Record payment =====
function PaymentDialog({
  clientId, invoices, defaultInvoiceId, trigger, open: openProp, onOpenChange,
}: {
  clientId: string; invoices: Invoice[]; defaultInvoiceId?: string;
  trigger?: React.ReactNode; open?: boolean; onOpenChange?: (v: boolean) => void;
}) {
  const router = useRouter();
  const [openState, setOpenState] = React.useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openState;
  const setOpen = (v: boolean) => (controlled ? onOpenChange?.(v) : setOpenState(v));
  const [pending, start] = React.useTransition();
  const [invoiceId, setInvoiceId] = React.useState(
    defaultInvoiceId ?? (invoices.length === 1 ? invoices[0].id : "")
  );
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState<PaymentMethod>("bank_transfer");
  const [reference, setReference] = React.useState("");

  // When the dialog is (re)opened for a specific invoice, reflect it without an effect
  // (react.dev "you might not need an effect" — adjust state during render on prop change).
  const [syncedDefault, setSyncedDefault] = React.useState(defaultInvoiceId);
  if (defaultInvoiceId !== syncedDefault) {
    setSyncedDefault(defaultInvoiceId);
    if (defaultInvoiceId) setInvoiceId(defaultInvoiceId);
  }

  function submit() {
    start(async () => {
      const res = await recordPaymentAction({
        client_id: clientId, invoice_id: invoiceId || "", amount: Number(amount), method, reference,
      });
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
                <SelectTrigger><SelectValue placeholder="اختر الفاتورة" /></SelectTrigger>
                <SelectContent>
                  {invoices.map((i) => (
                    <SelectItem key={i.id} value={i.id}>{i.invoice_number} — {formatSAR(i.total)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label>المبلغ (ر.س)</Label>
            <Input type="number" min="0" step="0.01" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>طريقة الدفع</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(PAYMENT_METHOD_AR) as PaymentMethod[]).map((m) => (
                  <SelectItem key={m} value={m}>{PAYMENT_METHOD_AR[m]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>مرجع / رقم العملية (اختياري)</Label>
            <Input dir="ltr" value={reference} onChange={(e) => setReference(e.target.value)} />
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

// ===== Installments =====
function InstallmentsDialog({
  clientId, invoice, installments, open, onOpenChange,
}: {
  clientId: string; invoice: Invoice; installments: Installment[]; open: boolean; onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [count, setCount] = React.useState("3");
  const [startDate, setStartDate] = React.useState("");
  const [frequency, setFrequency] = React.useState<"monthly" | "biweekly">("monthly");

  function generate() {
    start(async () => {
      const res = await createInstallmentsAction(
        invoice.id, clientId, Number(count),
        startDate || new Date().toISOString().slice(0, 10), frequency
      );
      if (res.ok) { toast.success("تم إنشاء جدول الأقساط"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>أقساط الفاتورة {invoice.invoice_number}</DialogTitle>
          <DialogDescription>الإجمالي {formatSAR(invoice.total)}. سيُقسَّم بالتساوي مع جبر الكسور في القسط الأخير.</DialogDescription>
        </DialogHeader>

        {installments.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow><TableHead>#</TableHead><TableHead>الاستحقاق</TableHead><TableHead>المبلغ</TableHead><TableHead>الحالة</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {installments.map((x) => (
                <TableRow key={x.id}>
                  <TableCell>{x.seq}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(x.due_date)}</TableCell>
                  <TableCell>{formatSAR(x.amount)}</TableCell>
                  <TableCell>
                    <Badge tone={x.status === "paid" ? "success" : x.status === "partial" ? "warning" : "neutral"}>
                      {INSTALLMENT_STATUS_AR[x.status]}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label>عدد الأقساط</Label>
            <Input type="number" min="1" max="60" dir="ltr" value={count} onChange={(e) => setCount(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>تاريخ أول قسط</Label>
            <Input type="date" dir="ltr" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>التكرار</Label>
            <Select value={frequency} onValueChange={(v) => setFrequency(v as "monthly" | "biweekly")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">شهري</SelectItem>
                <SelectItem value="biweekly">كل أسبوعين</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={generate} disabled={pending}>
            {pending ? "جارٍ…" : installments.length > 0 ? "إعادة إنشاء الجدول" : "إنشاء جدول الأقساط"}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>إغلاق</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeletePaymentButton({ clientId, paymentId }: { clientId: string; paymentId: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button
      variant="ghost" size="icon" aria-label="حذف الدفعة" disabled={pending}
      onClick={() => start(async () => {
        const res = await deletePaymentAction(paymentId, clientId);
        if (res.ok) { toast.success("تم حذف الدفعة"); router.refresh(); } else toast.error(res.error);
      })}
    >
      <Trash2 className="h-4 w-4 text-destructive" />
    </Button>
  );
}
