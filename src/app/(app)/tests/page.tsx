import Link from "next/link";
import {
  Droplets, Mountain, Layers, Waves, Gauge, Activity, ArrowDownToLine, FlaskConical, Drill, type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  TEST_KEY_AR, TEST_KEY_EN, TEST_STATUS_AR, TEST_STATUS_TONE, type TestKey, type TestStatus, type SampleType,
} from "@/lib/types";
import { BUILT_TEST_KEYS } from "@/lib/tests/registry";
import { formatDate } from "@/lib/utils";
import { ListPagination } from "@/components/list-pagination";
import { NewTestDialog } from "./new-test-dialog";
import { TestsFilters } from "./tests-filters";

export const metadata = { title: "الاختبارات — جهود برو" };

const ALL_KEYS: TestKey[] = [
  "moisture", "proctor", "sieve", "atterberg", "field_density", "cbr", "plate_load", "chemical", "spt",
];
const ICONS: Record<TestKey, LucideIcon> = {
  moisture: Droplets, proctor: Mountain, sieve: Layers, atterberg: Waves,
  field_density: Gauge, cbr: Activity, plate_load: ArrowDownToLine, chemical: FlaskConical,
  spt: Drill,
};
const PAGE_SIZE = 25;

export default async function TestsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; type?: string; page?: string }>;
}) {
  const ctx = await getEmployeeContext();
  const canEnter = ctx?.can("tests.enter") ?? false;

  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = sp.status && sp.status in TEST_STATUS_AR ? (sp.status as TestStatus) : null;
  const type = sp.type && (ALL_KEYS as string[]).includes(sp.type) ? (sp.type as TestKey) : null;
  const page = Math.max(1, Number(sp.page) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  // A sample-code search needs the inner join (tests without a matching sample drop out —
  // that IS the search semantics); the unfiltered list keeps the left join.
  let testsQuery = supabase
    .from("tests")
    .select(q ? "id, test_key, standard, status, created_at, sample_id, request_id, samples!inner(code)" : "id, test_key, standard, status, created_at, sample_id, request_id, samples(code)", { count: "exact" })
    .is("deleted_at", null);
  if (q) testsQuery = testsQuery.ilike("samples.code", `%${q}%`);
  if (status) testsQuery = testsQuery.eq("status", status);
  if (type) testsQuery = testsQuery.eq("test_key", type);
  testsQuery = testsQuery.order("created_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);

  const [{ data: testsRaw, count, error: testsErr }, { data: requestsRaw }, { data: samplesRaw }, { data: boreholesRaw }] = await Promise.all([
    testsQuery,
    supabase.from("service_requests").select("id, serial, title").is("deleted_at", null).order("created_at", { ascending: false }).limit(500),
    supabase.from("samples").select("id, code, request_id, sample_type").is("deleted_at", null).order("created_at", { ascending: false }).limit(500),
    supabase.from("boreholes").select("id, code, projects(name_ar)").is("deleted_at", null).order("created_at", { ascending: false }).limit(500),
  ]);
  if (testsErr) throw new Error("تعذّر تحميل قائمة الاختبارات — أعد تحميل الصفحة.");

  const tests = (testsRaw ?? []) as unknown as {
    id: string; test_key: string; standard: string | null; status: TestStatus; created_at: string;
    samples: { code: string } | null;
  }[];
  const total = count ?? tests.length;
  const built = new Set<string>(BUILT_TEST_KEYS);
  const makeHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (type) params.set("type", type);
    if (p > 1) params.set("page", String(p));
    return `/tests${params.size ? `?${params}` : ""}`;
  };
  const requests = (requestsRaw ?? []).map((r) => ({ id: r.id, label: `${r.serial ?? ""} ${r.title ?? ""}`.trim() }));
  const samples = (samplesRaw ?? []).map((s) => ({
    id: s.id, code: s.code ?? "", request_id: s.request_id, sample_type: s.sample_type as SampleType,
  }));
  const boreholes = (boreholesRaw ?? []).map((b) => ({
    id: b.id, code: b.code, project_name: b.projects?.name_ar ?? null,
  }));

  return (
    <div>
      <PageHeader title="الاختبارات" description="وحدات الحساب العلمية — إدخال البيانات واعتماد النتائج وفق المعايير القياسية.">
        {canEnter && <NewTestDialog requests={requests} samples={samples} boreholes={boreholes} />}
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {ALL_KEYS.map((k) => {
          const Icon = ICONS[k];
          const isBuilt = built.has(k);
          return (
            <Card key={k} className={isBuilt ? "" : "opacity-60"}>
              <CardContent className="flex flex-col items-start gap-2 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy/5 text-navy">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-sm font-bold text-navy">{TEST_KEY_AR[k]}</p>
                  <p className="text-[11px] text-muted-foreground" dir="ltr">{TEST_KEY_EN[k]}</p>
                </div>
                {isBuilt ? <Badge tone="success">متاح</Badge> : <Badge tone="neutral">قريبًا</Badge>}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="mt-6">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>سجل الاختبارات</CardTitle>
          <TestsFilters testKeys={ALL_KEYS} />
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>النوع</TableHead>
                <TableHead>العينة</TableHead>
                <TableHead>المواصفة</TableHead>
                <TableHead>الحالة</TableHead>
                <TableHead>التاريخ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tests.length === 0 && (
                <TableEmpty colSpan={5}>
                  {q || status || type ? "لا نتائج مطابقة لهذه التصفية." : "لا توجد اختبارات بعد."}
                </TableEmpty>
              )}
              {tests.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <Link href={`/tests/${t.id}`} className="font-medium text-navy hover:text-gold-600">
                      {TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key}
                    </Link>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{t.samples?.code ?? "—"}</TableCell>
                  <TableCell className="text-xs" dir="ltr">{t.standard ?? "—"}</TableCell>
                  <TableCell><Badge tone={TEST_STATUS_TONE[t.status]}>{TEST_STATUS_AR[t.status]}</Badge></TableCell>
                  <TableCell className="text-xs">{formatDate(t.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ListPagination page={page} pageSize={PAGE_SIZE} total={total} makeHref={makeHref} />
        </CardContent>
      </Card>
    </div>
  );
}
