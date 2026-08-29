import Link from "next/link";
import { Suspense } from "react";
import { PrintedHostCard } from "@/components/printed-host-card";
import { notFound } from "next/navigation";
import { ArrowRight, Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { calibrationAtDate, type CalibrationRecord } from "@/lib/equipment";
import { certQrPayload, barcodeDataUrl, scanUrl, urlQrDataUrl } from "@/lib/cert/qr";
import { Badge } from "@/components/ui/badge";
import {
  REPORT_STATUS_AR, REPORT_STATUS_TONE,
  type AppRole, type CompanySettings, type ReportStatus,
} from "@/lib/types";
import { ReportContentSchema, blockTestIds, type Block } from "@/lib/reports/blocks";
import { resolveDisplayParty } from "@/lib/reports/party";
import type { ReportTestSource } from "@/lib/reports/resolve";
import { makeTestResolver } from "@/lib/reports/resolve";
import { silentBlocks, orphanHeadings } from "@/lib/reports/silent-blocks";
import { accreditationClaim } from "@/lib/company/accreditation";
import { PrintButton } from "@/components/reports/print-button";
import { ReportApprovalActions } from "./report-approval-actions";
import { ReportDocument, type EqUsed, type ReportActor, type ReportModel, type TestMeta } from "./report-document";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";
export const dynamic = "force-dynamic";

type EqRow = {
  test_id: string;
  equipment: { code: string; name_ar: string; category: string; requires_calibration: boolean; calibrations: CalibrationRecord[] } | null;
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("reports").select("serial, title").eq("id", id).maybeSingle();
  return { title: pageTitle("تقرير", data?.serial, data?.title) };
}

export default async function ReportViewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const ctx = await getEmployeeContext();

  const { data: report } = await supabase.from("reports").select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!report) notFound();

  const parsed = ReportContentSchema.safeParse(report.content);
  const content = parsed.success ? parsed.data : { blocks: [] as Block[] };

  // Every test referenced by any block (+ the report_tests join, belt-and-suspenders).
  const { data: joinRows } = await supabase.from("report_tests").select("test_id").eq("report_id", id);
  const testIds = [...new Set([
    ...content.blocks.flatMap(blockTestIds),
    ...(joinRows ?? []).map((r) => r.test_id),
  ])];

  /*
   * ‏الطرفُ للعرض: عمودُ التقرير إن كان مملوءًا، وإلّا اشتقاقٌ حيٌّ من اختباراته.
   * ‏وبغيره تخرج الوثيقة بـ«العميل: —» وهو عنصرٌ يوجبه ISO 17025 §7.8.2.1(e) —
   * ‏قيسَ بالنظر في PDF `JPR-RPT-2026-00016`. ولا كتابةَ هنا: العرضُ لا يغيّر بيانات.
   */
  const party = await resolveDisplayParty(supabase, report, testIds);

  const [{ data: company }, { data: client }, { data: project }, { data: request }, { data: tests }, { data: eqLinks }] =
    await Promise.all([
      supabase.from("company_settings").select("*").maybeSingle(),
      party.clientId ? supabase.from("clients").select("name_ar").eq("id", party.clientId).maybeSingle() : Promise.resolve({ data: null }),
      party.projectId ? supabase.from("projects").select("name_ar").eq("id", party.projectId).maybeSingle() : Promise.resolve({ data: null }),
      report.request_id ? supabase.from("service_requests").select("serial").eq("id", report.request_id).maybeSingle() : Promise.resolve({ data: null }),
      testIds.length ? supabase.from("tests").select("id, test_key, standard, raw_inputs, performed_date, samples(code)").in("id", testIds) : Promise.resolve({ data: [] }),
      testIds.length ? supabase.from("test_equipment").select("test_id, equipment:equipment_id(code, name_ar, category, requires_calibration, calibrations(calibrated_at, due_at, certificate_no))").in("test_id", testIds) : Promise.resolve({ data: [] }),
    ]);

  // Build recompute sources + metadata.
  const sources: ReportTestSource[] = (tests ?? []).map((t) => {
    const s = (t as typeof t & { samples: { code: string } | null }).samples;
    return { id: t.id, test_key: t.test_key, raw_inputs: t.raw_inputs, standard: t.standard, sample_code: s?.code ?? null };
  });
  const resolveTest = makeTestResolver(sources);
  // ‏نطاق الاعتماد — يُقرأ مرّةً ويُحكم به لكلّ فحصٍ **بتاريخ إجرائه**: دراسةٌ تمتدّ أسابيع
  // ‏وقد يقع بعض فحوصها داخل مدّة الاعتماد وبعضها خارجها.
  const { data: scopeRows } = await supabase.from("accredited_scope").select("test_key, standard, valid_from, valid_to");
  const testMeta = new Map<string, TestMeta>(
    sources.map((s) => [s.id, { test_key: s.test_key, standard: s.standard ?? null, sample_code: s.sample_code ?? null }]),
  );

  // Equipment used, grouped by test.
  // Judged at each test's OWN performed date. A study can span weeks, so a single
  // as-of-today verdict across all of its tests would be wrong for most of them.
  const performedByTest = new Map((tests ?? []).map((t) => [t.id, t.performed_date as string | null]));
  const equipmentByTest = new Map<string, EqUsed[]>();
  for (const l of (eqLinks ?? []) as EqRow[]) {
    const eq = l.equipment;
    if (!eq) continue;
    const at = calibrationAtDate(eq.requires_calibration, eq.calibrations ?? [], performedByTest.get(l.test_id) ?? null);
    const row: EqUsed = { code: eq.code, name_ar: eq.name_ar, category: eq.category, status: at.status, due_at: at.covering?.due_at ?? null };
    const arr = equipmentByTest.get(l.test_id) ?? [];
    arr.push(row);
    equipmentByTest.set(l.test_id, arr);
  }

  // Actors (report's own workflow).
  const actorIds = [report.performed_by, report.reviewed_by, report.approved_by].filter(Boolean) as string[];
  const { data: actorRows } = actorIds.length
    ? await supabase.from("employees").select("id, full_name, role").in("id", actorIds)
    : { data: [] as { id: string; full_name: string; role: AppRole }[] };
  const actorOf = (uid: string | null): ReportActor => {
    const a = actorRows?.find((x) => x.id === uid);
    return a ? { full_name: a.full_name, role: a.role } : null;
  };

  // Certificate (subject_type=report) → QR + barcode.
  const { data: cert } = await supabase
    // ‏`verify_token` هو ما يُشفَّر في الـQR المطبوع — الرقم المتسلسل يفتح الحمولة المختصرة.
    .from("certificates").select("id, cert_number, verify_token").eq("subject_type", "report").eq("subject_id", id).eq("status", "valid")
    .order("issued_at", { ascending: false }).limit(1).maybeSingle();
  // ‏الشرط على **الرمز** لا على الرقم: الوثيقة تحتاج الرمز، و`printedVerifyUrl` ترمي
  // ‏عند غيابه. لو سقط العمود من الـselect يومًا، لَمرَّ شرطُ الرقم وانهارت الصفحة كلّها
  // ‏عند التذييل بدل أن تُسقِط سطر التحقّق وحده.
  /*
   * ‏«ابغى اضافة باركود لكل تقرير» — م. حمزة حرفيًّا. وكان التقرير لا يحمل رمزًا إلّا بعد
   * ‏الاعتماد، فالمسودّة تخرج من المختبر بلا ما يُمسَح.
   *
   * ‏وهو **رمز تتبّع لا اعتماد**: يفتح `/s/JPR-RPT-…` خلف تسجيل الدخول، ويُطبع بجواره
   * ‏نصّ أن التقرير غير معتمد — فلا يُقرأ ختمًا. والقاعدة تبقى: «بلا QR صالح = غير معتمد».
   */
  const trackCode = report.serial ? await urlQrDataUrl(scanUrl(report.serial), 132) : null;

  const certModel = cert?.cert_number && cert.verify_token
    ? {
        cert_number: cert.cert_number,
        verify_token: cert.verify_token,
        ...(await certQrPayload(cert.verify_token, 132)),
        // ‏الباركود يبقى الرقم المتسلسل: هو معرّف الأرشفة الذي يُقرأ بماسحٍ مكتبي، لا بوابة تحقّق.
        barcode: await barcodeDataUrl(cert.cert_number),
      }
    : null;

  // Signed URLs for image blocks (private bucket).
  const imagePaths = content.blocks.filter((b): b is Extract<Block, { type: "image" }> => b.type === "image").map((b) => b.path).filter(Boolean);
  const signedUrls = new Map<string, string>();
  if (imagePaths.length) {
    const { data: signed } = await supabase.storage.from("report-assets").createSignedUrls(imagePaths, 3600);
    for (const s of signed ?? []) if (s.signedUrl && s.path) signedUrls.set(s.path, s.signedUrl);
  }

  const model: ReportModel = {
    report, content,
    company: (company ?? {}) as Partial<CompanySettings>,
    clientName: (client as { name_ar?: string } | null)?.name_ar ?? null,
    projectName: (project as { name_ar?: string } | null)?.name_ar ?? null,
    requestSerial: (request as { serial?: string } | null)?.serial ?? party.requestSerial,
    actors: { performed: actorOf(report.performed_by), reviewed: actorOf(report.reviewed_by), approved: actorOf(report.approved_by) },
    resolveTest, testMeta, equipmentByTest, signedUrls, cert: certModel, trackCode,
    claim: accreditationClaim(
      (company ?? {}) as Partial<CompanySettings>,
      scopeRows ?? [],
      (tests ?? []).map((t) => ({ testKey: t.test_key as string, atDate: t.performed_date as string | null })),
      report.approved_at ?? report.created_at,
    ),
  };

  const canEdit = ctx?.can("reports.edit") ?? false;
  const canApprove = ctx?.can("reports.approve") ?? false;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-y-2 print:hidden">
        <Link href="/reports" className="-my-1 inline-flex items-center gap-1.5 py-1 text-sm text-navy hover:text-gold-600">
          <ArrowRight className="h-4 w-4" /> رجوع للتقارير
        </Link>
        {/* ‏كان هذا الصفّ ٦٢٠px على شاشة ٣٨٠px: «اعتماد» و«رفض» و«طباعة» خارج الشاشة تمامًا —
            ‏أي أن المهندس **لا يستطيع اعتماد تقرير من هاتفه**. لم يكشفه أي فحص؛ كشفته المشية. */}
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={REPORT_STATUS_TONE[report.status as ReportStatus]}>{REPORT_STATUS_AR[report.status as ReportStatus]}</Badge>
          {canEdit && (
            <Link href={`/reports/${id}/edit`} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-navy hover:bg-muted">
              <Pencil className="h-4 w-4" /> تحرير
            </Link>
          )}
          <a href={`/reports/${id}/export/pdf`} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-navy hover:bg-muted">تصدير PDF</a>
          <a href={`/reports/${id}/export/docx`} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-navy hover:bg-muted">تصدير Word</a>
          <a href={`/reports/${id}/export/xlsx`} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-navy hover:bg-muted">تصدير Excel</a>
          {canApprove && <ReportApprovalActions reportId={id} status={report.status as ReportStatus} certId={cert?.id ?? null} />}
          <PrintButton reportId={id} />
        </div>
      </div>

      {/* ‏**ما لن يُطبع — يُقال قبل الاعتماد لا عنده.** الاعتماد يرفض هذه الحالة، لكنّ
          ‏رفضًا بلا سابق إنذارٍ يُقرأ عطبًا. فالقائمة هنا بأسماء الكتل وسببِ كلٍّ،
          ‏وتختفي متى صارت الوثيقة كلُّها تُطبع. */}
      {report.status !== "approved" && silentBlocks(content).length + orphanHeadings(content).length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 print:hidden">
          <p className="font-semibold">كتلٌ في هذا التقرير لن يُطبع منها شيء — وتُحذف تلقائيًّا عند الاعتماد (ويُقيَّد حذفُها في سجلّ التدقيق):</p>
          <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-xs">
            {silentBlocks(content).map((s) => (
              <li key={s.id}><b>{s.labelAr}</b> — {s.whyAr}</li>
            ))}
            {orphanHeadings(content).map((o) => (
              <li key={o.id}>عنوان «{o.textAr}» — لا محتوى تحته حتى العنوان التالي</li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs">إن كان فيها ما يجب أن يظهر، املأها من <b>تحرير التقرير</b> قبل الاعتماد.</p>
        </div>
      )}

      {/* ‏تحذير النطاق الميّت كان على صفحة الشهادة والإعدادات وحدهما — وهذه وثيقةٌ
          ‏تُطبع وتُسلّم وعليها رمز. والعطب الذي شُحن شهورًا كان بالضبط: ورقةٌ
          ‏خرجت برمزٍ يفتح ـ٤٠٤. داخل Suspense إلزامًا: البطاقة تطلب الشبكة. */}
      <Suspense fallback={null}>
        <div className="print:hidden">
          <PrintedHostCard onlyWhenBroken />
        </div>
      </Suspense>

      <ReportDocument model={model} />
    </div>
  );
}
