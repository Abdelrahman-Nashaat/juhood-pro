import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildFieldTemplateWorkbook } from "./workbook";
import { readWorkbookGrids } from "./read-xlsx";
import { parseFieldWorkbook } from "./parse";
import { examplePayload, toRawInputs } from "./to-raw";
import { ATTERBERG_SHEET, CBR_SHEET, SIEVE_SHEET, TEMPLATE_SHEETS, type TemplateSheet } from "./template";
import { runTestCalc } from "@/lib/tests/run";

/**
 * ‏**المثالُ المطبوع في القالب يجب أن يُنتج الجواب المكتوب تحته.**
 *
 * ‏كلّ ورقةٍ تقول لمن يفتحها: «مصدرُ صفوف المثال: مسألةٌ منشورة جوابها كذا». وهذا
 * ‏**ادّعاءٌ يصل المختبر** ويُحاسب عليه — فيُختبَر كما تُختبَر أيّ صيغة. من عبّأ القالب
 * ‏بأرقام المثال وحسبه يخرج بالرقم المنشور نفسه، أو يسقط هذا الاختبار.
 *
 * ‏والأوراقُ الثلاث المضافة (تدرّج · أتربرغ · CBR) أمثلتُها مسائلُ مرجعية بعينها هي التي
 * ‏تُثبِت بها اختباراتُ الوحدات نفسها صحّةَ حسابها — فصار المثالُ في يد الفنيّ **تجربةً
 * ‏يتحقّق بها منّا**، لا زينةً في خانةٍ صفراء.
 */

/** ‏من صفوف المثال المطبوعة في الورقة إلى ناتج المحرّك — نفس طريق الاستيراد بلا ملفّ. */
function computeExample(sheet: TemplateSheet) {
  const run = runTestCalc(sheet.testKey, toRawInputs(sheet, examplePayload(sheet)));
  expect(run.ok, run.ok ? "" : `${sheet.titleAr}: ${run.error}`).toBe(true);
  if (!run.ok) throw new Error(run.error);
  return run.result;
}

