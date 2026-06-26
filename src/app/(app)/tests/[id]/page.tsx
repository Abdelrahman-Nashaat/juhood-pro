import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  TEST_KEY_AR, TEST_STATUS_AR, TEST_STATUS_TONE, SAMPLE_TYPE_AR,
  CERTIFICATE_STATUS_AR, CERTIFICATE_STATUS_TONE, type TestKey, type SampleType,
} from "@/lib/types";
import { getTestDefinition } from "@/lib/tests/registry";
import { formatDate } from "@/lib/utils";
import { MoistureCalculator } from "./moisture-calculator";
import { ProctorCalculator } from "./proctor-calculator";
import { SieveCalculator } from "./sieve-calculator";
import { AtterbergCalculator } from "./atterberg-calculator";
import { FieldDensityCalculator } from "./field-density-calculator";
import { CbrCalculator } from "./cbr-calculator";
import { PlateLoadCalculator } from "./plate-load-calculator";
import { ChemicalCalculator } from "./chemical-calculator";
import { ReviewActions } from "./review-actions";
import { IssueTestCertButton } from "./issue-test-cert-button";

export default async function TestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  const canEnter = ctx?.can("tests.enter") ?? false;
  const canReview = ctx?.can("tests.review") ?? false;

  const supabase = await createClient();
  const { data: test } = await supabase
    .from("tests")
    .select("*, samples(code, sample_type, description), service_requests(serial, title)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!test) notFound();

  const def = getTestDefinition(test.test_key);
  const sample = (test as typeof test & { samples: { code: string; sample_type: SampleType; description: string | null } | null }).samples;
  const request = (test as typeof test & { service_requests: { serial: string | null; title: string | null } | null }).service_requests;

  const actorIds = [test.performed_by, test.reviewed_by, test.approved_by].filter(Boolean) as string[];
  const { data: actors } = actorIds.length
    ? await supabase.from("employees").select("id, full_name").in("id", actorIds)
    : { data: [] as { id: string; full_name: string }[] };
  const nameOf = (uid: string | null) => actors?.find((a) => a.id === uid)?.full_name ?? null;

  const canApprove = ctx?.can("reports.approve") ?? false;
  const { data: cert } = await supabase
    .from("certificates")
    .select("id, cert_number, status, issued_at")
    .eq("subject_type", "test")
    .eq("subject_id", id)
    .order("issued_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const editable = canEnter && test.status !== "approved";
  const reviewable = canReview && (test.status === "completed" || test.status === "reviewed");

  // Proctor references (for the cross-test MDD snapshot in field density / CBR).
  const needsProctorRef = test.test_key === "field_density" || test.test_key === "cbr";
  const proctorRefs = needsProctorRef
    ? (
        (await supabase
          .from("tests")
          .select("id, computed, samples(code)")
          .eq("test_key", "proctor")
          .in("status", ["completed", "reviewed", "approved"])
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(50)).data ?? []
      )
        .map((t) => {
          const c = (t.computed ?? {}) as { mdd?: number; mdd_corrected?: number | null };
          const code = (t as typeof t & { samples: { code: string } | null }).samples?.code;
          const mdd = c.mdd_corrected ?? c.mdd;
          return mdd ? { id: t.id, label: code ?? t.id.slice(0, 8), mdd } : null;
        })
        .filter((x): x is { id: string; label: string; mdd: number } => x !== null)
    : [];

  return (
    <div>
      <PageHeader
        title={TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key}
        description={`${test.standard ?? ""}${sample?.code ? " · العينة " + sample.code : ""}`}
        backHref="/tests"
        backLabel="كل الاختبارات"
      >
        <Badge tone={TEST_STATUS_TONE[test.status]}>{TEST_STATUS_AR[test.status]}</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>معلومات الاختبار</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-0 text-sm">
            <Info label="النوع" value={TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key} />
            <Info label="المواصفة" value={test.standard} ltr />
            <Info label="العينة" value={sample ? `${sample.code} — ${SAMPLE_TYPE_AR[sample.sample_type]}` : "—"} />
            {request?.serial && <Info label="الطلب" value={`${request.serial} ${request.title ?? ""}`.trim()} />}
            <Info label="نفّذ الاختبار" value={nameOf(test.performed_by)} />
            <Info label="تاريخ التنفيذ" value={test.performed_date ? formatDate(test.performed_date) : null} />
            {test.reviewed_by && <Info label="راجعه/اعتمده" value={nameOf(test.reviewed_by)} />}
            {test.remarks && <Info label="ملاحظات" value={test.remarks} />}
          </CardContent>
        </Card>

        <div className="space-y-5 lg:col-span-2">
          {def && test.test_key === "moisture" ? (
            <MoistureCalculator
              testId={test.id}
              standard={test.standard ?? def.defaultStandard}
              standards={def.standards}
              initialRaw={(test.raw_inputs as Record<string, unknown>) ?? {}}
              readOnly={!editable}
            />
          ) : def && test.test_key === "proctor" ? (
            <ProctorCalculator
              testId={test.id}
              standard={test.standard ?? def.defaultStandard}
              standards={def.standards}
              initialRaw={(test.raw_inputs as Record<string, unknown>) ?? {}}
              readOnly={!editable}
            />
          ) : def && test.test_key === "sieve" ? (
            <SieveCalculator
              testId={test.id}
              standard={test.standard ?? def.defaultStandard}
              standards={def.standards}
              initialRaw={(test.raw_inputs as Record<string, unknown>) ?? {}}
              readOnly={!editable}
            />
          ) : def && test.test_key === "atterberg" ? (
            <AtterbergCalculator
              testId={test.id}
              standard={test.standard ?? def.defaultStandard}
              standards={def.standards}
              initialRaw={(test.raw_inputs as Record<string, unknown>) ?? {}}
              readOnly={!editable}
            />
          ) : def && test.test_key === "field_density" ? (
            <FieldDensityCalculator
              testId={test.id}
              standard={test.standard ?? def.defaultStandard}
              standards={def.standards}
              initialRaw={(test.raw_inputs as Record<string, unknown>) ?? {}}
              readOnly={!editable}
              proctorRefs={proctorRefs}
            />
          ) : def && test.test_key === "cbr" ? (
            <CbrCalculator
              testId={test.id}
              standard={test.standard ?? def.defaultStandard}
              standards={def.standards}
              initialRaw={(test.raw_inputs as Record<string, unknown>) ?? {}}
              readOnly={!editable}
            />
          ) : def && test.test_key === "plate_load" ? (
            <PlateLoadCalculator
              testId={test.id}
              standard={test.standard ?? def.defaultStandard}
              standards={def.standards}
              initialRaw={(test.raw_inputs as Record<string, unknown>) ?? {}}
              readOnly={!editable}
            />
          ) : def && test.test_key === "chemical" ? (
            <ChemicalCalculator
              testId={test.id}
              standard={test.standard ?? def.defaultStandard}
              standards={def.standards}
              initialRaw={(test.raw_inputs as Record<string, unknown>) ?? {}}
              readOnly={!editable}
            />
          ) : (
            <Card>
              <CardContent className="p-6 text-sm text-muted-foreground">
                وحدة «{TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key}» قيد الإعداد — تُضاف بعد التحقق المستقل من معادلاتها وفق المعايير القياسية.
              </CardContent>
            </Card>
          )}

          {reviewable && <ReviewActions testId={test.id} />}

          {test.status === "approved" && (
            <Card className="border-success/30 bg-success/5">
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-navy">
                  الاختبار <span className="font-semibold">معتمد</span>
                  {nameOf(test.approved_by) ? ` من ${nameOf(test.approved_by)}` : ""}
                  {test.approved_at ? ` بتاريخ ${formatDate(test.approved_at)}` : ""}.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" asChild>
                    <Link href={`/tests/${test.id}/report`}>عرض / طباعة التقرير</Link>
                  </Button>
                  {cert ? (
                    <>
                      <Button variant="outline" asChild>
                        <Link href={`/certificates/${cert.id}`} className="font-mono">{cert.cert_number}</Link>
                      </Button>
                      <Badge tone={CERTIFICATE_STATUS_TONE[cert.status]}>{CERTIFICATE_STATUS_AR[cert.status]}</Badge>
                      {canApprove && cert.status !== "valid" && <IssueTestCertButton testId={test.id} reissue />}
                    </>
                  ) : canApprove ? (
                    <IssueTestCertButton testId={test.id} />
                  ) : (
                    <Badge tone="neutral">يتطلب صلاحية الاعتماد لإصدار الشهادة</Badge>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Info({ label, value, ltr }: { label: string; value?: string | null; ltr?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 py-2 last:border-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-end text-sm font-medium text-navy ${ltr ? "font-mono" : ""}`} dir={ltr ? "ltr" : undefined}>
        {value ?? "—"}
      </span>
    </div>
  );
}
