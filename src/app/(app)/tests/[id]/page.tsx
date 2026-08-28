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
import { SptCalculator } from "./spt-calculator";
import { ReviewActions } from "./review-actions";
import { IssueTestCertButton } from "./issue-test-cert-button";
import { CreateReportButton } from "@/components/reports/create-report-button";
import { TestEquipmentCard, type EquipmentOption } from "./test-equipment-card";
import { PerformedDateField } from "./performed-date-field";
import { RequestLinkField } from "./request-link-field";
import { calibrationAtDate } from "@/lib/equipment";
import { AttachmentsCard, type AttachmentItem } from "@/components/attachments-card";
import { evaluateEquipmentGate, type LinkedInstrument } from "@/lib/tests/equipment-requirements";
import { combineGateReasons } from "@/lib/tests/gate-reasons";
import { hasValidCertificateForTest } from "@/lib/tests/certified";
import { traceabilityEditPolicy } from "@/lib/tests/traceability-edit";
import { runTestCalc } from "@/lib/tests/run";
import { buildFormulaSheet } from "@/lib/tests/xlsx-formulas";
import { layoutFormulaSheet } from "@/lib/sheet/layout";
import { LiveSheet } from "@/components/sheet/live-sheet";
import { certifiedFields } from "@/lib/tests/trust";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";
import { subjectCodeOnly } from "@/lib/tests/test-subject";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("tests")
    .select("test_key, performed_date, samples(code), boreholes(code), service_requests(serial)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  /*
   * ‏تاريخُ التنفيذ مُميِّزٌ أخير: اختباران من النوع نفسه على العيّنة نفسها عملٌ مختبريّ
   * ‏عاديّ (إعادة فحص، عيّنة مكرَّرة)، وبدونه ينزل ملفّاهما باسمٍ واحد — وهو العيبُ الذي
   * ‏تُصلحه هذه الدالّة أصلًا. ويسقط إن غاب كسائر التفاصيل: لا يُختلق تاريخُ واقعةِ قياس.
   */
  return { title: pageTitle("اختبار", data ? TEST_KEY_AR[data.test_key as TestKey] : null, data ? subjectCodeOnly(data) : null, data?.performed_date) };
}

