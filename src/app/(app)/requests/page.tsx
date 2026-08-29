import Link from "next/link";
import { Plus, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/observability/log";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  REQUEST_STATUS_AR, REQUEST_STATUS_TONE, REQUEST_PRIORITY_AR, PRIORITY_TONE, type RequestStatus,
} from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { ListPagination } from "@/components/list-pagination";
import { RequestForm } from "./request-form";
import { RequestRowActions } from "./request-row-actions";

export const metadata = { title: "طلبات الاختبار | جهود برو" };

const STATUS_FILTERS: (RequestStatus | "all")[] = ["all", "new", "in_progress", "under_review", "completed", "delivered", "cancelled"];
const PAGE_SIZE = 25;

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const { status, page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const ctx = await getEmployeeContext();
  const canCreate = ctx?.can("requests.create") ?? false;
  const canEdit = ctx?.can("requests.edit") ?? false;
  const canDelete = ctx?.can("requests.delete") ?? false;

  const supabase = await createClient();

  let query = supabase
    .from("service_requests")
    .select("*, clients(name_ar, code)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (status && status !== "all") query = query.eq("status", status as RequestStatus);
  const { data: requests, count, error } = await query;
  const makeHref = (p: number) => {
    const params = new URLSearchParams();
    if (status && status !== "all") params.set("status", status);
    if (p > 1) params.set("page", String(p));
    return `/requests${params.size ? `?${params}` : ""}`;
  };

  const [{ data: clientRows }, { data: projectRows }, { data: employeeRows }] = await Promise.all([
    supabase.from("clients").select("id, name_ar, code").order("name_ar"),
    supabase.from("projects").select("id, name_ar, code, client_id").is("deleted_at", null).order("name_ar"),
    supabase.from("employees").select("id, full_name").eq("is_active", true).order("full_name"),
  ]);
  /*
   * ‏**حالةٌ تناقض ما تحتها.** «مكتمل» على طلبٍ فيه اختباراتٌ لم تُعتمد بعد. وقيسَ على
   * ‏الإنتاج: **الطلبان المكتملان كلاهما** كذلك — أي أنّها ليست واقعةً شاذّة بل غيابُ
   * ‏رابطٍ بين الحالة وما تحتها. والحالة تُغيَّر من **هذه القائمة** لا من صفحة الطلب،
   * ‏فالقولُ يكون هنا حيث يقع الفعل.
   *
   * ‏ولا يُمنع الفعل: مختبرٌ قد يُغلق طلبًا بحقٍّ (اختبارٌ أُلغي، عيّنةٌ تلفت). هذا هو
   * ‏حكمُ `certificatePartyGapReason` نفسُه: يُقال حيث يُصلَح، ولا يُرفع إلى مانع.
   *
   * ‏واستعلامٌ **واحد** لكلّ الصفحة لا واحدٌ لكلّ صفّ. وإن أخفق: لا تُرسَم العلامة،
   * ‏ويُسجَّل الخطأ — لأنّ غيابَ التحذير يُقرأ «كلُّ شيءٍ تمام»، وصمتٌ عن إخفاقٍ يصير
   * ‏ادّعاءً. وصفحةُ الطلب نفسُها تحسبها من مصدرها فلا يضيع الخبر.
   */
  const pageIds = (requests ?? []).map((r) => r.id);
  const openTests = new Map<string, number>();
  if (pageIds.length) {
    const { data: testRows, error: testErr } = await supabase
      .from("tests").select("request_id, status").in("request_id", pageIds).is("deleted_at", null);
    if (testErr) logError("requests.open_tests_failed", { error: testErr });
    for (const t of testRows ?? []) {
      if (t.status === "approved" || !t.request_id) continue;
      openTests.set(t.request_id, (openTests.get(t.request_id) ?? 0) + 1);
    }
  }
  /** ‏حالاتٌ تدّعي الانتهاء — وحدَها تُقارن بما تحتها. */
  const CLAIMS_DONE = new Set<RequestStatus>(["completed", "delivered"]);

  const clients = (clientRows ?? []).map((c) => ({ id: c.id, label: `${c.name_ar} (${c.code})` }));
  const employees = (employeeRows ?? []).map((e) => ({ id: e.id, label: e.full_name }));
  const projects = (projectRows ?? []).map((p) => ({ id: p.id, label: `${p.name_ar} (${p.code})`, client_id: p.client_id }));

  return (
    <div>
      <PageHeader title="طلبات الاختبار" description="إدارة طلبات الاختبار وتتبّع حالتها">
        {canCreate && clients.length > 0 && (
          <RequestForm
            clients={clients}
            projects={projects}
            employees={employees}
            trigger={<Button><Plus className="h-4 w-4" /> طلب جديد</Button>}
          />
        )}
      </PageHeader>

      <div className="mb-4 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((s) => {
          const active = (status ?? "all") === s;
          return (
            <Link
              key={s}
              href={s === "all" ? "/requests" : `/requests?status=${s}`}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                active ? "border-navy bg-navy text-white" : "border-border bg-white text-muted-foreground hover:bg-muted"
              )}
            >
              {s === "all" ? "الكل" : REQUEST_STATUS_AR[s]}
            </Link>
          );
        })}
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الرقم التسلسلي</TableHead>
              <TableHead>العميل</TableHead>
              <TableHead>العنوان</TableHead>
              <TableHead>النوع</TableHead>
              <TableHead>الأولوية</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead>التسليم</TableHead>
              <TableHead className="w-12"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {error && <TableEmpty colSpan={8}>تعذّر تحميل الطلبات — أعد تحميل الصفحة.</TableEmpty>}
            {!error && (!requests || requests.length === 0) && (
              <TableEmpty colSpan={8}>لا توجد طلبات{status && status !== "all" ? " بهذه الحالة" : ""}.</TableEmpty>
            )}
            {requests?.map((r) => {
              const client = (r as typeof r & { clients: { name_ar: string; code: string } | null }).clients;
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">
                    <Link href={`/requests/${r.id}`} className="text-navy hover:text-gold-600">{r.serial}</Link>
                  </TableCell>
                  <TableCell className="text-sm font-medium">{client?.name_ar ?? "—"}</TableCell>
                  <TableCell className="text-sm">{r.title ?? "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{r.request_type ?? "—"}</TableCell>
                  <TableCell><Badge tone={PRIORITY_TONE[r.priority]}>{REQUEST_PRIORITY_AR[r.priority]}</Badge></TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5">
                      <Badge tone={REQUEST_STATUS_TONE[r.status]}>{REQUEST_STATUS_AR[r.status]}</Badge>
                      {CLAIMS_DONE.has(r.status) && (openTests.get(r.id) ?? 0) > 0 && (
                        /*
                         * ‏`hidden sm:inline` لا `sr-only`. و`sr-only` هنا **صنعت انزياحًا في
                         * ‏الصفحة كلِّها**: هي `position:absolute` + `white-space:nowrap`، وأقربُ
                         * ‏سلفٍ ذي موضع غيرُ موجود في هذا الصفّ، فانفلتت إلى الكتلة الحاوية
                         * ‏الأولى ومدّت `documentElement` إلى ٥٠٣px على شاشة ٣٩٠ — بينما
                         * `body.scrollWidth` و`main.scrollWidth` ‏يقولان ٣٩٠ معًا. أمسكها
                         * ‏مِسبارُ الكنسة في أوّل تشغيلٍ بعد إضافتها، وسمّى الصفحة بعينها.
                         *
                         * ‏والاسمُ المتاح لا يضيع على الهاتف: `aria-label` على الغلاف.
                         */
                        <span
                          className="inline-flex items-center gap-1 text-xs font-medium text-amber-700"
                          aria-label={`${openTests.get(r.id)} اختبارًا لم يُعتمد بعد`}
                          title={`${openTests.get(r.id)} اختبارًا لم يُعتمد بعد`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                          <span className="hidden sm:inline" aria-hidden>{openTests.get(r.id)} بلا اعتماد</span>
                        </span>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(r.due_date)}</TableCell>
                  <TableCell>
                    <RequestRowActions request={r} clients={clients} projects={projects} employees={employees} canEdit={canEdit} canDelete={canDelete} />
                  </TableCell>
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
