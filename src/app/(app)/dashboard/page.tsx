import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Users, CalendarRange, Wallet, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { ROLE_LABELS_AR, REQUEST_STATUS_AR, REQUEST_STATUS_TONE } from "@/lib/types";
import { formatSAR, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "لوحة التحكم | جهود برو" };

export default async function DashboardPage() {
  const ctx = await getEmployeeContext();
  const employee = ctx?.employee;
  const canFinance = ctx?.can("finance.view") ?? false;

  const supabase = await createClient();
  const monthStart = (() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
  })();

  const [activeReq, clientsCount, monthReq, recent] = await Promise.all([
    supabase.from("service_requests").select("*", { count: "exact", head: true }).in("status", ["new", "in_progress", "under_review"]),
    supabase.from("clients").select("*", { count: "exact", head: true }),
    supabase.from("service_requests").select("*", { count: "exact", head: true }).gte("received_date", monthStart),
    supabase.from("service_requests").select("*, clients(name_ar)").order("created_at", { ascending: false }).limit(8),
  ]);

  let financeValue = "—";
  let financeLabel = "الطلبات المكتملة";
  if (canFinance) {
    const { data: inv } = await supabase.from("invoices").select("total, paid_amount");
    const outstanding = (inv ?? []).reduce((s, i) => s + (Number(i.total) - Number(i.paid_amount)), 0);
    financeValue = formatSAR(outstanding);
    financeLabel = "المبالغ المستحقة";
  } else {
    const { count } = await supabase
      .from("service_requests")
      .select("*", { count: "exact", head: true })
      .in("status", ["completed", "delivered"]);
    financeValue = String(count ?? 0);
  }

  const kpis = [
    { label: "طلبات نشطة", value: String(activeReq.count ?? 0), icon: ClipboardList, tone: "text-blue-600" },
    { label: "العملاء", value: String(clientsCount.count ?? 0), icon: Users, tone: "text-green-700" },
    { label: "طلبات هذا الشهر", value: String(monthReq.count ?? 0), icon: CalendarRange, tone: "text-gold-600" },
    { label: financeLabel, value: financeValue, icon: canFinance ? Wallet : CheckCircle2, tone: "text-navy" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy">أهلاً، {employee?.full_name} 👋</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {employee && ROLE_LABELS_AR[employee.role]} · لوحة تحكم نظام مختبر جهود برو
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-sm">
              <div>
                <p className="text-sm text-muted-foreground">{kpi.label}</p>
                <p className={`mt-2 font-display text-3xl font-bold ${kpi.tone}`}>{kpi.value}</p>
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-lg bg-muted ${kpi.tone}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      <Card>
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="font-display text-base font-bold text-navy">أحدث الطلبات</h2>
          <Link href="/requests" className="text-sm text-gold-600 hover:underline">عرض الكل</Link>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الرقم التسلسلي</TableHead>
              <TableHead>العميل</TableHead>
              <TableHead>العنوان</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead>التاريخ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(!recent.data || recent.data.length === 0) && <TableEmpty colSpan={5}>لا توجد طلبات بعد.</TableEmpty>}
            {recent.data?.map((r) => {
              const client = (r as typeof r & { clients: { name_ar: string } | null }).clients;
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">
                    <Link href={`/requests/${r.id}`} className="text-navy hover:text-gold-600">{r.serial}</Link>
                  </TableCell>
                  <TableCell className="text-sm font-medium">{client?.name_ar ?? "—"}</TableCell>
                  <TableCell className="text-sm">{r.title ?? "—"}</TableCell>
                  <TableCell><Badge tone={REQUEST_STATUS_TONE[r.status]}>{REQUEST_STATUS_AR[r.status]}</Badge></TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(r.created_at)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
