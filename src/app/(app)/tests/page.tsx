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
import { testSubject, type TestSubject, type TestSubjectSource } from "@/lib/tests/test-subject";
import { buildSearchFilter, SEARCH_ID_CAP } from "@/lib/tests/test-search";
import { orIlike } from "@/lib/supabase/filters";
import { formatDate } from "@/lib/utils";
import { ListPagination } from "@/components/list-pagination";
import { NewTestDialog } from "./new-test-dialog";
import { FieldImportDialog } from "./field-import-dialog";
import { TestsFilters } from "./tests-filters";

export const metadata = { title: "الاختبارات | جهود برو" };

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

  /*
   * ‏البحث كان `samples!inner(code)` + `ilike` على رمز العيّنة وحده.
   *
   * ‏وفحصُ الجسّة (SPT) لا عيّنة له — `sample_id` فيه `null` بحكم النموذج — فالضمّ الداخليّ
   * ‏كان **يُسقط كل فحوص الجسّات من النتيجة مهما كان المكتوب**. على بيئة الاختبار: ١١ من ١٧
   * ‏اختبارًا تختفي لحظة الكتابة في المربّع، ولا نصَّ في الدنيا يُظهرها. وهي في الوقت نفسه
   * ‏الصفوف التي تعرض `—` في عمود العيّنة، فلا تُميَّز بالنظر ولا تُدرَك بالبحث.
   *
   * ‏فصار البحث يُحلّ أوّلًا إلى مُعرِّفات (عيّنات · جسّات · طلبات) ثم يُصفّى بها الاختبار
   * ‏بـ`or` — يمرّ على كل تعليقات الاختبار الثلاثة، ولا يُسقط صفًّا لأنه معلَّق على غير عيّنة.
   *
   * ‏والمشروع طبقةٌ فوقهما: من يبحث عن «الكحيلي» يقصد كل اختبارات المشروع، لا صفًّا يحمل
   * ‏الاسم. فيُحلّ المشروع أوّلًا ثم تُجمع جسّاته وطلباته. و`or` في PostgREST لا يخلط عمودًا
   * ‏أصليًّا بعمودٍ مضمَّن في شجرة منطق واحدة (`PGRST100`) — ولذلك موجتان لا واحدة.
   */
  // ‏`+1` كي يُعرف أنّ خلف السقف بقيّة، فيُقال للباحث بدل أن يُقتطع في صمت.
  const LOOKUP = SEARCH_ID_CAP + 1;
  let orFilter: string | null = null;
  let matchless = false;
  let truncated = false;
  if (q) {
    const [sampleHits, boreholeHits, requestHits, projectHits] = await Promise.all([
      supabase.from("samples").select("id").or(orIlike(["code"], q)).is("deleted_at", null).limit(LOOKUP),
      supabase.from("boreholes").select("id").or(orIlike(["code", "location"], q)).is("deleted_at", null).limit(LOOKUP),
      supabase.from("service_requests").select("id").or(orIlike(["serial", "title"], q)).is("deleted_at", null).limit(LOOKUP),
      supabase.from("projects").select("id").or(orIlike(["name_ar", "name_en", "code"], q)).is("deleted_at", null).limit(LOOKUP),
    ]);

    const boreholeIds = (boreholeHits.data ?? []).map((r) => r.id);
    const requestIds = (requestHits.data ?? []).map((r) => r.id);
    const byProject: { error: unknown }[] = [];
    if (projectHits.data?.length) {
      const projectIds = projectHits.data.map((r) => r.id);
      const [bByP, rByP] = await Promise.all([
        supabase.from("boreholes").select("id").in("project_id", projectIds).is("deleted_at", null).limit(LOOKUP),
        supabase.from("service_requests").select("id").in("project_id", projectIds).is("deleted_at", null).limit(LOOKUP),
      ]);
      boreholeIds.push(...(bByP.data ?? []).map((r) => r.id));
      requestIds.push(...(rByP.data ?? []).map((r) => r.id));
      byProject.push(bByP, rByP);
    }

    // ‏بحثٌ يُخفق فيُعيد صفرًا يبدو كإجابة وهو ليس بإجابة. أوّل صياغة لهذا البحث أخفقت
    // ‏بـ`PGRST100` وطبعت «لا نتائج» بثقة — فلا يُبتلع خطأ استعلامٍ هنا بعد اليوم.
    for (const r of [sampleHits, boreholeHits, requestHits, projectHits, ...byProject]) {
      if (r.error) throw new Error("تعذّر تنفيذ البحث — أعد المحاولة.");
    }

    const built = buildSearchFilter({
      samples: (sampleHits.data ?? []).map((r) => r.id),
      boreholes: boreholeIds,
      requests: requestIds,
    });
    // ‏لا مطابِق ⇒ لا نتائج. بلا هذا الفرع يسقط شرط `or` كلّه فتُعرض القائمة كاملة كأن لا
    // ‏بحث، وهو أسوأ من صفر نتائج: يقول «هذه نتائجك» عن قائمةٍ لم تُصفَّ.
    ({ filter: orFilter, matchless, truncated } = built);
  }

  const SELECT =
    "id, test_key, standard, status, created_at, sample_id, request_id, borehole_id, " +
    "samples(id, code), boreholes(id, code, projects(name_ar)), service_requests(id, serial, title)";
  let testsQuery = supabase.from("tests").select(SELECT, { count: "exact" }).is("deleted_at", null);
  if (orFilter) testsQuery = testsQuery.or(orFilter);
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

  const rows = (matchless ? [] : (testsRaw ?? [])) as unknown as ({
    id: string; test_key: string; standard: string | null; status: TestStatus; created_at: string;
  } & TestSubjectSource)[];
  const tests = rows.map((t) => ({ ...t, subject: testSubject(t) }));
  const total = matchless ? 0 : (count ?? tests.length);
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
        {canEnter && <FieldImportDialog requests={requests} />}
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
          <div>
            <CardTitle>سجل الاختبارات</CardTitle>
            {/* ‏بلا هذا السطر لا يعرف الباحث أنّ بحثه نُفِّذ أصلًا — يرى جدولًا ولا يدري أهو نتيجة أم القائمة. */}
            <p className="mt-1 text-xs text-muted-foreground">
              {total} اختبار{q ? ` — نتائج البحث عن «${q}»` : ""}
            </p>
            {/* ‏سقفٌ صامت يجعل نتيجةً ناقصة تُقرأ كاملة. يُقال، ويُقال معه ما يفعله المستخدم. */}
            {truncated && (
              <p className="mt-1 text-xs font-medium text-amber-700">
                البحث طابق أكثر ممّا يسع عرضه — النتائج غير كاملة. ضيّق البحث (رمز جسّة أو
                رقم طلب بدل اسم المشروع).
              </p>
            )}
          </div>
          <TestsFilters testKeys={ALL_KEYS} />
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>النوع</TableHead>
                <TableHead>المرجع</TableHead>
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
                  <TableCell><SubjectCell subject={t.subject} /></TableCell>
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

/*
 * ‏عمود «المرجع»: ما يُعرِّف هذا الاختبار من بين عشرين صفًّا اسمها واحد.
 *
 * ‏`whitespace-nowrap` + `py-1` ليس تجميلًا: الرمز يلتفّ في عمودٍ ضيّق فيهبط هدف اللمس
 * ‏دون ٢٤×٢٤ (WCAG 2.5.8) — وهو العيب نفسه الذي ظهر في `/projects/{id}` و`/boreholes/{id}`.
 */
function SubjectCell({ subject }: { subject: TestSubject }) {
  if (!subject.code) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="leading-tight">
      {subject.href ? (
        <Link
          href={subject.href}
          className="inline-block whitespace-nowrap py-1 font-mono text-xs text-navy hover:text-gold-600 hover:underline"
        >
          {subject.code}
        </Link>
      ) : (
        <span className="font-mono text-xs">{subject.code}</span>
      )}
      {subject.context && (
        <p className="max-w-[14rem] truncate text-[11px] text-muted-foreground">{subject.context}</p>
      )}
    </div>
  );
}