export default async function TestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  const canEnter = ctx?.can("tests.enter") ?? false;
  const canReview = ctx?.can("tests.review") ?? false;

  const supabase = await createClient();
  const { data: test } = await supabase
    .from("tests")
    .select("*, samples(code, sample_type, description), service_requests(id, serial, title)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!test) notFound();

  const def = getTestDefinition(test.test_key);
  const sample = (test as typeof test & { samples: { code: string; sample_type: SampleType; description: string | null } | null }).samples;
  const request = (test as typeof test & { service_requests: { id: string; serial: string | null; title: string | null } | null }).service_requests;
  // ‏تُحمَّل دائمًا لا عند الفراغ فقط: ربطٌ خاطئ يجب أن يكون قابلًا للتصحيح كما يكون
  // ‏الفراغ قابلًا للملء — وشهادةٌ باسم عميلٍ آخر أسوأ من شهادةٍ بلا عميل.
  const linkableRequests = ((await supabase.from("service_requests")
    .select("id, serial, title").is("deleted_at", null)
    .order("created_at", { ascending: false }).limit(200)).data ?? [])
    .map((r) => ({ id: r.id, label: `${r.serial ?? ""} ${r.title ?? ""}`.trim() }));

  const actorIds = [test.performed_by, test.reviewed_by, test.approved_by].filter(Boolean) as string[];
  const canApprove = ctx?.can("reports.approve") ?? false;
  const editable = canEnter && test.status !== "approved";
  const reviewable = canReview && (test.status === "completed" || test.status === "reviewed");
  const needsProctorRef = test.test_key === "field_density" || test.test_key === "cbr";

  // These reads depend only on `test` — one parallel round-trip instead of a waterfall.
  const [
    { data: actors }, { data: cert }, { data: eqRows }, { data: linkedRows }, { data: attachments }, proctorRes,
    certified,
  ] = await Promise.all([
    actorIds.length
      ? supabase.from("employees").select("id, full_name").in("id", actorIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    supabase
      .from("certificates")
      .select("id, cert_number, status, issued_at")
      .eq("subject_type", "test")
      .eq("subject_id", id)
      .order("issued_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Equipment register + this test's linked instruments (ISO 17025 traceability + calibration gate).
    supabase
      .from("equipment")
      .select("id, code, name_ar, category, requires_calibration, calibrations(calibrated_at, due_at)")
      .is("deleted_at", null)
      .order("code"),
    supabase.from("test_equipment").select("equipment_id").eq("test_id", id),
    supabase
      .from("attachments").select("id, name, doc_type, mime_type, size_bytes, created_at")
      .eq("entity_type", "test").eq("entity_id", id).is("deleted_at", null)
      .order("created_at", { ascending: false }),
    // Proctor references (for the cross-test MDD snapshot in field density / CBR).
    // Only APPROVED, curve-valid proctors qualify: an RC verdict certified on the certificate
    // must never rest on an unreviewed test or a Tier-B (invalid-peak) MDD estimate.
    needsProctorRef
      ? supabase
          .from("tests")
          .select("id, computed, samples(code)")
          .eq("test_key", "proctor")
          .eq("status", "approved")
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [] }),
    // ‏حدّ تجميد أثر القياس — نفس الدالة التي يستدعيها الإجراء، فلا تقول الصفحة «قابل للتعديل»
    // ‏ويقول الخادم «لا».
    hasValidCertificateForTest(id),
  ]);

  const nameOf = (uid: string | null) => actors?.find((a) => a.id === uid)?.full_name ?? null;
  // Each instrument is judged against THIS TEST'S performed date, not against today — the
  // technician linking a plate-load test run three weeks ago needs to know whether the
  // proving ring was in calibration *then*. When the two dates coincide the answer is the
  // same; when they don't, only the test date is the honest one.
  const equipmentOptions: EquipmentOption[] = (eqRows ?? []).map((e) => {
    const cals = (e as typeof e & { calibrations: { calibrated_at: string; due_at: string | null }[] }).calibrations ?? [];
    return {
      id: e.id, code: e.code ?? "—", name_ar: e.name_ar, category: e.category,
      cal_at_test: calibrationAtDate(e.requires_calibration, cals, test.performed_date).status,
    };
  });
  const linkedEquipmentIds = (linkedRows ?? []).map((r) => r.equipment_id);

  /*
   * ‏من يملك تصحيح أثر القياس (تاريخ التنفيذ + الأجهزة) على هذا الاختبار الآن.
   *
   * كان الجواب `!editable` — أي «لا أحد بعد الاعتماد» — بينما بوابة الإصدار تعمل **بعد**
   * الاعتماد وتطالب بالحقلين نفسيهما. فاختبارٌ اعتُمد بلا تاريخ أو بلا ربط أجهزة كان طريقًا
   * مسدودًا لا يُشهَّد أبدًا، والمنتج يشرح ما ينقص ثم يُجمِّد كل حقل طلبه.
   * ⚠️ يفشل مغلقًا: تعذُّر قراءة حالة الشهادة يُجمِّد ويقول السبب، لا يفتح صامتًا.
   */
  const traceEdit = certified.ok
    ? traceabilityEditPolicy({
        status: test.status,
        hasValidCertificate: certified.value,
        canEnter, canReview,
      })
    : { editable: false, reason: certified.error, postApproval: false };

  /*
   * ‏أسباب منع الإصدار، محسوبة هنا بنفس الدالتين اللتين يستدعيهما الإجراء
   * (`evaluateEquipmentGate` + `combineGateReasons`) — لا نسخة ثانية من البوابة تختلف عنها.
   * الغاية أن يرى المستخدم المانع قبل الضغط لا بعده.
   */
  const linkedInstruments: LinkedInstrument[] = equipmentOptions
    .filter((e) => linkedEquipmentIds.includes(e.id))
    .map((e) => ({ equipment_id: e.id, code: e.code, category: e.category, cal_at_test: e.cal_at_test }));
  const issueBlockers =
    test.status === "approved" && canApprove
      ? combineGateReasons(
          new Map([[test.id, {
            performed_date: test.performed_date,
            gate: evaluateEquipmentGate(test.test_key as TestKey, linkedInstruments),
          }]]),
          () => "",
        )
      : [];
  // ‏والبوابة الثالثة: شهادة بلا نتيجة معتمدة (Tier A) واحدة يرفضها الإجراء أيضًا. تُقال هنا
  // ‏كي لا يبقى زرٌّ يَعِد بما سيُرفض.
  if (test.status === "approved" && canApprove) {
    const run = runTestCalc(test.test_key, test.raw_inputs);
    if (!run.ok) issueBlockers.push(run.error);
    else if (!certifiedFields(run.result).length)
      issueBlockers.push("لا توجد نتائج معتمدة (Tier A) قابلة للإصدار — أكمل البيانات الناقصة");
  }
  /*
   * ‏شبكةُ الجدول الحيّ — تُبنى على الخادم من نفس نموذج ورقة إكسل، فتصل العميلَ
   * ‏بياناتٍ خالصة (بلا `server-only`). وتُترك `null` حين لا ورقةَ للوحدة أو تعذّر
   * ‏الحساب: بطاقةٌ فارغةٌ تُوهم بجدولٍ معطوب أسوأ من غيابها.
   */
  const liveGrid = (() => {
    const r = runTestCalc(test.test_key, test.raw_inputs);
    if (!r.ok) return null;
    const sheet = buildFormulaSheet(test.test_key, test.raw_inputs, r.result);
    return sheet ? layoutFormulaSheet(sheet) : null;
  })();

  const proctorRefs = ((proctorRes.data ?? []) as { id: string; computed: unknown; samples: { code: string } | null }[])
    .map((t) => {
      const c = (t.computed ?? {}) as { mdd?: number; mdd_corrected?: number | null; omc?: number | null; omc_corrected?: number | null; curveValid?: boolean };
      const mdd = c.mdd_corrected ?? c.mdd;
      const omc = c.omc_corrected ?? c.omc ?? null;
      return mdd && c.curveValid === true ? { id: t.id, label: t.samples?.code ?? t.id.slice(0, 8), mdd, omc } : null;
    })
    .filter((x): x is { id: string; label: string; mdd: number; omc: number | null } => x !== null);

  return (
    <div>
      <PageHeader
        title={TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key}
        description={`${test.standard ?? ""}${sample?.code ? " · العينة " + sample.code : ""}`}
        backHref="/tests"
        backLabel="كل الاختبارات"
      >
        <div className="flex items-center gap-2">
          <Badge tone={TEST_STATUS_TONE[test.status]}>{TEST_STATUS_AR[test.status]}</Badge>
          <a href={`/tests/${id}/export`} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-navy hover:bg-muted">
            تصدير Excel
          </a>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>معلومات الاختبار</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-0 text-sm">
            <Info label="النوع" value={TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key} />
            <Info label="المواصفة" value={test.standard} ltr />
            <Info label="العينة" value={sample ? `${sample.code} — ${SAMPLE_TYPE_AR[sample.sample_type]}` : "—"} />
            <RequestLinkField
              testId={test.id}
              current={request}
              requests={linkableRequests}
              readOnly={!traceEdit.editable}
              lockedReason={traceEdit.reason}
            />
            <Info label="نفّذ الاختبار" value={nameOf(test.performed_by)} />
            <PerformedDateField
              testId={test.id}
              value={test.performed_date}
              readOnly={!traceEdit.editable}
              lockedReason={traceEdit.editable ? null : traceEdit.reason}
            />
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
          ) : def && test.test_key === "spt" ? (
            <SptCalculator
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

          {/*
            * ‏**الجدول الحيّ** — طلبُ م. حمزة: «وفية نظام اكسل اقدر اشتغل المعادلات».
            * ‏نفس الورقة التي ينزّلها ملفَّ إكسل، بنفس العناوين والمعادلات (مصدرٌ واحد
            * ‏في `lib/sheet/layout.ts`)، تُحسب هنا بمحرّكنا. وقد قاسه الشاهدُ الخارجي
            * ‏على نفس الحالات: ٣٣ اتّفاقًا مع Microsoft Excel وLibreOffice، صفرَ اختلاف.
            */}
          {liveGrid && (
            <Card>
              <CardHeader><CardTitle>ورقة الحسابات — معادلات حيّة</CardTitle></CardHeader>
              <CardContent>
                <LiveSheet grid={liveGrid} exportHref={`/tests/${test.id}/export`} />
              </CardContent>
            </Card>
          )}

          {def && (
            <TestEquipmentCard
              testId={test.id}
              testKey={test.test_key as TestKey}
              equipment={equipmentOptions}
              linkedIds={linkedEquipmentIds}
              performedDate={test.performed_date}
              readOnly={!traceEdit.editable}
              lockedReason={traceEdit.editable ? null : traceEdit.reason}
              postApproval={traceEdit.postApproval && traceEdit.editable}
            />
          )}

          {/* Archive: test photos + field sheets (approved prototype's «صور الاختبار») */}
          <AttachmentsCard
            entityType="test"
            entityId={test.id}
            items={(attachments ?? []) as AttachmentItem[]}
            revalidate={`/tests/${test.id}`}
            title="صور الاختبار ومرفقاته"
          />

          {/*
            ‏**الكشف يُفتح قبل الاعتماد لا بعده فقط.**

            ‏كان رابطُ «عرض / طباعة التقرير» داخل بطاقة «معتمد» وحدها. فالمراجعُ الذي
            ‏يضغط «اعتماد» لا يستطيع أن يفتح الورقة التي يعتمدها — يحكم على جدول
            ‏الإدخال لا على المستند. و`ISO 17025 §7.8` المراجعةُ فيه مراجعةُ التقرير.
            ‏(رُئي بالنقر: صفحةُ فحصٍ قيد المراجعة لا تحمل رابطًا واحدًا إلى كشفها،
            ‏وما وصلتُ إليه إلّا بكتابة المسار بيدي.)
          */}
          {!["pending", "approved"].includes(test.status) && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" asChild>
                <Link href={`/tests/${test.id}/report`}>عرض الكشف كما سيُطبع</Link>
              </Button>
              <span className="text-xs text-muted-foreground">مسودّة — يظهر عليها أنها غير معتمدة.</span>
            </div>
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
                  <CreateReportButton input={{ mode: "single", testId: test.id }} label="تقرير محرَّر" />
                  {cert ? (
                    <>
                      <Button variant="outline" asChild>
                        <Link href={`/certificates/${cert.id}`} className="font-mono">{cert.cert_number}</Link>
                      </Button>
                      <Badge tone={CERTIFICATE_STATUS_TONE[cert.status]}>{CERTIFICATE_STATUS_AR[cert.status]}</Badge>
                      {canApprove && cert.status !== "valid" && (
                        <IssueTestCertButton testId={test.id} reissue blockers={issueBlockers} />
                      )}
                    </>
                  ) : canApprove ? (
                    <IssueTestCertButton testId={test.id} blockers={issueBlockers} />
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
