import { NextResponse } from "next/server";
import HTMLtoDOCX from "@turbodocx/html-to-docx";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { isLabTooling } from "@/lib/cert/scan-agents.mts";
import { calibrationAtDate, type CalibrationRecord } from "@/lib/equipment";
import { qrDataUrl, barcodeDataUrl } from "@/lib/cert/qr";
import type { AppRole, CompanySettings } from "@/lib/types";
import { ReportContentSchema, blockTestIds, type Block } from "@/lib/reports/blocks";
import { accreditationClaim } from "@/lib/company/accreditation";
import { makeTestResolver, type ReportTestSource } from "@/lib/reports/resolve";
import { resolveDisplayParty } from "@/lib/reports/party";
import { reportToHtml, type ExportEq, type ExportModel } from "@/lib/reports/report-html";
import { fixDocxRtlTables } from "@/lib/reports/docx-postprocess";
import { exportErrorResponse } from "@/lib/export-error";

export const runtime = "nodejs";

type EqRow = { test_id: string; equipment: { code: string; name_ar: string; category: string; requires_calibration: boolean; calibrations: CalibrationRecord[] } | null };

  /*
   * ‏**وسمُ أدوات المراجعة الآلية.** سبعةُ صفوف «تصدير PDF» ظهرت في «آخر الأنشطة» على
   * ‏لوحة المالك خلال ساعتين — كلُّها من سكربتات مراجعتي أنا. وهذا بعينه ما وقع في
   * ‏سجلّ المسح (`scan-agents`): أداتي تلوّث العدّاد الذي بنيتُه.
   *
   * ‏والصفُّ **يُكتب كاملًا** — التدقيق لا يُنقَص — لكنّه يُوسَم في `after` فيُستثنى من
   * ‏موجز اللوحة وحدَه. وصفحةُ التدقيق تعرضه كما هو.
   */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  if (!ctx) return exportErrorResponse(401, "انتهت الجلسة — سجّل الدخول ثم أعد المحاولة.");

  const supabase = await createClient();
  const { data: report } = await supabase.from("reports").select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!report) return exportErrorResponse(404, "التقرير غير موجود أو حُذف.");

  // A parse failure must fail the export — an empty-but-valid DOCX with HTTP 200 silently loses
  // the report's content while looking official.
  const parsed = ReportContentSchema.safeParse(report.content);
  if (!parsed.success) return exportErrorResponse(500, "تعذّر قراءة محتوى التقرير — افتح التقرير في المحرر وأعد حفظه ثم صدِّر مجددًا.");
  const content = parsed.data;
  const testIds = [...new Set(content.blocks.flatMap(blockTestIds))];

  // ‏نفسُ اشتقاق صفحة التقرير — دالّةٌ واحدة، فلا يحمل Word اسمًا ولا تحمله الشاشة.
  const party = await resolveDisplayParty(supabase, report, testIds);

  const [{ data: company }, { data: client }, { data: project }, { data: request }, { data: tests, error: testsErr }, { data: eqLinks }] = await Promise.all([
    supabase.from("company_settings").select("*").maybeSingle(),
    party.clientId ? supabase.from("clients").select("name_ar").eq("id", party.clientId).maybeSingle() : Promise.resolve({ data: null }),
    party.projectId ? supabase.from("projects").select("name_ar").eq("id", party.projectId).maybeSingle() : Promise.resolve({ data: null }),
    report.request_id ? supabase.from("service_requests").select("serial").eq("id", report.request_id).maybeSingle() : Promise.resolve({ data: null }),
    testIds.length ? supabase.from("tests").select("id, test_key, standard, raw_inputs, performed_date").in("id", testIds) : Promise.resolve({ data: [], error: null }),
    testIds.length ? supabase.from("test_equipment").select("test_id, equipment:equipment_id(code, name_ar, category, requires_calibration, calibrations(calibrated_at, due_at, certificate_no))").in("test_id", testIds) : Promise.resolve({ data: [] }),
  ]);

  if (testsErr) return exportErrorResponse(500, "تعذّر قراءة نتائج الاختبارات المرتبطة — أعد المحاولة.");

  const { data: scopeRows } = await supabase.from("accredited_scope").select("test_key, standard, valid_from, valid_to");

  const sources: ReportTestSource[] = (tests ?? []).map((t) => ({ id: t.id, test_key: t.test_key, raw_inputs: t.raw_inputs, standard: t.standard }));
  const resolveTest = makeTestResolver(sources);
  const testMeta = new Map(sources.map((s) => [s.id, { test_key: s.test_key, standard: s.standard ?? null }]));

  // Calibration verdict at each test's own performed date - see reports/[id]/page.tsx.
  const performedByTest = new Map((tests ?? []).map((t) => [t.id, t.performed_date as string | null]));
  const equipmentByTest = new Map<string, ExportEq[]>();
  for (const l of (eqLinks ?? []) as EqRow[]) {
    const eq = l.equipment; if (!eq) continue;
    const at = calibrationAtDate(eq.requires_calibration, eq.calibrations ?? [], performedByTest.get(l.test_id) ?? null);
    const arr = equipmentByTest.get(l.test_id) ?? [];
    arr.push({ code: eq.code, name_ar: eq.name_ar, category: eq.category, status: at.status, due_at: at.covering?.due_at ?? null });
    equipmentByTest.set(l.test_id, arr);
  }

  const actorIds = [report.performed_by, report.reviewed_by, report.approved_by].filter(Boolean) as string[];
  const { data: actorRows } = actorIds.length
    ? await supabase.from("employees").select("id, full_name, role").in("id", actorIds)
    : { data: [] as { id: string; full_name: string; role: AppRole }[] };
  const nameOf = (uid: string | null) => actorRows?.find((a) => a.id === uid)?.full_name ?? null;

  // Certificate → QR + barcode data-URIs
  const { data: cert } = await supabase.from("certificates").select("cert_number, verify_token").eq("subject_type", "report").eq("subject_id", id).eq("status", "valid").order("issued_at", { ascending: false }).limit(1).maybeSingle();
  // ‏الـQR يحمل الرمز المبهم، والباركود يبقى الرقم المتسلسل (معرّف أرشفة لا بوابة تحقّق).
  const certModel = cert?.cert_number && cert.verify_token ? { cert_number: cert.cert_number, verify_token: cert.verify_token, qr: await qrDataUrl(cert.verify_token, 120), barcode: await barcodeDataUrl(cert.cert_number) } : null;

  // Image blocks → data-URIs (embedded so Word is self-contained)
  const imageDataUris = new Map<string, string>();
  const imgPaths = content.blocks.filter((b): b is Extract<Block, { type: "image" }> => b.type === "image").map((b) => b.path).filter(Boolean);
  for (const p of imgPaths) {
    const { data: blob } = await supabase.storage.from("report-assets").download(p);
    if (blob) {
      const b64 = Buffer.from(await blob.arrayBuffer()).toString("base64");
      const mime = p.endsWith(".png") ? "image/png" : p.endsWith(".webp") ? "image/webp" : p.endsWith(".gif") ? "image/gif" : "image/jpeg";
      imageDataUris.set(p, `data:${mime};base64,${b64}`);
    }
  }

  const model: ExportModel = {
    report, content,
    company: (company ?? {}) as Partial<CompanySettings>,
    clientName: (client as { name_ar?: string } | null)?.name_ar ?? null,
    projectName: (project as { name_ar?: string } | null)?.name_ar ?? null,
    requestSerial: (request as { serial?: string } | null)?.serial ?? party.requestSerial,
    actors: { performed: nameOf(report.performed_by), reviewed: nameOf(report.reviewed_by), approved: nameOf(report.approved_by) },
    resolveTest, testMeta, equipmentByTest, imageDataUris, cert: certModel,
    // ‏نفس القرار الذي تعرضه النسخة المطبوعة — من الدالّة نفسها، لا من نسخةٍ منها.
    claim: accreditationClaim(
      (company ?? {}) as Partial<CompanySettings>,
      scopeRows ?? [],
      (tests ?? []).map((t) => ({ testKey: t.test_key as string, atDate: t.performed_date as string | null })),
      report.approved_at ?? report.created_at,
    ),
  };

  const { body, header, footer } = reportToHtml(model);
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>body{font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl}table{width:100%}</style></head><body dir="rtl">${body}</body></html>`;

  const out = await HTMLtoDOCX(html, header, {
    orientation: "portrait",
    direction: "rtl",
    title: report.title,
    header: true,
    footer: true,
    pageNumber: true,
    margins: { top: 720, right: 720, bottom: 720, left: 720 },
  }, footer);

  const raw = Buffer.isBuffer(out)
    ? out
    : out instanceof ArrayBuffer
      ? Buffer.from(out)
      : Buffer.from(await (out as Blob).arrayBuffer());
  // turbodocx omits table-level w:bidiVisual → inject it so Arabic table columns lay out RTL.
  const buf = await fixDocxRtlTables(raw);

  // Distribution traceability (spec §4: log who exported which report). Best-effort —
  // the download must not fail on an audit hiccup; audit_log accepts service-role writes only.
  try {
    await createAdminClient().from("audit_log").insert({
      actor_id: ctx.employee.id, action: "report_export_docx", entity_type: "reports", entity_id: id,
      summary: `تصدير Word — ${report.serial ?? report.title}`,
      after: isLabTooling(req.headers.get("user-agent")) ? { tooling: true } : null,
    });
  } catch { /* ignore */ }

  const fileName = `JuhoodPro_${report.serial ?? id.slice(0, 8)}.docx`;
  return new NextResponse(buf as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
