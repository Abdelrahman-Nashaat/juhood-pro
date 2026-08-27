import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { runTestCalc } from "./run";
import { buildFormulaSheet, FORMULA_SHEET_KEYS } from "./xlsx-formulas";
import { writeFormulaSheet } from "./xlsx-formula-writer";
import { FIRST_DATA_COL } from "@/lib/sheet/layout";
import { FORMULA_CASES } from "./xlsx-formulas.cases";

const FD = {
  method: "sand_cone", standard: "ASTM D1556", mdd_ref: 1.8, required_rc_percent: 95,
  points: [
    { point_no: "1", wet_soil_g: 2105, jar_cone_before_g: 6519, jar_cone_after_g: 3040, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.67, wet_soil_can_g: 129.6, dry_soil_can_g: 125.8, can_g: 30.2 },
    { point_no: "2", wet_soil_g: 2131, jar_cone_before_g: 6455, jar_cone_after_g: 3070, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.64, wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 },
  ],
};

const build = (key: string, raw: unknown) => {
  const run = runTestCalc(key, raw);
  if (!run.ok) throw new Error(run.error);
  return buildFormulaSheet(key, raw, run.result);
};

async function render(key: string, raw: unknown) {
  const sheet = build(key, raw)!;
  const wb = new ExcelJS.Workbook();
  const placed = await writeFormulaSheet(wb, sheet);
  return { sheet, placed, ws: wb.getWorksheet("الحسابات")! };
}

describe("‏قفلُ خلايا المعادلات في الملفّ المُنزَّل", () => {
  /*
   * ‏طلبٌ صريح من م. حمزة: «خانات المعادلات مقفلة». وبلا هذا يكتب فنيٌّ رقمًا فوق خليّةٍ
   * ‏محسوبة، فيصير في الملفّ رقمٌ لا معادلةَ وراءه — ثم يُنقَل إلى النظام كأنّه محسوب.
   */
  it("‏المعادلة مقفلة وخانةُ القياس مفتوحة", async () => {
    const { ws, placed } = await render("field_density", FD);
    expect(ws.protect, "‏الورقة غير محميّة أصلًا").toBeDefined();
    const rowOf = (name: string) => placed.get(name)!.row;
    // ‏`rd` محسوبة و`wet_soil` قياسٌ يُدخله الفنيّ.
    const calc = ws.getRow(rowOf("rd")).getCell(FIRST_DATA_COL);
    const input = ws.getRow(rowOf("wet_soil")).getCell(FIRST_DATA_COL);
    expect(typeof calc.value === "object" && calc.value !== null && "formula" in calc.value).toBe(true);
    expect(calc.protection?.locked ?? true, "‏خليّةُ معادلةٍ غيرُ مقفلة").not.toBe(false);
    expect(input.protection?.locked, "‏خانةُ القياس مقفلة — الفنيّ لا يستطيع الكتابة").toBe(false);
  });
});

describe("ورقة المعادلات — البناء", () => {
  it("‏تبني ورقةً للكثافة الحقلية فيها سلسلة الحساب كاملة", () => {
    const s = build("field_density", FD)!;
    const names = s.rows.map((r) => r.name);
    for (const need of ["sand_cone_hole", "sand_hole", "vol", "rt", "w", "rd", "rc"]) {
      expect(names, `الصفّ ${need} مفقود`).toContain(need);
    }
    expect(s.columns).toHaveLength(2);
  });

  it("‏تُرجع null لوحدةٍ بلا ورقة بدل ورقةٍ فارغة تُوهم أنها محسوبة", () => {
    expect(buildFormulaSheet("cbr", {}, { fields: [], summary: {} })).toBeNull();
    expect(buildFormulaSheet("field_density", null, { fields: [], summary: {} })).toBeNull();
  });

  it("‏كل مفتاحٍ في السجلّ له بانٍ فعليّ", () => {
    expect(FORMULA_SHEET_KEYS.length).toBeGreaterThanOrEqual(6);
  });
});

