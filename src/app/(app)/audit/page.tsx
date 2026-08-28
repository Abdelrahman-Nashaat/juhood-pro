import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { orIlike } from "@/lib/supabase/filters";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { AUDIT_ACTION_AR, AUDIT_ENTITY_AR, auditEntityHref } from "@/lib/audit-labels";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "سجل التدقيق | جهود برو" };

const PAGE_SIZE = 50;

import type { BadgeTone } from "@/lib/types";

const ACTION_TONE: Record<string, BadgeTone> = {
  insert: "success", update: "neutral", soft_delete: "danger", delete: "danger",
  restore: "warning", denied: "danger", zatca_issue: "success",
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ entity?: string; action?: string; q?: string; page?: string }>;
}) {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("audit.view")) redirect("/dashboard");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("audit_log")
    .select("id, actor_id, action, entity_type, entity_id, summary, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (sp.entity) query = query.eq("entity_type", sp.entity);
  if (sp.action) query = query.eq("action", sp.action);
  if (sp.q) {
    const q = sp.q.replace(/[,()%]/g, " ").trim();
    if (q) query = query.or(orIlike(["entity_id", "summary"], q));
  }
  const { data: rows, count } = await query;

  const actorIds = [...new Set((rows ?? []).map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length
    ? await supabase.from("employees").select("id, full_name").in("id", actorIds)
    : { data: [] as { id: string; full_name: string }[] };
  const actorName = (id: string | null) => actors?.find((a) => a.id === id)?.full_name ?? "النظام";

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (sp.entity) u.set("entity", sp.entity);
    if (sp.action) u.set("action", sp.action);
    if (sp.q) u.set("q", sp.q);
    if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return s ? `/audit?${s}` : "/audit";
  };

  return (
    <div>
      <PageHeader
        title="سجل التدقيق"
        description="سجل غير قابل للتعديل لكل عمليات الإنشاء والتعديل والحذف والاعتماد في النظام"
        backHref="/dashboard"
        backLabel="لوحة التحكم"
      />

      {/* Filters (plain GET form — server-rendered) */}
      <Card className="mb-4">
        <CardContent className="p-4">
          <form method="get" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="entity" className="text-xs text-muted-foreground">الكيان</label>
              <select
                id="entity" name="entity" defaultValue={sp.entity ?? ""}
                className="rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-gold"
              >
                <option value="">الكل</option>
                {Object.entries(AUDIT_ENTITY_AR).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="action" className="text-xs text-muted-foreground">العملية</label>
              <select
                id="action" name="action" defaultValue={sp.action ?? ""}
                className="rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-gold"
              >
                <option value="">الكل</option>
                {Object.entries(AUDIT_ACTION_AR).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="q" className="text-xs text-muted-foreground">بحث (معرّف / ملخص)</label>
              <input
                id="q" name="q" defaultValue={sp.q ?? ""} placeholder="uuid أو نص…"
                className="rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-gold"
              />
            </div>
            <div className="flex items-end gap-2">
              <button type="submit" className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy-700">تصفية</button>
              <Link href="/audit" className="rounded-lg border border-navy/15 px-4 py-2 text-sm text-navy hover:bg-muted">مسح</Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الوقت</TableHead>
                <TableHead>المنفّذ</TableHead>
                <TableHead>العملية</TableHead>
                <TableHead>الكيان</TableHead>
                <TableHead>المعرّف</TableHead>
                {/*
                  ‏**الوصف** — كان يُقرأ من القاعدة و**يُبحث فيه**، ولا يُعرض. فالسجلّ يقول
                  ‏«مَن» و«أيّ نوع عملية» ولا يقول **ماذا**؛ وأوّلُ سؤال المدقّق: ماذا تغيّر.
                  ‏والكودُ يكتب فيه جملًا مفيدة («رُفض: لا صلاحية اعتماد» · «طباعة/حفظ PDF» ·
                  ‏«حُذف عند الاعتماد ما لا يُطبع») — كانت تُكتب ولا تُقرأ.
                */}
                <TableHead>الوصف</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(!rows || rows.length === 0) && <TableEmpty colSpan={6}>لا توجد سجلات مطابقة.</TableEmpty>}
              {rows?.map((r) => {
                const href = auditEntityHref(r.entity_type, r.entity_id);
                return (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(r.created_at)}</TableCell>
                    <TableCell className="text-sm font-medium text-navy">{actorName(r.actor_id)}</TableCell>
                    <TableCell>
                      <Badge tone={ACTION_TONE[r.action] ?? "neutral"}>{AUDIT_ACTION_AR[r.action] ?? r.action}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">{AUDIT_ENTITY_AR[r.entity_type] ?? r.entity_type}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {href ? (
                        <Link href={href} className="-my-1.5 inline-block py-1.5 text-navy hover:text-gold-600 hover:underline">{r.entity_id?.slice(0, 8)}…</Link>
                      ) : (
                        <span className="text-muted-foreground">{r.entity_id ? `${r.entity_id.slice(0, 8)}…` : "—"}</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[28rem] text-xs text-muted-foreground">
                      {r.summary ? <span title={r.summary}>{r.summary}</span> : <span className="sr-only">لا وصف</span>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Pagination */}
      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <p>إجمالي السجلات: {count ?? 0}</p>
        <div className="flex items-center gap-2">
          {page > 1 && <Link href={qs(page - 1)} className="rounded-lg border border-navy/15 px-3 py-1.5 text-navy hover:bg-muted">السابق</Link>}
          <span>صفحة {page} من {totalPages}</span>
          {page < totalPages && <Link href={qs(page + 1)} className="rounded-lg border border-navy/15 px-3 py-1.5 text-navy hover:bg-muted">التالي</Link>}
        </div>
      </div>
    </div>
  );
}
