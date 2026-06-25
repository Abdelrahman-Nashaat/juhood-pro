import Link from "next/link";
import {
  Droplets, Mountain, Layers, Waves, Gauge, Activity, ArrowDownToLine, FlaskConical, type LucideIcon,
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
  TEST_KEY_AR, TEST_KEY_EN, TEST_STATUS_AR, TEST_STATUS_TONE, type TestKey, type SampleType,
} from "@/lib/types";
import { BUILT_TEST_KEYS } from "@/lib/tests/registry";
import { formatDate } from "@/lib/utils";
import { NewTestDialog } from "./new-test-dialog";

const ALL_KEYS: TestKey[] = [
  "moisture", "proctor", "sieve", "atterberg", "field_density", "cbr", "plate_load", "chemical",
];
const ICONS: Record<TestKey, LucideIcon> = {
  moisture: Droplets, proctor: Mountain, sieve: Layers, atterberg: Waves,
  field_density: Gauge, cbr: Activity, plate_load: ArrowDownToLine, chemical: FlaskConical,
};

export default async function TestsPage() {
  const ctx = await getEmployeeContext();
  const canEnter = ctx?.can("tests.enter") ?? false;

  const supabase = await createClient();
  const [{ data: testsRaw }, { data: requestsRaw }, { data: samplesRaw }] = await Promise.all([
    supabase
      .from("tests")
      .select("id, test_key, standard, status, created_at, sample_id, request_id, samples(code)")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase.from("service_requests").select("id, serial, title").is("deleted_at", null).order("created_at", { ascending: false }).limit(100),
    supabase.from("samples").select("id, code, request_id, sample_type").is("deleted_at", null).order("created_at", { ascending: false }).limit(200),
  ]);

  const tests = testsRaw ?? [];
  const built = new Set<string>(BUILT_TEST_KEYS);
  const requests = (requestsRaw ?? []).map((r) => ({ id: r.id, label: `${r.serial ?? ""} ${r.title ?? ""}`.trim() }));
  const samples = (samplesRaw ?? []).map((s) => ({
    id: s.id, code: s.code ?? "", request_id: s.request_id, sample_type: s.sample_type as SampleType,
  }));

  return (
    <div>
      <PageHeader title="الاختبارات" description="وحدات الحساب العلمية — إدخال البيانات واعتماد النتائج وفق المعايير القياسية.">
        {canEnter && <NewTestDialog requests={requests} samples={samples} />}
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
        <CardHeader><CardTitle>أحدث الاختبارات</CardTitle></CardHeader>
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
              {tests.length === 0 && <TableEmpty colSpan={5}>لا توجد اختبارات بعد.</TableEmpty>}
              {tests.map((t) => {
                const sample = (t as typeof t & { samples: { code: string } | null }).samples;
                return (
                  <TableRow key={t.id}>
                    <TableCell>
                      <Link href={`/tests/${t.id}`} className="font-medium text-navy hover:text-gold-600">
                        {TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{sample?.code ?? "—"}</TableCell>
                    <TableCell className="text-xs" dir="ltr">{t.standard ?? "—"}</TableCell>
                    <TableCell><Badge tone={TEST_STATUS_TONE[t.status]}>{TEST_STATUS_AR[t.status]}</Badge></TableCell>
                    <TableCell className="text-xs">{formatDate(t.created_at)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