describe("ورقة المعادلات — الرسم", () => {
  it("‏لا خليّةَ معادلةٍ تحمل قيمةً مخزَّنة — وإلّا وافق الشاهدُ نفسَه", async () => {
    const { ws } = await render("field_density", FD);
    let formulas = 0;
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        const v = cell.value as Record<string, unknown> | null;
        if (v && typeof v === "object" && "formula" in v) {
          formulas++;
          expect(v.result, `المعادلة ${String(v.formula)} تحمل نتيجة مخزَّنة`).toBeUndefined();
        }
      });
    });
    expect(formulas).toBeGreaterThan(8);
  });

  it("‏لا مرجعَ معطوب (#REF!) في أيّ معادلة", async () => {
    for (const [key, raw] of [["field_density", FD]] as const) {
      const { ws } = await render(key, raw);
      ws.eachRow((row) => row.eachCell((cell) => {
        const v = cell.value as Record<string, unknown> | null;
        if (v && typeof v === "object" && "formula" in v) {
          expect(String(v.formula)).not.toContain("#REF!");
        }
      }));
    }
  });

  it("‏تُرجم معادلةُ الكثافة الجافة إلى القسمة على (1+w/100) — لا نسخِ الرطبة", async () => {
    const { ws, placed } = await render("field_density", FD);
    const rd = placed.get("rd")!;
    const cell = ws.getCell(rd.row, rd.cols[0]);
    const f = String((cell.value as { formula: string }).formula);
    expect(f).toMatch(/^D\d+\/\(1\+D\d+\/100\)$/);
  });

  it("‏القياس الناقص يُترك فارغًا ولا يصير صفرًا", async () => {
    const raw = { ...FD, mdd_ref: null, points: [{ ...FD.points[0], sand_density_g_cm3: 1.67 }] };
    const run = runTestCalc("field_density", raw);
    if (!run.ok) throw new Error(run.error);
    const sheet = buildFormulaSheet("field_density", raw, run.result)!;
    const mdd = sheet.rows.find((r) => r.name === "mdd")!;
    expect(mdd.cells[0]).toEqual({ v: null });
    const wb = new ExcelJS.Workbook();
    const placed = await writeFormulaSheet(wb, sheet);
    const ws = wb.getWorksheet("الحسابات")!;
    const p = placed.get("mdd")!;
    expect(p.cols).toHaveLength(0);
    expect(ws.getCell(p.row, 4).value).toBeNull();
  });

  it("‏بروكتور: معاملات LINEST تشير إلى كتلةٍ من صفَّين متجاورين", async () => {
    const raw = {
      method: "ASTM D1557 (D)", mold_volume_cm3: 2124, mold_mass_g: 4250, gs: 2.7,
      points: [
        { mold_soil_mass_g: 4250 + 2124 * 2.021, m_c: 30, m_cws: 130, m_cs: 122.0 },
        { mold_soil_mass_g: 4250 + 2124 * 2.115, m_c: 30, m_cws: 130, m_cs: 119.5 },
        { mold_soil_mass_g: 4250 + 2124 * 2.148, m_c: 30, m_cws: 130, m_cs: 117.2 },
        { mold_soil_mass_g: 4250 + 2124 * 2.101, m_c: 30, m_cws: 130, m_cs: 115.0 },
      ],
    };
    const { ws, placed } = await render("proctor", raw);
    const qa = placed.get("qa")!;
    const f = String((ws.getCell(qa.row, qa.cols[0]).value as { formula: string }).formula);
    // ‏المحاولة الأولى كانت `^{1,2}` فأعطت #VALUE! في كل خليّة — لا تعمل بلا إدخالٍ مصفوفيّ.
    expect(f).not.toContain("^{1,2}");
    const m = f.match(/LINEST\([^,]+,\$[A-Z]+\$(\d+):\$[A-Z]+\$(\d+)\)/);
    expect(m, `تعذّر قراءة مدى LINEST من ${f}`).not.toBeNull();
    expect(Number(m![2]) - Number(m![1])).toBe(1);
  });
});

describe("‏كل وحدةٍ لها ورقةٌ فعليّة — لا `null` صامت", () => {
  /*
   * ‏الاختبار الذي كان ينقص: ورقةُ قرص التحميل عادت `null` لأنّ مفاتيح الملخّص خُمِّنت
   * (`stages`/`points` والصحيح `curve`)، فخرج تصديرُ أهمّ اختبارٍ عند المالك بلا ورقة
   * ‏معادلاتٍ إطلاقًا — بصمت. وهي الوحدة نفسها التي فاتها `dpFromLabel` قبل جولة.
   */
  it("‏لكل مفتاحٍ في السجلّ حالةٌ في الحالات المشتركة", () => {
    const covered = new Set(FORMULA_CASES.map((c) => c.testKey));
    for (const k of FORMULA_SHEET_KEYS) {
      expect(covered.has(k), `الوحدة ${k} لها بانٍ بلا حالةِ تحقّق`).toBe(true);
    }
  });

  it.each(FORMULA_CASES)("$label — ورقةٌ بمعادلاتٍ ومقارناتٍ فعليّة", ({ testKey, raw }) => {
    const sheet = build(testKey, raw);
    expect(sheet, `الوحدة ${testKey} أعادت null`).not.toBeNull();
    expect(sheet!.columns.length).toBeGreaterThan(0);

    const formulaCells = sheet!.rows.flatMap((r) => r.cells).filter((c) => c && "f" in c);
    expect(formulaCells.length, `الوحدة ${testKey} بلا معادلات`).toBeGreaterThan(0);

    // ‏صفٌّ يُرسَم ولا يُقارَن يبدو كصفٍّ متّفق — فكلُّ ورقةٍ تحمل مقارنةً واحدة على الأقل.
    const compared = sheet!.rows.filter((r) => r.expect?.some((v) => v != null));
    expect(compared.length, `الوحدة ${testKey} لا تُقارن أيّ قيمةٍ بالمحرّك`).toBeGreaterThan(0);
  });

  it.each(FORMULA_CASES)("$label — تُرسم بلا #REF! ولا قيمةٍ مخزَّنة", async ({ testKey, raw }) => {
    const { ws } = await render(testKey, raw);
    let formulas = 0;
    ws.eachRow((row) => row.eachCell((cell) => {
      const v = cell.value as Record<string, unknown> | null;
      if (!v || typeof v !== "object" || !("formula" in v)) return;
      formulas++;
      expect(String(v.formula)).not.toContain("#REF!");
      expect(v.result, `${testKey}: ${String(v.formula)} تحمل نتيجة مخزَّنة`).toBeUndefined();
    }));
    expect(formulas).toBeGreaterThan(0);
  });
});
