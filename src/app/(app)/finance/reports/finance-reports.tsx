"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, FileSpreadsheet, Landmark, CalendarClock, Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SummaryCard } from "@/components/finance/summary-card";
import { formatSAR, formatDate } from "@/lib/utils";
import type { BadgeTone } from "@/lib/types";
import { AGING_BUCKETS, type AgingBucket, type AgingReport, type PeriodPreset, type VatReturnSummary } from "@/lib/finance/reports";

const PRESET_AR: Record<PeriodPreset, string> = {
  this_month: "هذا الشهر",
  this_quarter: "هذا الربع",
  last_quarter: "الربع السابق",
  this_year: "هذه السنة",
};

const BUCKET_AR: Record<AgingBucket, string> = {
  current: "غير مستحقة",
  d1_30: "متأخرة 1–30 يومًا",
  d31_60: "متأخرة 31–60 يومًا",
  d61_90: "متأخرة 61–90 يومًا",
  d90_plus: "متأخرة أكثر من 90 يومًا",
};

const BUCKET_TONE: Record<AgingBucket, BadgeTone> = {
  current: "neutral",
  d1_30: "warning",
  d31_60: "warning",
  d61_90: "danger",
  d90_plus: "danger",
};

export function FinanceReports({
  vat, aging, preset, asOf,
}: {
  vat: VatReturnSummary;
  aging: AgingReport;
  preset: PeriodPreset;
  asOf: string;
}) {
  const router = useRouter();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/finance" aria-label="رجوع إلى المالية" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"><ArrowRight className="h-5 w-5" /></Link>
          <div>
            <h1 className="font-display text-2xl font-bold text-navy">التقارير المالية</h1>
            <p className="text-sm text-muted-foreground">ملخص ضريبة القيمة المضافة وأعمار الذمم المدينة — أدوات استرشادية للمحاسب.</p>
          </div>
        </div>
      </div>

      {/* ===== VAT-return summary ===== */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><Landmark className="h-5 w-5 text-gold-600" /> ملخص إقرار ضريبة القيمة المضافة</CardTitle>
          <Select value={preset} onValueChange={(v) => router.push(`/finance/reports?period=${v}`)}>
            <SelectTrigger aria-label="فترة إقرار ضريبة القيمة المضافة" className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(PRESET_AR) as PeriodPreset[]).map((p) => (
                <SelectItem key={p} value={p}>{PRESET_AR[p]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            الفترة: <span className="font-medium text-navy">{formatDate(vat.from)}</span> إلى <span className="font-medium text-navy">{formatDate(vat.to)}</span>
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <SummaryCard icon={<FileSpreadsheet className="h-5 w-5" />} label="المبيعات الخاضعة (الأساس الضريبي)" value={formatSAR(vat.netBase)} tone="navy" />
            <SummaryCard icon={<Landmark className="h-5 w-5" />} label="صافي ضريبة المخرجات" value={formatSAR(vat.netVat)} tone="gold" />
            <SummaryCard icon={<Wallet className="h-5 w-5" />} label="عدد المستندات المعتمدة" value={`${vat.invoiceCount + vat.creditNoteCount}`} tone="green" />
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>البند</TableHead>
                <TableHead>الأساس الخاضع</TableHead>
                <TableHead>ضريبة المخرجات (15%)</TableHead>
                <TableHead>العدد</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell className="text-sm">مبيعات خاضعة (فواتير + إشعارات مدينة)</TableCell>
                <TableCell className="text-sm">{formatSAR(vat.salesBase)}</TableCell>
                <TableCell className="text-sm">{formatSAR(vat.salesVat)}</TableCell>
                <TableCell className="text-sm">{vat.invoiceCount}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="text-sm">إشعارات دائنة (تخفيض)</TableCell>
                <TableCell className="text-sm text-destructive">−{formatSAR(vat.creditBase)}</TableCell>
                <TableCell className="text-sm text-destructive">−{formatSAR(vat.creditVat)}</TableCell>
                <TableCell className="text-sm">{vat.creditNoteCount}</TableCell>
              </TableRow>
              <TableRow className="border-t-2 border-navy/20 font-bold text-navy">
                <TableCell>الصافي المستحق للفترة</TableCell>
                <TableCell>{formatSAR(vat.netBase)}</TableCell>
                <TableCell>{formatSAR(vat.netVat)}</TableCell>
                <TableCell>—</TableCell>
              </TableRow>
            </TableBody>
          </Table>

          {/*
            ‏**الصفرُ الصامت لا يُفرَّق عن الصفر الصحيح.** الإقرار يحتسب الوثائق المقبولة
            ‏لدى الهيئة وحدها، والزكاة **خارج نطاق التشغيل بأمر المالك** ⇒ كلُّ فاتورةٍ
            ‏تبقى «غير مُرسلة» فيطبع الجدولُ أصفارًا فوق فواتيرَ صادرةٍ فعلًا. فما استُبعد
            ‏يُقال بعدده وبضريبته، ليعرف المحاسبُ أنّ الصفر ليس «لا مبيعات».
          */}
          {vat.excludedCount > 0 && (
            <p className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                استُبعدت <b>{vat.excludedCount}</b> وثيقة صادرة في هذه الفترة بضريبة
                {" "}<b>{formatSAR(vat.excludedVat)}</b> لأنها غير معتمَدة لدى هيئة الزكاة —
                والربط مع الهيئة خارج نطاق التشغيل حاليًا. فالأرقام أعلاه لا تمثّل مبيعات الفترة.
              </span>
            </p>
          )}
          <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            ملخص استرشادي لإعداد الإقرار عبر بوابة «فاتورة». يشمل الفواتير والإشعارات المعتمدة لدى الهيئة فقط (مُصفّاة/مُبلَّغة)
            حسب تاريخ الإصدار داخل الفترة، بافتراض النسبة الأساسية 15% لكل البنود. الإقرار الرسمي يُقدَّم عبر بوابة الهيئة.
          </p>
        </CardContent>
      </Card>

      {/* ===== Receivables aging ===== */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><CalendarClock className="h-5 w-5 text-gold-600" /> أعمار الذمم المدينة</CardTitle>
          <p className="text-sm text-muted-foreground">الأرصدة المستحقة غير المسددة كما في {formatDate(asOf)}.</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {AGING_BUCKETS.map((b) => (
              <div key={b} className="rounded-xl border border-border bg-card p-3 shadow-sm">
                <p className="text-xs text-muted-foreground">{BUCKET_AR[b]}</p>
                <p className={`font-display text-base font-bold ${b === "d61_90" || b === "d90_plus" ? "text-destructive" : b === "current" ? "text-navy" : "text-gold-600"}`}>
                  {formatSAR(aging.totals[b].amount)}
                </p>
                <p className="text-[11px] text-muted-foreground">{aging.totals[b].count} فاتورة</p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg bg-navy/5 px-4 py-2 text-sm">
            <span className="font-medium text-navy">إجمالي الذمم المدينة المفتوحة</span>
            <span className="font-display text-lg font-bold text-navy">{formatSAR(aging.totalOutstanding)}</span>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>رقم الفاتورة</TableHead>
                <TableHead>العميل</TableHead>
                <TableHead>تاريخ الاستحقاق</TableHead>
                <TableHead>أيام التأخر</TableHead>
                <TableHead>المتبقي</TableHead>
                <TableHead>الفئة</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {aging.lines.length === 0 && <TableEmpty colSpan={6}>لا توجد ذمم مدينة مفتوحة.</TableEmpty>}
              {aging.lines.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-mono text-xs">
                    <Link href={`/finance/invoices/${l.id}`} className="text-navy hover:underline">{l.invoice_number ?? "—"}</Link>
                  </TableCell>
                  <TableCell className="text-sm">{l.client_name}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(l.due_date)}</TableCell>
                  <TableCell className="text-sm">{l.daysOverdue > 0 ? `${l.daysOverdue} يومًا` : "—"}</TableCell>
                  <TableCell className="text-sm font-semibold">{formatSAR(l.outstanding)}</TableCell>
                  <TableCell><Badge tone={BUCKET_TONE[l.bucket]}>{BUCKET_AR[l.bucket]}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
