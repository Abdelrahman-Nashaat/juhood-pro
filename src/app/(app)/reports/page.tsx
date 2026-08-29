import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  REPORT_STATUS_AR, REPORT_STATUS_TONE, REPORT_TYPE_AR,
  type ReportStatus, type ReportType,
} from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { ListPagination } from "@/components/list-pagination";

export const metadata: Metadata = { title: "التقارير ودراسات التربة | جهود برو" };
export const dynamic = "force-dynamic";

const STATUS_FILTERS = [
  { key: "all", label: "الكل" },
  { key: "draft", label: "مسودة" },
  { key: "in_review", label: "قيد المراجعة" },
  { key: "approved", label: "معتمد" },
];
const PAGE_SIZE = 25;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const { status, page: pageParam } = await searchParams;
  const active = status && ["draft", "in_review", "approved", "rejected"].includes(status) ? status : "all";
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  const ctx = await getEmployeeContext();

  let query = supabase
    .from("reports")
    .select("id, serial, title, report_type, status, created_at, clients(name_ar), projects(name_ar)", { count: "exact" })
    .eq("is_template", false)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (active !== "all") query = query.eq("status", active);
  const { data: reports, count } = await query;
  const makeHref = (p: number) => {
    const params = new URLSearchParams();
    if (active !== "all") params.set("status", active);
    if (p > 1) params.set("page", String(p));
    return `/reports${params.size ? `?${params}` : ""}`;
  };

  const canCreate = ctx?.can("reports.edit") ?? false;

  return (
    <div>
      <PageHeader
        title="التقارير ودراسات التربة"
        description="محرّك التقارير (A4): تقارير الاختبارات المفردة ودراسات التربة المُجمَّعة، مع أرشيف ومرفقات وتصدير Word/Excel وطباعة A4 (حفظ PDF من نافذة الطباعة)."
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((f) => (
            <Link
              key={f.key}
              href={f.key === "all" ? "/reports" : `/reports?status=${f.key}`}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                active === f.key ? "bg-navy text-white" : "border border-border bg-white text-navy hover:bg-muted"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>
        {canCreate && (
          <Link href="/reports/new" className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy/90">
            <Plus className="h-4 w-4" /> تقرير جديد
          </Link>
        )}
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الرقم التسلسلي</TableHead>
              <TableHead>العنوان</TableHead>
              <TableHead>النوع</TableHead>
              <TableHead>العميل / المشروع</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead>التاريخ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(!reports || reports.length === 0) && (
              <TableEmpty colSpan={6}>لا توجد تقارير بعد. أنشئ تقريرًا أو دراسة تربة من زر «تقرير جديد».</TableEmpty>
            )}
            {reports?.map((r) => {
              const client = (r as typeof r & { clients: { name_ar: string } | null }).clients;
              const project = (r as typeof r & { projects: { name_ar: string } | null }).projects;
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">
                    <Link href={`/reports/${r.id}`} className="inline-flex items-center gap-1.5 text-navy hover:text-gold-600">
                      <FileText className="h-3.5 w-3.5 text-gold-600" />
                      {r.serial ?? "— مسودة —"}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm font-medium text-navy">{r.title}</TableCell>
                  <TableCell className="text-sm">{REPORT_TYPE_AR[r.report_type as ReportType] ?? r.report_type}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{project?.name_ar ?? client?.name_ar ?? "—"}</TableCell>
                  <TableCell><Badge tone={REPORT_STATUS_TONE[r.status as ReportStatus]}>{REPORT_STATUS_AR[r.status as ReportStatus]}</Badge></TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(r.created_at)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <ListPagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={makeHref} />
      </Card>
    </div>
  );
}
