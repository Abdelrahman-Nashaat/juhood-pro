"use client";

import * as React from "react";
import Link from "next/link";
import { Receipt, Wallet, CalendarClock, AlertTriangle, Search, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SummaryCard } from "@/components/finance/summary-card";
import { InvoiceFormDialog } from "@/components/finance/invoice-form-dialog";
import { formatSAR, formatDate } from "@/lib/utils";
import { INVOICE_STATUS_AR, INVOICE_STATUS_TONE, type InvoiceStatus } from "@/lib/types";
import { ZATCA_STATUS_AR, ZATCA_STATUS_TONE } from "@/lib/finance/zatca-status";

export type FinanceRow = {
  id: string;
  invoice_number: string | null;
  client_name: string;
  invoice_type: string;
  note_type: string | null;
  issue_date: string | null;
  due_date: string | null;
  total: number;
  paid_amount: number;
  status: InvoiceStatus;
  zatca_status: string | null;
};

const DOC_LABEL: Record<string, string> = { credit: "إشعار دائن", debit: "إشعار مدين" };

export function FinanceList({
  rows, clients, canManage, kpis,
}: {
  rows: FinanceRow[];
  clients: { id: string; name: string }[];
  canManage: boolean;
  kpis: { outstanding: number; overdue: number; thisMonth: number; needsAttention: number };
}) {
  const [q, setQ] = React.useState("");
  const [status, setStatus] = React.useState<string>("all");
  const [zatca, setZatca] = React.useState<string>("all");

  const filtered = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (zatca !== "all" && (r.zatca_status ?? "not_submitted") !== zatca) return false;
      if (term && !(`${r.invoice_number ?? ""} ${r.client_name}`.toLowerCase().includes(term))) return false;
      return true;
    });
  }, [rows, q, status, zatca]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-navy">الفوترة والمحاسبة</h1>
          <p className="text-sm text-muted-foreground">الفواتير الضريبية والمبسطة، الاعتماد لدى هيئة الزكاة والضريبة، والمدفوعات.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/finance/reports"><BarChart3 className="h-4 w-4" /> التقارير المالية</Link>
          </Button>
          {canManage && <InvoiceFormDialog clients={clients} />}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard icon={<Wallet className="h-5 w-5" />} label="إجمالي المستحق" value={formatSAR(kpis.outstanding)} tone={kpis.outstanding > 0 ? "gold" : "green"} />
        <SummaryCard icon={<CalendarClock className="h-5 w-5" />} label="متأخرة السداد" value={formatSAR(kpis.overdue)} tone={kpis.overdue > 0 ? "red" : "green"} />
        <SummaryCard icon={<Receipt className="h-5 w-5" />} label="فواتير الشهر" value={formatSAR(kpis.thisMonth)} tone="navy" />
        <SummaryCard icon={<AlertTriangle className="h-5 w-5" />} label="بحاجة إجراء (مسودة/معلّقة/مرفوضة)" value={String(kpis.needsAttention)} tone={kpis.needsAttention > 0 ? "gold" : "green"} />
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-52">
              <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="بحث برقم الفاتورة أو اسم العميل" value={q} onChange={(e) => setQ(e.target.value)} className="pe-9" />
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label="تصفية حسب حالة الفاتورة" className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الحالات</SelectItem>
                {(Object.keys(INVOICE_STATUS_AR) as InvoiceStatus[]).map((s) => (
                  <SelectItem key={s} value={s}>{INVOICE_STATUS_AR[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={zatca} onValueChange={setZatca}>
              <SelectTrigger aria-label="تصفية حسب حالة فوترة الزكاة" className="w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل حالات الزكاة</SelectItem>
                {Object.keys(ZATCA_STATUS_AR).map((s) => (
                  <SelectItem key={s} value={s}>{ZATCA_STATUS_AR[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>رقم الفاتورة</TableHead>
                <TableHead>العميل</TableHead>
                <TableHead>التاريخ</TableHead>
                <TableHead>الإجمالي</TableHead>
                <TableHead>المدفوع</TableHead>
                <TableHead>الحالة</TableHead>
                <TableHead>الزكاة</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && <TableEmpty colSpan={7}>لا توجد فواتير مطابقة.</TableEmpty>}
              {filtered.map((r) => (
                <TableRow key={r.id} className="cursor-pointer hover:bg-muted/40">
                  <TableCell className="font-mono text-xs">
                    <Link href={`/finance/invoices/${r.id}`} className="block text-navy hover:underline">
                      {r.invoice_number ?? "—"}
                      {r.note_type && <span className="ms-1 text-[10px] text-gold-600">({DOC_LABEL[r.note_type] ?? r.note_type})</span>}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm">{r.client_name}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(r.issue_date)}</TableCell>
                  <TableCell className="font-semibold">{formatSAR(r.total)}</TableCell>
                  <TableCell className="text-sm">{formatSAR(r.paid_amount)}</TableCell>
                  <TableCell><Badge tone={INVOICE_STATUS_TONE[r.status]}>{INVOICE_STATUS_AR[r.status]}</Badge></TableCell>
                  <TableCell><Badge tone={ZATCA_STATUS_TONE[r.zatca_status ?? "not_submitted"]}>{ZATCA_STATUS_AR[r.zatca_status ?? "not_submitted"]}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
