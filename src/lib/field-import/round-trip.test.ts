import { describe, it, expect } from "vitest";
import { buildFieldTemplateWorkbook } from "./workbook";
import { readWorkbookGrids } from "./read-xlsx";
import { parseFieldWorkbook } from "./parse";
import { toRawInputs } from "./to-raw";
import { TEMPLATE_SHEETS } from "./template";
import { runTestCalc } from "@/lib/tests/run";

/**
 * ‏**ذهابٌ وعودة على الملفّ الحقيقيّ.**
 *
 * ‏كان في النظام نصفُ مستورد: قالبٌ يُنزَّل ومحوِّلٌ يقبل شبكةً مكتوبةً بيد — وبينهما فجوة
 * ‏لا شيء فيها يقرأ ملفَّ إكسل عائدًا من الموقع. فكان كلُّ اختبارٍ يقول «سليم» عن شكلٍ
 * ‏**نفترض** أنّ الملفّ عليه، لا عن الملفّ الذي يصل الفنيّ فعلًا.
 *
 * ‏هنا يُبنى المصنَّف بنفس الشيفرة التي تُنزّله، ويُكتب بايتاتٍ، ويُقرأ كما يُقرأ المرفوع.
 */

async function grids(fill?: (rows: (string | number | null)[][]) => (string | number | null)[][]) {
  const wb = buildFieldTemplateWorkbook();
  if (fill) {
    const sheet = TEMPLATE_SHEETS.find((s) => s.testKey === "field_density")!;
    const ws = wb.getWorksheet(sheet.titleAr)!;
    for (const row of fill(sheet.exampleRows.map((r) => [...r]))) ws.addRow(row);
  }
  const buf = await wb.xlsx.writeBuffer();
  return readWorkbookGrids(Buffer.from(buf));
}

describe("‏استيراد بيانات الحقل — من الملفّ المُنزَّل نفسه", () => {
  it("‏قالبٌ نُزِّل ولم يُعبَّأ يستورد **صفرًا** — صفُّ المثال قياسٌ لم يقع", async () => {
    const r = parseFieldWorkbook(await grids());
    expect(r.sheets, `استُوردت أوراق: ${r.sheets.map((s) => s.sheet.titleAr).join("، ")}`).toEqual([]);
    // ‏وورقةُ الشرح لا تُبلَّغ كورقةٍ مجهولة.
    expect(r.unrecognizedSheets).toEqual([]);
  });

  it("‏قراءةٌ واحدة مُضافة تُقرأ وتُحسب — والمثالُ يبقى متروكًا", async () => {
    const sheet = TEMPLATE_SHEETS.find((s) => s.testKey === "field_density")!;
    const parsed = parseFieldWorkbook(await grids((ex) => [ex[0].map((v, i) => (i === 0 ? "P-99" : v))]));
    expect(parsed.sheets).toHaveLength(1);
    const s = parsed.sheets[0];
    expect(s.sheet.testKey).toBe("field_density");
    expect(s.payload.rows).toHaveLength(1);
    expect(s.skippedExamples, "‏صفوفُ المثال الأصلية لم تُتخطَّ").toBe(sheet.exampleRows.length);
    expect(s.missingRequiredColumns).toEqual([]);

    // ‏كتلةُ «بيانات الكشف» تُقرأ بمفتاحها لا بموضعها.
    expect(s.payload.header.required_rc_percent).toBeDefined();

    const raw = toRawInputs(s.sheet, s.payload);
    const run = runTestCalc(s.sheet.testKey, raw);
    expect(run.ok, run.ok ? "" : run.error).toBe(true);
  });

  it("‏عمودٌ أُعيد ترتيبه أو تُرجم عنوانه العربيّ لا يكسر القراءة", async () => {
    const wb = buildFieldTemplateWorkbook();
    const sheet = TEMPLATE_SHEETS.find((s) => s.testKey === "field_density")!;
    const ws = wb.getWorksheet(sheet.titleAr)!;
    // ‏العنوان العربيّ فوق صفّ المفاتيح يُغيَّر بحرّية — القراءة على المفتاح الآليّ.
    let keyRowNo = 0;
    ws.eachRow((row, n) => {
      const first = row.getCell(1).value;
      if (typeof first === "string" && first === sheet.columns[0].key) keyRowNo = n;
    });
    expect(keyRowNo, "‏لم يُعثر على صفّ المفاتيح في الملفّ").toBeGreaterThan(0);
    ws.getRow(keyRowNo - 1).getCell(1).value = "TEST POINT (renamed by the lab)";
    ws.addRow(sheet.exampleRows[0].map((v, i) => (i === 0 ? "P-77" : v)));

    const buf = await wb.xlsx.writeBuffer();
    const parsed = parseFieldWorkbook(await readWorkbookGrids(Buffer.from(buf)));
    expect(parsed.sheets).toHaveLength(1);
    expect(parsed.sheets[0].payload.rows).toHaveLength(1);
  });

  it("‏ملفٌّ ليس قالبنا يُعلَن مجهولًا ولا يُستورد منه شيء", async () => {
    const r = parseFieldWorkbook([{ sheetName: "Sheet1", rows: [["اسم", "قيمة"], ["أ", 1]] }]);
    expect(r.sheets).toEqual([]);
    expect(r.unrecognizedSheets).toEqual(["Sheet1"]);
  });
});