describe("‏أمثلةُ القالب — الجوابُ المنشور يخرج من الأرقام المطبوعة", () => {
  it("‏التدرّج: مسألة Memphis ⇐ Cu = 2.94 · Cc = 1.21 · المار من 200 = 3.9٪", () => {
    const s = computeExample(SIEVE_SHEET).summary as Record<string, unknown>;
    expect(s.cu).toBe(2.94);
    expect(s.cc).toBe(1.21);
    expect(s.fines).toBe(3.9);
  });

  it("‏أتربرغ: مسألة D4318 ⇐ LL = 35 · PL = 22 · PI = 13", () => {
    const s = computeExample(ATTERBERG_SHEET).summary as Record<string, unknown>;
    expect(s.ll).toBe(35);
    expect(s.pl).toBe(22);
    expect(s.pi).toBe(13);
  });

  it("‏CBR: مسألة D1883 ⇐ 45.0٪ عند 0.1 بوصة · 40.0٪ عند 0.2 · انتفاخ 2.0٪", () => {
    const s = computeExample(CBR_SHEET).summary as Record<string, unknown>;
    expect(s.cbr_0_1).toBeCloseTo(45.0, 1);
    expect(s.cbr_0_2).toBeCloseTo(40.0, 1);
    expect(s.swell).toBe(2.0);
    // ‏حالةُ العيّنة واقعةٌ تُطبع على الكشف — والمثالُ يقول «نعم» فتصل `true` لا افتراضًا.
    expect(s.soaked).toBe(true);
  });

  it("‏كلُّ ورقةٍ تحمل مصدرَ مثالها مكتوبًا — ولا ورقةَ تدّعي مرجعًا بلا اسمه", () => {
    for (const sheet of TEMPLATE_SHEETS) {
      expect(sheet.exampleSource.trim().length, sheet.titleAr).toBeGreaterThan(20);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────

/** ‏يبني المصنَّف الحقيقيّ، يكتب صفوفًا في ورقةٍ بعينها، ثم يقرؤه كما يُقرأ المرفوع. */
async function uploadWith(
  titleAr: string,
  rows: (string | number | null)[][],
  mutate?: (ws: ExcelJS.Worksheet, wb: ExcelJS.Workbook) => void,
) {
  const wb = buildFieldTemplateWorkbook();
  const ws = wb.getWorksheet(titleAr)!;
  for (const r of rows) ws.addRow(r);
  mutate?.(ws, wb);
  return parseFieldWorkbook(await readWorkbookGrids(Buffer.from(await wb.xlsx.writeBuffer())));
}

describe("‏استيرادُ الأوراق الثلاث المضافة — من بايتات الملفّ المُنزَّل", () => {
  it("‏التدرّج: رصّةٌ كاملة تُقرأ وتُحسب، والمثالُ يبقى متروكًا", async () => {
    // ‏نفس أرقام Memphis بأسماء مناخل مكتوبةٍ بصيغةٍ أخرى — فليست صفَّ مثالٍ وتُستورد.
    const r = await uploadWith("التدرّج الحبيبي", [
      ["#4", 4.75, 28], ["#10", 2.0, 42], ["#20", 0.85, 48], ["#40", 0.425, 128],
      ["#60", 0.25, 221], ["#100", 0.15, 86], ["#200", 0.075, 40], ["القاع", 0, 24],
    ]);
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["sieve"]);
    const s = r.sheets[0];
    expect(s.payload.rows).toHaveLength(8);
    expect(s.skippedExamples).toBe(SIEVE_SHEET.exampleRows.length);
    const run = runTestCalc("sieve", toRawInputs(s.sheet, s.payload));
    expect(run.ok, run.ok ? "" : run.error).toBe(true);
    if (run.ok) expect((run.result.summary as Record<string, unknown>).cu).toBe(2.94);
  });

  it("‏أتربرغ: جدولٌ واحد يفرزه عمودُ نوع التجربة إلى مصفوفتين — ويقبل «سيولة» و«لدونة»", async () => {
    const r = await uploadWith("حدود أتربرغ", [
      ["سيولة", 15, 20.0, 61.7, 50.0],
      ["سيولة", 25, 20.0, 60.61, 50.0],
      ["سيولة", 35, 20.0, 59.9, 50.0],
      ["لدونة", null, 18.5, 45.34, 40.5],
      ["لدونة", null, 19.2, 47.26, 42.2],
    ]);
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["atterberg"]);
    const raw = toRawInputs(r.sheets[0].sheet, r.sheets[0].payload) as Record<string, unknown[]>;
    expect(raw.ll_trials).toHaveLength(3);
    expect(raw.pl_trials).toHaveLength(2);
    // ‏العمودُ الفارز وسمٌ للصفّ لا قراءةٌ فيه — لا يدخل المدخلات الخام.
    expect(Object.keys(raw.ll_trials[0] as object)).not.toContain("trial");
    const run = runTestCalc("atterberg", raw);
    expect(run.ok, run.ok ? "" : run.error).toBe(true);
    if (run.ok) expect((run.result.summary as Record<string, unknown>).pi).toBe(13);
  });

  it("‏أتربرغ: صفٌّ بنوع تجربةٍ مجهول لا يُلحق بتجربةٍ تخمينًا — يُعدّ ويُقال", async () => {
    const r = await uploadWith("حدود أتربرغ", [
      ["سيولة", 25, 20.0, 60.61, 50.0],
      ["؟؟", 25, 20.0, 60.61, 50.0],
    ]);
    expect(r.sheets[0].unroutedRows).toBe(1);
    expect(r.sheets[0].payload.rows).toHaveLength(1);
  });

  it("‏CBR: قراءةُ الحلقة تُحوَّل بمعاملها فيخرج نفس الجواب المنشور — 45.0٪", async () => {
    const r = await uploadWith(
      "نسبة تحمّل كاليفورنيا (CBR)",
      [[0, null, 0], [2.54, null, 120.0722], [5.08, null, 160.0964]],
      // ‏معاملُ الحلقة يُكتب في «بيانات الكشف»: 0.05 ك.ن لكل تدريجة.
      (ws) => { setHeaderValue(ws, "ring_factor_kN_per_div", 0.05); },
    );
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["cbr"]);
    const run = runTestCalc("cbr", toRawInputs(r.sheets[0].sheet, r.sheets[0].payload));
    expect(run.ok, run.ok ? "" : run.error).toBe(true);
    if (run.ok) expect((run.result.summary as Record<string, unknown>).cbr_0_1).toBeCloseTo(45.0, 1);
  });

  /*
   * ‏«مغمورة؟» خانةٌ فراغُها **يُطبَع واقعةً**: `false` تخرج على الكشف «UNSOAKED / غير
   * ‏مغمورة». فخانةٌ نُسيت في ورقةِ عيّنةٍ مغمورةٍ تُصدِر وثيقةً تقول ما لم يقع.
   */
  it("‏CBR: «مغمورة؟» فارغةً ⇐ تُرفَض الورقة ويُسأل عنها بالاسم", async () => {
    const r = await uploadWith(
      "نسبة تحمّل كاليفورنيا (CBR)",
      // ‏قيمٌ غيرُ قيم المثال عمدًا: صفُّ المثال لا يُستورد، فلو كُتب لسقط الاختبار صامتًا.
      [[0, 0, null], [2.54, 6.5, null], [5.08, 8.5, null]],
      (ws) => { setHeaderValue(ws, "soaked", null); },
    );
    expect(r.sheets[0].unansweredHeaderFields).toEqual(["مغمورة؟"]);
  });

  /*
   * ‏أعمدةُ العلبة الثلاثة تتكرّر في الرطوبة وبروكتور وأتربرغ. وكان يُؤخذ **أوّل** قالبٍ
   * ‏يقرأ الورقة، فورقةُ أتربرغ أعاد الفنيّ تسميتها تُقرأ **رطوبةً** ويُنشأ لها فحصٌ من
   * ‏نوعٍ آخر بلا خطأ ولا إنذار. صار الترجيحُ بعدد الأعمدة المتطابقة.
   */
  it("‏ورقةُ أتربرغ أُعيدت تسميتها لا تُقرأ رطوبةً — الترجيحُ بعدد الأعمدة", async () => {
    const r = await uploadWith(
      "حدود أتربرغ",
      [["LL", 24, 20.0, 60.5, 50.0], ["PL", null, 18.0, 45.0, 40.0]],
      (ws) => { ws.name = "Atterberg (renamed by the lab)"; },
    );
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["atterberg"]);
  });

  it("‏ورقةُ رطوبةٍ أُعيدت تسميتها تبقى رطوبةً — الترجيحُ لا يقلب الأصل", async () => {
    const r = await uploadWith(
      "محتوى الرطوبة",
      [["C-9", 30.0, 130.0, 126.0]],
      (ws) => { ws.name = "Moisture (renamed)"; },
    );
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["moisture"]);
  });
});

/** ‏كتابةُ قيمةٍ في كتلة «بيانات الكشف»: المفتاحُ في العمود الثالث والقيمةُ في الثاني. */
function setHeaderValue(ws: ExcelJS.Worksheet, key: string, value: string | number | null) {
  let found = false;
  ws.eachRow((row) => {
    if (String(row.getCell(3).value ?? "").trim() === key) { row.getCell(2).value = value; found = true; }
  });
  expect(found, `‏لم يُعثر على مفتاح «${key}» في كتلة بيانات الكشف`).toBe(true);
}
