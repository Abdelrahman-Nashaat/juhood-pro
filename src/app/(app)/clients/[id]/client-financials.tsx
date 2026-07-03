"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Wallet, Receipt, CalendarClock, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { SummaryCard } from "@/components/finance/summary-card";
import { PaymentDialog } from "@/components/finance/payment-dialog";
import { InstallmentsDialog } from "@/components/finance/installments-dialog";
import { InvoiceFormDialog } from "@/components/finance/invoice-form-dialog";
import { formatSAR, formatDate } from "@/lib/utils";
import {
  INVOICE_STATUS_AR, INVOICE_STATUS_TONE, PAYMENT_METHOD_AR,
  type Invoice, type Payment, type Installment,
} from "@/lib/types";
import { deleteInvoiceAction, deletePaymentAction } from "@/lib/actions/finance";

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
          <InvoiceFormDialog clientId={clientId} requests={requests} />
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
                    <TableCell className="font-mono text-xs">
                      <Link href={`/finance/invoices/${inv.id}`} className="text-navy hover:underline">{inv.invoice_number}</Link>
                    </TableCell>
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

// ===== Per-invoice actions (client tab) =====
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
