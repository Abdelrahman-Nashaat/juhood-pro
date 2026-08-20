import Link from "next/link";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { orIlike } from "@/lib/supabase/filters";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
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
import { SAMPLE_TYPE_AR, SAMPLE_STATUS_AR, type Sample, type SampleStatus, type SampleType } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { ListPagination } from "@/components/list-pagination";
import { SampleRowActions } from "./sample-actions";
import { SelectionProvider, SelectAllCheckbox, RowCheckbox, LabelPrintBar } from "./selection";

export const metadata = { title: "العينات | جهود برو" };

const PAGE_SIZE = 25;

const STATUS_TONE: Record<SampleStatus, "success" | "neutral" | "warning" | "danger"> = {
  received: "neutral",
  assigned: "warning",
  in_progress: "warning",
  tested: "success",
  reported: "success",
  disposed: "danger",
};

export default async function SamplesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; page?: string }>;
}) {
  const { q, type, page: pageParam } = await searchParams;
  const term = q?.replace(/[,()%*]/g, "").trim();
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const ctx = await getEmployeeContext();
  const canEdit = (ctx?.can("tests.enter") || ctx?.can("requests.edit")) ?? false;
  const canDelete = ctx?.can("requests.delete") ?? false;

  const supabase = await createClient();
  let query = supabase
    .from("samples")
    .select("*, service_requests(id, serial), projects(id, name_ar)", { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (term) {
    query = query.or(orIlike(["code", "description", "source_location", "station"], term));
  }
  if (type && type in SAMPLE_TYPE_AR) query = query.eq("sample_type", type as SampleType);

  const { data: samples, count, error } = await query;

  const makeHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (type) params.set("type", type);
    if (p > 1) params.set("page", String(p));
    return `/samples${params.size ? `?${params}` : ""}`;
  };
  const typeHref = (t: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (t) params.set("type", t);
    return `/samples${params.size ? `?${params}` : ""}`;
  };

  const pageIds = (samples ?? []).map((s) => s.id);

  return (
    <SelectionProvider>
      <PageHeader
        title="العينات"
        description="سلسلة حيازة العينات — تُسجَّل من داخل الطلب، وتُصحَّح وتُتابع من هنا. اختر عيّنات لطباعة ملصقاتها."
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <form className="relative w-full sm:max-w-xs" action="/samples">
            {type && <input type="hidden" name="type" value={type} />}
            <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q ?? ""} placeholder="بحث بالكود أو الوصف أو الموقع…" className="pe-9" />
          </form>
          <p className="text-sm text-muted-foreground">
            {count ?? samples?.length ?? 0} عينة{term ? ` — نتائج البحث عن «${term}»` : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-border px-4 py-3">
          <Link
            href={typeHref("")}
            className={`rounded-lg px-3 py-1.5 text-sm transition ${!type ? "bg-navy text-white" : "bg-navy/5 text-navy hover:bg-navy/10"}`}
          >
            الكل
          </Link>
          {(Object.keys(SAMPLE_TYPE_AR) as SampleType[]).map((t) => (
            <Link
              key={t}
              href={typeHref(t)}
              className={`rounded-lg px-3 py-1.5 text-sm transition ${type === t ? "bg-navy text-white" : "bg-navy/5 text-navy hover:bg-navy/10"}`}
            >
              {SAMPLE_TYPE_AR[t]}
            </Link>
          ))}
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10"><SelectAllCheckbox ids={pageIds} /></TableHead>
              <TableHead>الكود</TableHead>
              <TableHead>النوع</TableHead>
              <TableHead>الوصف</TableHead>
              <TableHead>العمق (م)</TableHead>
              <TableHead>الطلب</TableHead>
              <TableHead>المشروع</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead>الاستلام</TableHead>
              <TableHead className="w-12"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {error && <TableEmpty colSpan={10}>تعذّر تحميل العينات — أعد تحميل الصفحة.</TableEmpty>}
            {!error && (!samples || samples.length === 0) && (
              <TableEmpty colSpan={10}>
                {term || type ? "لا توجد نتائج مطابقة." : "لا توجد عينات بعد. تُسجَّل العينات من صفحة الطلب."}
              </TableEmpty>
            )}
            {samples?.map((s) => (
              <TableRow key={s.id}>
                <TableCell><RowCheckbox id={s.id} code={s.code} /></TableCell>
                <TableCell className="font-mono text-xs">
                  <Link href={`/samples/${s.id}`} className="text-navy hover:text-gold-600">{s.code}</Link>
                </TableCell>
                <TableCell><Badge tone="neutral">{SAMPLE_TYPE_AR[s.sample_type]}</Badge></TableCell>
                <TableCell className="text-sm">{s.description ?? "—"}</TableCell>
                <TableCell className="text-sm" dir="ltr">
                  {s.depth_from != null || s.depth_to != null ? `${s.depth_from ?? "—"} – ${s.depth_to ?? "—"}` : "—"}
                </TableCell>
                <TableCell className="font-mono text-xs">
                  {s.service_requests ? (
                    <Link href={`/requests/${s.service_requests.id}`} className="text-navy hover:text-gold-600">
                      {s.service_requests.serial}
                    </Link>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-sm">
                  {s.projects ? (
                    <Link href={`/projects/${s.projects.id}`} className="text-navy hover:text-gold-600">
                      {s.projects.name_ar}
                    </Link>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell><Badge tone={STATUS_TONE[s.status]}>{SAMPLE_STATUS_AR[s.status]}</Badge></TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDate(s.received_date)}</TableCell>
                <TableCell>
                  <SampleRowActions
                    sample={s as unknown as Sample}
                    requestId={s.service_requests?.id ?? null}
                    canEdit={canEdit}
                    canDelete={canDelete}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <ListPagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={makeHref} />
      </Card>

      <LabelPrintBar />
    </SelectionProvider>
  );
}
