import Link from "next/link";
import { Search, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { orIlike } from "@/lib/supabase/filters";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/utils";
import { ListPagination } from "@/components/list-pagination";
import { BoreholeForm, type BoreholeRow, type ProjectOption } from "./borehole-form";
import { BoreholeRowActions } from "./borehole-row-actions";

export const metadata = { title: "الجسّات | جهود برو" };

const PAGE_SIZE = 25;

export default async function BoreholesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; project?: string; page?: string }>;
}) {
  const { q, project, page: pageParam } = await searchParams;
  const term = q?.replace(/[,()%*]/g, "").trim();
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const ctx = await getEmployeeContext();
  const canManage = ctx?.can("projects.manage") ?? false;

  const supabase = await createClient();
  let query = supabase
    .from("boreholes")
    .select("*, projects(id, name_ar, code)", { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (term) query = query.or(orIlike(["code", "location", "drilling_method"], term));
  if (project) query = query.eq("project_id", project);

  const [{ data: boreholes, count, error }, { data: projectRows }] = await Promise.all([
    query,
    supabase.from("projects").select("id, name_ar, code").is("deleted_at", null).order("created_at", { ascending: false }),
  ]);
  const projects = (projectRows ?? []) as ProjectOption[];

  const makeHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (project) params.set("project", project);
    if (p > 1) params.set("page", String(p));
    return `/boreholes${params.size ? `?${params}` : ""}`;
  };

  return (
    <div>
      <PageHeader
        title="الجسّات"
        description="كل جسّة تحمل مقطعها الطبقي وقراءات الاختراق القياسي وعيّناتها — ومنها يُطبع سجلّ الجسّة"
      >
        {canManage && (
          <BoreholeForm
            projects={projects}
            trigger={<Button variant="gold"><Plus className="h-4 w-4" /> جسّة جديدة</Button>}
          />
        )}
      </PageHeader>

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <form className="relative w-full sm:max-w-xs" action="/boreholes">
            {project && <input type="hidden" name="project" value={project} />}
            <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q ?? ""} placeholder="بحث بالكود أو الموقع…" className="pe-9" />
          </form>
          <p className="text-sm text-muted-foreground">
            {count ?? boreholes?.length ?? 0} جسّة{term ? ` — نتائج البحث عن «${term}»` : ""}
          </p>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الكود</TableHead>
              <TableHead>المشروع</TableHead>
              <TableHead>الموقع</TableHead>
              <TableHead>العمق (م)</TableHead>
              <TableHead>منسوب المياه (م)</TableHead>
              <TableHead>تاريخ الحفر</TableHead>
              <TableHead className="w-12"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {error && <TableEmpty colSpan={7}>تعذّر تحميل الجسّات — أعد تحميل الصفحة.</TableEmpty>}
            {!error && (!boreholes || boreholes.length === 0) && (
              <TableEmpty colSpan={7}>
                {term || project ? "لا توجد نتائج مطابقة." : "لا توجد جسّات بعد. أضف أول جسّة لمشروع قائم."}
              </TableEmpty>
            )}
            {boreholes?.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-mono text-xs">
                  {/*
                    ‏`whitespace-nowrap`: في عمود ضيّق على الهاتف كان «BH-01» يلتفّ فيصير عرض
                    ‏الرابط ٢٠px — دون ٢٤ في WCAG 2.5.8، ورمزُ الجسّة لا يُقرأ ملتفًّا أصلًا.
                  */}
                  <Link href={`/boreholes/${b.id}`} className="inline-block whitespace-nowrap py-1 text-navy hover:text-gold-600">{b.code}</Link>
                </TableCell>
                <TableCell className="text-sm">
                  {b.projects ? (
                    <Link href={`/projects/${b.projects.id}`} className="text-navy hover:text-gold-600">{b.projects.name_ar}</Link>
                  ) : "—"}
                </TableCell>
                <TableCell className="text-sm">{b.location ?? "—"}</TableCell>
                <TableCell className="text-sm" dir="ltr">{b.total_depth ?? "—"}</TableCell>
                <TableCell className="text-sm" dir="ltr">{b.water_table_depth ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDate(b.drilled_date)}</TableCell>
                <TableCell>
                  <BoreholeRowActions borehole={b as unknown as BoreholeRow} projects={projects} canManage={canManage} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <ListPagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={makeHref} />
      </Card>
    </div>
  );
}
