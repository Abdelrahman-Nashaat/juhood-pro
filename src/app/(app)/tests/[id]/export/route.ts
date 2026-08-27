import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { runTestCalc } from "@/lib/tests/run";
import { TIER_B_LABEL_AR } from "@/lib/tests/trust";
import { TEST_KEY_AR, EQUIPMENT_CATEGORY_AR, type TestKey } from "@/lib/types";
import { CAL_AT_DATE_AR, calibrationAtDate, type CalibrationRecord } from "@/lib/equipment";
import { exportErrorResponse } from "@/lib/export-error";

import { subjectCodeOnly } from "@/lib/tests/test-subject";
import { buildFormulaSheet } from "@/lib/tests/xlsx-formulas";
import { writeFormulaSheet } from "@/lib/tests/xlsx-formula-writer";
export const runtime = "nodejs";

const NAVY = "FF01122C";
const GOLD = "FFC9A24B";

/**
 * Per-test Excel archive. Recomputes results from raw_inputs (consistent with every other
 * official surface — never serializes the stored computed blob). Includes Tier-B fields for
 * the internal archive but labels them «تقديري — غير مُتحقَّق منه مستقلًّا» (not certified).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  if (!ctx) return exportErrorResponse(401, "انتهت الجلسة — سجّل الدخول ثم أعد المحاولة.");

  const supabase = await createClient();
  const { data: test } = await supabase
    .from("tests")
    .select("*, samples(code, sample_type), boreholes(code), service_requests(serial, title)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!test) return exportErrorResponse(404, "الاختبار غير موجود أو حُذف.");

  const sample = (test as typeof test & { samples: { code: string } | null }).samples;
  const req = (test as typeof test & { service_requests: { serial: string | null; title: string | null } | null }).service_requests;
  const run = runTestCalc(test.test_key, test.raw_inputs);

  const { data: eqLinks, error: eqErr } = await supabase
    .from("test_equipment")
    .select("equipment:equipment_id(code, name_ar, category, requires_calibration, calibrations(calibrated_at, due_at, certificate_no))")
    .eq("test_id", id);
  // A failed read here would print «لم تُربط أجهزة بعد» in an official archive — fail instead.
  if (eqErr) return exportErrorResponse(500, "تعذّر قراءة أجهزة الاختبار المرتبطة — أعد المحاولة.");

  const wb = new ExcelJS.Workbook();
  wb.creator = "Juhood Pro";
  const titleAr = TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key;

  // ---- Sheet 1: results + meta ----
  const ws = wb.addWorksheet("النتائج", { views: [{ rightToLeft: true }] });
  ws.columns = [{ width: 34 }, { width: 26 }, { width: 14 }, { width: 40 }];

  const titleRow = ws.addRow([`تقرير اختبار — ${titleAr}`]);
  titleRow.font = { bold: true, size: 14, color: { argb: NAVY } };
  ws.mergeCells(titleRow.number, 1, titleRow.number, 4);
  ws.addRow([test.standard ?? ""]).font = { italic: true, color: { argb: "FF666666" } };
  ws.addRow([]);

  const meta: [string, string][] = [
    ["رقم الطلب", req?.serial ?? "—"],
    ["رمز العينة", sample?.code ?? "—"],
    ["المواصفة", test.standard ?? "—"],
    ["الحالة", test.status === "approved" ? "معتمد" : "غير معتمد (مسودة)"],
    ["تاريخ التنفيذ", test.performed_date ?? "—"],
  ];
  for (const [k, v] of meta) {
    const r = ws.addRow([k, v]);
    r.getCell(1).font = { bold: true, color: { argb: NAVY } };
  }
  ws.addRow([]);

  const head = ws.addRow(["النتيجة", "القيمة", "الوحدة", "التصنيف / المصدر"]);
  head.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; });

  if (run.ok) {
    for (const f of run.result.fields) {
      const trustLabel = f.trust === "B" ? TIER_B_LABEL_AR : f.certified ? "معتمد (Tier A)" : "محسوب (Tier A)";
      const row = ws.addRow([f.labelAr, f.value ?? "—", f.unit ?? "", trustLabel]);
      if (f.trust === "B") row.getCell(4).font = { color: { argb: "FFB45309" } };
      if (f.certified) row.getCell(1).font = { bold: true, color: { argb: NAVY } };
    }
    if (run.result.passed != null) {
      const r = ws.addRow(["المطابقة للمواصفة", run.result.passed ? "مطابق ✓" : "غير مطابق ✗"]);
      r.getCell(2).font = { bold: true, color: { argb: run.result.passed ? "FF15803D" : "FFB91C1C" } };
    }
  } else {
    ws.addRow(["تعذّر حساب النتائج", run.error]);
  }

  // ---- Equipment-used traceability ----
  ws.addRow([]);
  const eqHead = ws.addRow(["الأجهزة المستخدمة (ISO 17025)"]);
  eqHead.font = { bold: true, color: { argb: GOLD } };
  const eqCols = ws.addRow(["الكود", "الجهاز", "الفئة", "حالة المعايرة"]);
  eqCols.eachCell((c) => { c.font = { bold: true, color: { argb: NAVY } }; });
  const links = eqLinks ?? [];
  if (links.length === 0) {
    ws.addRow(["—", "لم تُربط أجهزة بعد", "", ""]);
  } else {
    for (const l of links) {
      const eq = (l as { equipment: { code: string; name_ar: string; category: string; requires_calibration: boolean; calibrations: CalibrationRecord[] } | null }).equipment;
      if (!eq) continue;
      // At the test's performed date, not at export time.
      const at = calibrationAtDate(eq.requires_calibration, eq.calibrations ?? [], test.performed_date);
      ws.addRow([eq.code, eq.name_ar, EQUIPMENT_CATEGORY_AR[eq.category] ?? eq.category, CAL_AT_DATE_AR[at.status]]);
    }
  }

  /*
   * ---- ‏ورقة «الحسابات» — معادلات إكسل حيّة ----
   * ‏طلبُ م. حمزة نصًّا: «وفية نظام اكسل اقدر اشتغل المعادلات». وكان تصديرُنا قيمًا
   * ‏منسوخة لا تحسب شيئًا. تُبنى من نفس المُدخَلات الخام، ويُعيد إكسل حسابها بنفسه —
   * ‏ولذلك هي أيضًا شاهدٌ مستقلٌّ على محرّكنا (`scripts/cross-check-excel/run.mts`).
   */
  if (run.ok) {
    const formulaSheet = buildFormulaSheet(test.test_key, test.raw_inputs, run.result);
    if (formulaSheet) await writeFormulaSheet(wb, formulaSheet);
  }

  // ---- Sheet 2: raw inputs (JSON, for archival/audit) ----
  const wsRaw = wb.addWorksheet("البيانات الخام", { views: [{ rightToLeft: true }] });
  wsRaw.columns = [{ width: 30 }, { width: 60 }];
  wsRaw.addRow(["الحقل", "القيمة"]).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; });
  flatten(test.raw_inputs as Record<string, unknown>).forEach(([k, v]) => wsRaw.addRow([k, v]));

  const buf = await wb.xlsx.writeBuffer();
  /*
   * ‏كان الاسم يُبنى من رمز العيّنة وحده، فاختبارُ جسّة — ولا عيّنة له أصلًا — ينزل باسم
   * `JuhoodPro_spt_3752b271.xlsx`: شظيّةُ مُعرِّفٍ لا يعرفها إنسان. وهو العيبُ نفسه الذي
   * ‏أخفى نصفَ سجلّ المختبر عن البحث، في مخرجٍ آخر. الترتيب هو ترتيب `testSubject` نفسه.
   */
  const subjectCode = subjectCodeOnly(test as Parameters<typeof subjectCodeOnly>[0]);
  const fileName = `JuhoodPro_${test.test_key}_${subjectCode ?? id.slice(0, 8)}.xlsx`;
  return new NextResponse(Buffer.from(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}

/** Flatten nested raw inputs into key/value rows (arrays become indexed paths). */
function flatten(obj: unknown, prefix = ""): [string, string][] {
  if (obj == null) return prefix ? [[prefix, "—"]] : [];
  if (Array.isArray(obj)) return obj.flatMap((v, i) => flatten(v, `${prefix}[${i}]`));
  if (typeof obj === "object") {
    return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
      flatten(v, prefix ? `${prefix}.${k}` : k),
    );
  }
  return [[prefix, String(obj)]];
}
