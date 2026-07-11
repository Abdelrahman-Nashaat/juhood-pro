import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { DOC_TYPE_AR } from "@/components/attachments-card";
import { formatDate } from "@/lib/utils";

const DOC_AR: Record<string, string> = { ...DOC_TYPE_AR, report_attachment: "مرفق تقرير" };

export const metadata: Metadata = { title: "الأرشيف | جهود برو" };

const PAGE_SIZE = 50;

const ENTITY_AR: Record<string, string> = {
  client: "عميل",
  service_request: "طلب اختبار",
  test: "اختبار",
  project: "مشروع",
  sample: "عينة",
  report: "تقرير",
};

function entityHref(entityType: string, entityId: string): string | null {
  switch (entityType) {
    case "client": return `/clients/${entityId}`;
    case "service_request": return `/requests/${entityId}`;
    case "test": return `/tests/${entityId}`;
    case "report": return `/reports/${entityId}`;
    default: return null;
  }
}

export default async function ArchivePage({
  searchParams,
}: {
  searchParams: Promise<{ entity?: string; doc?: string; q?: string; page?: string }>;
}) {
  const ctx = await getEmployeeContext();
  if (!ctx) redirect("/login");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  // archive_items = attachments ∪ report_attachments (security_invoker view; migration 0019) —
  // the page's «كل المستندات في مكان واحد» promise, with SQL-level pagination.
  let query = supabase
    .from("archive_items")
    .select("id, entity_type, entity_id, doc_type, name, size_bytes, created_at, uploaded_by", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (sp.entity) query = query.eq("entity_type", sp.entity);
  if (sp.doc) query = query.eq("doc_type", sp.doc);
  if (sp.q) {
    const q = sp.q.replace(/[,()%]/g, " ").trim();
    if (q) query = query.ilike("name", `%${q}%`);
  }
  const { data: rows, count } = await query;

  const uploaderIds = [...new Set((rows ?? []).map((r) => r.uploaded_by).filter(Boolean))] as string[];
  const { data: uploaders } = uploaderIds.length
    ? await supabase.from("employees").select("id, full_name").in("id", uploaderIds)
    : { data: [] as { id: string; full_name: string }[] };
  const nameOf = (id: string | null) => uploaders?.find((u) => u.id === id)?.full_name ?? "—";

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (sp.entity) u.set("entity", sp.entity);
    if (sp.doc) u.set("doc", sp.doc);
    if (sp.q) u.set("q", sp.q);
    if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return s ? `/archive?${s}` : "/archive";
  };

  return (
    <div>
      <PageHeader
        title="الأرشيف"
        description="جميع العقود والكشوف الحقلية والصور والمستندات المرفوعة في النظام، في مكان واحد"
      />

      <Card className="mb-4">
        <CardContent className="p-4">
          <form method="get" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="entity" className="text-xs text-muted-foreground">مرتبط بـ</label>
              <select id="entity" name="entity" defaultValue={sp.entity ?? ""}
                className="rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-gold">
                <option value="">الكل</option>
                {Object.entries(ENTITY_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="doc" className="text-xs text-muted-foreground">نوع المستند</label>
              <select id="doc" name="doc" defaultValue={sp.doc ?? ""}
                className="rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-gold">
                <option value="">الكل</option>
                {Object.entries(DOC_TYPE_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="q" className="text-xs text-muted-foreground">بحث بالاسم</label>
              <input id="q" name="q" defaultValue={sp.q ?? ""} placeholder="اسم الملف…"
                className="rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-gold" />
            </div>
            <div className="flex items-end gap-2">
              <button type="submit" className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy-700">تصفية</button>
              <Link href="/archive" className="rounded-lg border border-navy/15 px-4 py-2 text-sm text-navy hover:bg-muted">مسح</Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الملف</TableHead>
                <TableHead>النوع</TableHead>
                <TableHead>مرتبط بـ</TableHead>
                <TableHead>رفعه</TableHead>
                <TableHead>التاريخ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(!rows || rows.length === 0) && <TableEmpty colSpan={5}>لا مستندات مطابقة.</TableEmpty>}
              {rows?.map((r) => {
                const entityType = r.entity_type ?? "";
                const href = r.entity_id ? entityHref(entityType, r.entity_id) : null;
                return (
                  <TableRow key={r.id ?? `${entityType}-${r.created_at}`}>
                    <TableCell className="max-w-[260px] truncate text-sm font-medium text-navy" title={r.name ?? ""}>{r.name}</TableCell>
                    <TableCell><Badge tone={r.doc_type === "contract" ? "gold" : "neutral"}>{DOC_AR[r.doc_type ?? ""] ?? r.doc_type}</Badge></TableCell>
                    <TableCell className="text-sm">
                      {href
                        ? <Link href={href} className="text-navy hover:text-gold-600 hover:underline">{ENTITY_AR[entityType] ?? entityType}</Link>
                        : (ENTITY_AR[entityType] ?? entityType)}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{nameOf(r.uploaded_by)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{r.created_at ? formatDate(r.created_at) : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <p>إجمالي المستندات: {count ?? 0}</p>
        <div className="flex items-center gap-2">
          {page > 1 && <Link href={qs(page - 1)} className="rounded-lg border border-navy/15 px-3 py-1.5 text-navy hover:bg-muted">السابق</Link>}
          <span>صفحة {page} من {totalPages}</span>
          {page < totalPages && <Link href={qs(page + 1)} className="rounded-lg border border-navy/15 px-3 py-1.5 text-navy hover:bg-muted">التالي</Link>}
        </div>
      </div>
    </div>
  );
}
