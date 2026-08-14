import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { TIER_B_LABEL_AR } from "@/lib/tests/trust";
import { TEST_KEY_AR, EQUIPMENT_CATEGORY_AR, REPORT_TYPE_AR, type ReportType, type TestKey } from "@/lib/types";
import { CAL_AT_DATE_AR, calibrationAtDate, type CalibrationRecord } from "@/lib/equipment";
import { ReportContentSchema, blockTestIds } from "@/lib/reports/blocks";
import { makeTestResolver, type ReportTestSource } from "@/lib/reports/resolve";
import { exportErrorResponse } from "@/lib/export-error";

export const runtime = "nodejs";

const NAVY = "FF01122C";
const GOLD = "FFC9A24B";

/**
 * Multi-test XLSX archive for a report: a summary sheet + one sheet per linked test.
 * Every value is recomputed from raw_inputs (never the stored blob). Tier-B is labelled.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  if (!ctx) return exportErrorResponse(401, "انتهت الجلسة — سجّل الدخول ثم أعد المحاولة.");

  const supabase = await createClient();
  const { data: report } = await supabase.from("reports").select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!report) return exportErrorResponse(404, "التقرير غير موجود أو حُذف.");

  // A parse failure must fail the export — an empty-but-valid XLSX with HTTP 200 silently loses
  // the report's content while looking official.
  const parsed = ReportContentSchema.safeParse(report.content);
  if (!parsed.success) return exportErrorResponse(500, "تعذّر قراءة محتوى التقرير — افتح التقرير في المحرر وأعد حفظه ثم صدِّر مجددًا.");
  const content = parsed.data;
  const testIds = [...new Set(content.blocks.flatMap(blockTestIds))];

  const { data: tests, error: testsErr } = testIds.length
    ? await supabase.from("tests").select("id, test_key, standard, raw_inputs, performed_date, samples(code)").in("id", testIds)
    : { data: [], error: null };
  if (testsErr) return exportErrorResponse(500, "تعذّر قراءة نتائج الاختبارات المرتبطة — أعد المحاولة.");
  const { data: eqLinks } = testIds.length
    ? await supabase.from("test_equipment").select("test_id, equipment:equipment_id(code, name_ar, category, requires_calibration, calibrations(calibrated_at, due_at, certificate_no))").in("test_id", testIds)
    : { data: [] };

  const sources: ReportTestSource[] = (tests ?? []).map((t) => ({ id: t.id, test_key: t.test_key, raw_inputs: t.raw_inputs, standard: t.standard }));
  const resolve = makeTestResolver(sources);
  const codeOf = new Map((tests ?? []).map((t) => [t.id, (t as typeof t & { samples: { code: string } | null }).samples?.code ?? null]));
  // `ReportTestSource` carries only what the recompute needs, so the performed date rides in
  // its own map — reading it off `src` would silently be undefined and mark every instrument
  // "date unknown" in the export.
  const performedOf = new Map((tests ?? []).map((t) => [t.id, t.performed_date as string | null]));

  const wb = new ExcelJS.Workbook();
  wb.creator = "Juhood Pro";

  // ── Summary sheet ──
  const ws = wb.addWorksheet("الملخّص", { views: [{ rightToLeft: true }] });
  ws.columns = [{ width: 34 }, { width: 26 }, { width: 30 }, { width: 12 }];
  const t = ws.addRow([report.title]);
  t.font = { bold: true, size: 14, color: { argb: NAVY } };
  ws.mergeCells(t.number, 1, t.number, 4);
  ws.addRow([REPORT_TYPE_AR[report.report_type as ReportType] ?? "", report.serial ?? "مسودة"]).font = { italic: true, color: { argb: "FF666666" } };
  ws.addRow([]);
  const sHead = ws.addRow(["الاختبار", "المواصفة", "النتيجة الرئيسية", "المطابقة"]);
  sHead.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; });
  for (const src of sources) {
    const r = resolve(src.id);
    const meta = TEST_KEY_AR[src.test_key as TestKey] ?? src.test_key;
    if (!r.ok) { ws.addRow([meta, src.standard ?? "—", "تعذّر الحساب", "—"]); continue; }
    const head = r.result.fields.find((f) => f.certified && f.trust === "A") ?? r.result.fields[0];
    const headline = head ? `${head.labelAr}: ${head.value ?? "—"}${head.unit ? ` ${head.unit}` : ""}` : "—";
    const pass = r.result.passed == null ? "—" : r.result.passed ? "مطابق ✓" : "غير مطابق ✗";
    ws.addRow([meta, src.standard ?? "—", headline, pass]);
  }
  if (sources.length === 0) ws.addRow(["لا توجد اختبارات مرتبطة بهذا التقرير."]);

  // ── One sheet per test ──
  const usedNames = new Set<string>(["الملخّص"]);
  for (const src of sources) {
    const code = codeOf.get(src.id);
    let name = `${TEST_KEY_AR[src.test_key as TestKey] ?? src.test_key}${code ? ` ${code}` : ""}`.slice(0, 28);
    let n = 2; const base = name;
    while (usedNames.has(name)) name = `${base.slice(0, 25)} ${n++}`;
    usedNames.add(name);

    const sheet = wb.addWorksheet(name.replace(/[\\/*?:[\]]/g, "-"), { views: [{ rightToLeft: true }] });
    sheet.columns = [{ width: 34 }, { width: 22 }, { width: 12 }, { width: 34 }];
    const r = resolve(src.id);
    const hh = sheet.addRow(["النتيجة", "القيمة", "الوحدة", "التصنيف / المصدر"]);
    hh.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; });
    if (r.ok) {
      for (const f of r.result.fields) {
        const label = f.trust === "B" ? TIER_B_LABEL_AR : f.certified ? "معتمد (Tier A)" : "محسوب (Tier A)";
        const row = sheet.addRow([f.labelAr, f.value ?? "—", f.unit ?? "", label]);
        if (f.trust === "B") row.getCell(4).font = { color: { argb: "FFB45309" } };
      }
      if (r.result.passed != null) {
        const pr = sheet.addRow(["المطابقة", r.result.passed ? "مطابق ✓" : "غير مطابق ✗"]);
        pr.getCell(2).font = { bold: true, color: { argb: r.result.passed ? "FF15803D" : "FFB91C1C" } };
      }
    } else sheet.addRow(["تعذّر الحساب", r.error]);

    // equipment for this test
    const links = (eqLinks ?? []).filter((l) => l.test_id === src.id);
    if (links.length) {
      sheet.addRow([]);
      sheet.addRow(["الأجهزة المستخدمة"]).getCell(1).font = { bold: true, color: { argb: GOLD } };
      sheet.addRow(["الكود", "الجهاز", "الفئة", "المعايرة"]).eachCell((c) => { c.font = { bold: true, color: { argb: NAVY } }; });
      for (const l of links) {
        const eq = (l as { equipment: { code: string; name_ar: string; category: string; requires_calibration: boolean; calibrations: CalibrationRecord[] } | null }).equipment;
        if (!eq) continue;
        // At this test's performed date, not at export time.
        const at = calibrationAtDate(eq.requires_calibration, eq.calibrations ?? [], performedOf.get(src.id) ?? null);
        sheet.addRow([eq.code, eq.name_ar, EQUIPMENT_CATEGORY_AR[eq.category] ?? eq.category, CAL_AT_DATE_AR[at.status]]);
      }
    }
  }

  // Distribution traceability (spec §4: log who exported which report). Best-effort.
  try {
    await createAdminClient().from("audit_log").insert({
      actor_id: ctx.employee.id, action: "report_export_xlsx", entity_type: "reports", entity_id: id,
      summary: `تصدير Excel — ${report.serial ?? report.title}`,
    });
  } catch { /* ignore */ }

  const buf = await wb.xlsx.writeBuffer();
  const fileName = `JuhoodPro_${report.serial ?? id.slice(0, 8)}.xlsx`;
  return new NextResponse(Buffer.from(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
