import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PROJECT_STATUS_AR, type ProjectStatus } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { ListPagination } from "@/components/list-pagination";
import { ProjectForm } from "./project-form";
import { ProjectRowActions } from "./project-row-actions";

export const metadata = { title: "المشاريع | جهود برو" };

const PAGE_SIZE = 25;

const STATUS_TONE: Record<ProjectStatus, "success" | "neutral" | "warning" | "danger"> = {
  active: "success",
  completed: "neutral",
  on_hold: "warning",
  cancelled: "danger",
};

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const { q, status, page: pageParam } = await searchParams;
  const term = q?.replace(/[,()%*]/g, "").trim();
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const ctx = await getEmployeeContext();
  const canManage = ctx?.can("projects.manage") ?? false;

  const supabase = await createClient();

  let query = supabase
    .from("projects")
    .select("*, clients(id, name_ar, code)", { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (term) {
    query = query.or(`name_ar.ilike.%${term}%,name_en.ilike.%${term}%,code.ilike.%${term}%,city.ilike.%${term}%,contractor.ilike.%${term}%,consultant.ilike.%${term}%`);
  }
  if (status && status in PROJECT_STATUS_AR) {
    query = query.eq("status", status as ProjectStatus);
  }

  const [{ data: projects, count, error }, { data: clients }] = await Promise.all([
    query,
    supabase.from("clients").select("id, name_ar, code").is("deleted_at", null).order("name_ar"),
  ]);

  const clientOptions = clients ?? [];

  const makeHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (p > 1) params.set("page", String(p));
    return `/projects${params.size ? `?${params}` : ""}`;
  };
  const statusHref = (s: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (s) params.set("status", s);
    return `/projects${params.size ? `?${params}` : ""}`;
  };

  return (
    <div>
      <PageHeader title="المشاريع" description="مشاريع العملاء — الطلبات والعينات والجسّات تُنسب إليها">
        {canManage && (
          <ProjectForm
            clients={clientOptions}
            trigger={
              <Button>
                <Plus className="h-4 w-4" /> مشروع جديد
              </Button>
            }
          />
        )}
      </PageHeader>

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <form className="relative w-full sm:max-w-xs" action="/projects">
            {status && <input type="hidden" name="status" value={status} />}
            <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              name="q"
              defaultValue={q ?? ""}
              placeholder="بحث بالاسم أو الكود أو المدينة أو المقاول…"
              className="pe-9"
            />
          </form>
          <p className="text-sm text-muted-foreground">
            {count ?? projects?.length ?? 0} مشروع{term ? ` — نتائج البحث عن «${term}»` : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-border px-4 py-3">
          <Link
            href={statusHref("")}
            className={`rounded-lg px-3 py-1.5 text-sm transition ${!status ? "bg-navy text-white" : "bg-navy/5 text-navy hover:bg-navy/10"}`}
          >
            الكل
          </Link>
          {(Object.keys(PROJECT_STATUS_AR) as ProjectStatus[]).map((s) => (
            <Link
              key={s}
              href={statusHref(s)}
              className={`rounded-lg px-3 py-1.5 text-sm transition ${status === s ? "bg-navy text-white" : "bg-navy/5 text-navy hover:bg-navy/10"}`}
            >
              {PROJECT_STATUS_AR[s]}
            </Link>
          ))}
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الكود</TableHead>
              <TableHead>اسم المشروع</TableHead>
              <TableHead>العميل</TableHead>
              <TableHead>المدينة</TableHead>
              <TableHead>المقاول</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead>تاريخ الإضافة</TableHead>
              <TableHead className="w-12"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {error && <TableEmpty colSpan={8}>تعذّر تحميل المشاريع — أعد تحميل الصفحة.</TableEmpty>}
            {!error && (!projects || projects.length === 0) && (
              <TableEmpty colSpan={8}>
                {term || status
                  ? "لا توجد نتائج مطابقة."
                  : "لا توجد مشاريع بعد. أضف مشروعًا لتنظيم طلبات الفحص والعينات تحته."}
              </TableEmpty>
            )}
            {projects?.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">{p.code}</TableCell>
                <TableCell>
                  <Link href={`/projects/${p.id}`} className="font-semibold text-navy hover:text-gold-600">
                    {p.name_ar}
                  </Link>
                  {p.name_en && <p className="text-xs text-muted-foreground" dir="ltr">{p.name_en}</p>}
                </TableCell>
                <TableCell className="text-sm">
                  {p.clients ? (
                    <Link href={`/clients/${p.clients.id}`} className="text-navy hover:text-gold-600">
                      {p.clients.name_ar}
                    </Link>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-sm">{p.city ?? "—"}</TableCell>
                <TableCell className="text-sm">{p.contractor ?? "—"}</TableCell>
                <TableCell>
                  <Badge tone={STATUS_TONE[p.status]}>{PROJECT_STATUS_AR[p.status]}</Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDate(p.created_at)}</TableCell>
                <TableCell>
                  <ProjectRowActions project={p} clients={clientOptions} canManage={canManage} />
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
