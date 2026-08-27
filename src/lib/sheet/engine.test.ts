import { describe, it, expect } from "vitest";
import { evaluateFormula, parseA1, numToCol, colToNum } from "./engine";
import { evaluateSheet } from "./evaluate";
import { layoutFormulaSheet } from "./layout";
import { runTestCalc } from "@/lib/tests/run";
import { buildFormulaSheet, FORMULA_SHEET_KEYS } from "@/lib/tests/xlsx-formulas";
import { FORMULA_CASES } from "@/lib/tests/xlsx-formulas.cases";

/**
 * ‏**محرّك الجدول الحيّ.**
 *
 * ‏الأرقام المتوقَّعة هنا ليست من محرّكنا: كلُّ حالةٍ حُسبت يدويًّا أو هي ناتجٌ معروفٌ
 * ‏لدالّة إكسل. والاختبارُ الأخير يقارن المحرّك بمحرّك الحساب على **بيانات حقيقية**،
 * ‏وهي نفسها التي أعاد Microsoft Excel وLibreOffice حسابها في `cross-check:excel`.
 */

const grid = (cells: Record<string, number | string>) => (addr: string) => {
  const k = addr.replace(/\$/g, "").toUpperCase();
  return k in cells ? cells[k] : null;
};

const num = (f: string, cells: Record<string, number | string> = {}) =>
  evaluateFormula(f, grid(cells)).value;

describe("مراجع A1", () => {
  it("‏تحويل الأعمدة ذهابًا وإيابًا", () => {
    for (const [i, s] of [[1, "A"], [26, "Z"], [27, "AA"], [52, "AZ"], [703, "AAA"]] as [number, string][]) {
      expect(numToCol(i)).toBe(s);
      expect(colToNum(s)).toBe(i);
    }
  });
  it("‏تقرأ المرجع المثبَّت كالنسبيّ", () => {
    expect(parseA1("$D$7")).toEqual({ col: 4, row: 7 });
    expect(parseA1("D7")).toEqual({ col: 4, row: 7 });
    expect(parseA1("سين7")).toBeNull();
  });
});

describe("الحساب والأولويّات", () => {
  it.each([
    ["1+2*3", 7],
    ["(1+2)*3", 9],
    ["2^3^2", 512],          // ‏^ يمينيّ التجميع كما في إكسل
    ["-3^2", 9],             // ‏السالبُ أُحاديٌّ يسبق الأس في إكسل: (-3)^2
    ["10%", 0.1],
    ["50%*4", 2],
    ["1/4", 0.25],
  ])("%s = %s", (f, want) => expect(num(f)).toBeCloseTo(want as number, 10));

  it("‏القسمة على صفر خطأٌ معلن لا صفرٌ صامت", () => {
    expect(evaluateFormula("1/0", grid({})).error).toBe("#DIV/0!");
  });

  it("‏الخليّة الفارغة صفرٌ في الحساب — كما في إكسل", () => {
    expect(num("D5+1", {})).toBe(1);
  });
});

describe("الدوالّ", () => {
  const c = { D5: 10, E5: 20, F5: 30, D6: 1, E6: 2, F6: 3 };
  it.each([
    ["SUM(D5:F5)", 60],
    ["AVERAGE(D5:F5)", 20],
    ["MIN(D5:F5)", 10],
    ["MAX(D5:F5)", 30],
    ["COUNT(D5:F5)", 3],
    ["ROUND(2.345,2)", 2.35],
    ["ROUND(-2.345,2)", -2.35],   // ‏النصفُ بعيدًا عن الصفر، لا نحو الأعلى
    ["LOG10(1000)", 3],
    ["ABS(-4)", 4],
    ["SQRT(9)", 3],
    ["IF(D5>5,1,2)", 1],
    ["IF(D5>50,1,2)", 2],
    ["INDEX(D5:F5,2)", 20],
    ["MATCH(20,D5:F5,0)", 2],
    ["MATCH(25,D5:F5,1)", 2],     // ‏أكبرُ قيمةٍ ≤ الهدف
    ["OFFSET(D5,0,1)", 20],
    ["SLOPE(D5:F5,D6:F6)", 10],
    ["INTERCEPT(D5:F5,D6:F6)", 0],
    ["FORECAST(4,D5:F5,D6:F6)", 40],
  ])("%s = %s", (f, want) => expect(num(f, c)).toBeCloseTo(want as number, 8));

  it("‏IF لا يُقيّم الفرع غير المسلوك — وإلّا انفجرت قسمةٌ على صفر لا تُسلَك", () => {
    const r = evaluateFormula("IF(D5=0,1/D5,99)", grid({ D5: 5 }));
    expect(r.error).toBeNull();
    expect(r.value).toBe(99);
  });

  it("‏دالّةٌ مجهولة خطأٌ معلن لا نتيجةٌ مختلَقة", () => {
    expect(evaluateFormula("FOO(1)", grid({})).error).toBe("#NAME?");
  });

  it("LINEST ‏بمتغيّرين تُعيد المعاملات بترتيب إكسل (المعكوس)", () => {
    // y = 2x² + 3x + 5  ⇒  إكسل يُعيد [2, 3, 5]
    const cells: Record<string, number> = {};
    [1, 2, 3, 4, 5].forEach((x, i) => {
      const col = String.fromCharCode(68 + i);
      cells[`${col}9`] = 2 * x * x + 3 * x + 5;  // y
      cells[`${col}10`] = x;                      // x
      cells[`${col}11`] = x * x;                  // x²
    });
    const g = grid(cells);
    expect(evaluateFormula("INDEX(LINEST(D9:H9,$D$10:$H$11),1,1)", g).value).toBeCloseTo(2, 6);
    expect(evaluateFormula("INDEX(LINEST(D9:H9,$D$10:$H$11),1,2)", g).value).toBeCloseTo(3, 6);
    expect(evaluateFormula("INDEX(LINEST(D9:H9,$D$10:$H$11),1,3)", g).value).toBeCloseTo(5, 6);
  });
});

describe("تقييم الورقة كاملة", () => {
  it("‏يحلّ سلسلة الاعتماد بأيّ ترتيبٍ كُتبت به الصفوف", () => {
    const ev = evaluateSheet({
      key: "t", titleAr: "اختبار", columns: ["1"],
      rows: [
        { name: "c", labelAr: "ج", cells: [{ f: "{b}*2" }] },   // ‏يعتمد على b الذي يليه
        { name: "b", labelAr: "ب", cells: [{ f: "{a}+1" }] },
        { name: "a", labelAr: "أ", cells: [{ v: 5 }] },
      ],
    });
    const c = ev.rows.find((r) => r.kind === "data" && r.name === "c");
    expect(c?.kind === "data" && c.cells[0]?.value).toBe(12);
  });

  it("‏الدائرة تُعلَن `#CIRC!` ولا تُترك فراغًا يُشبه القياس الناقص", () => {
    const ev = evaluateSheet({
      key: "t", titleAr: "اختبار", columns: ["1"],
      rows: [
        { name: "a", labelAr: "أ", cells: [{ f: "{b}+1" }] },
        { name: "b", labelAr: "ب", cells: [{ f: "{a}+1" }] },
      ],
    });
    const errs = [...ev.byAddr.values()].filter((c) => c.error === "#CIRC!");
    expect(errs.length).toBeGreaterThan(0);
  });

  it("‏تعديلُ قياسٍ يُعيد الحساب — وهو جوهر «اشتغل المعادلات»", () => {
    const sheet = {
      key: "t", titleAr: "اختبار", columns: ["1"],
      rows: [
        { name: "w", labelAr: "وزن", cells: [{ v: 100 }] },
        { name: "d", labelAr: "ضِعف", cells: [{ f: "{w}*2" }] },
      ],
    };
    const g = layoutFormulaSheet(sheet);
    const before = evaluateSheet(sheet);
    const wAddr = [...before.byAddr.values()].find((c) => c.kind === "input")!.addr;
    const after = evaluateSheet(sheet, { [wAddr]: 250 });
    const d = (s: typeof after) => {
      const r = s.rows.find((x) => x.kind === "data" && x.name === "d");
      return r?.kind === "data" ? r.cells[0]?.value : null;
    };
    expect(g.placed.get("w")).toBeDefined();
    expect(d(before)).toBe(200);
    expect(d(after)).toBe(500);
  });
});

/**
 * ‏**الحُكم الحقيقيّ.** المحرّك يُقارَن بمحرّك الحساب على البيانات نفسها التي أعاد
 * Microsoft Excel وLibreOffice حسابها في `npm run cross-check:excel` — فموافقتُه هنا
 * ‏تعني موافقته لهما. وأيُّ اختلافٍ عيبٌ في هذا المحرّك يُصلَح، لا فرقٌ يُبرَّر.
 */
describe("مطابقة محرّك الحساب على بياناتٍ حقيقية", () => {
  it("‏لكل وحدةٍ لها ورقةٌ حالةُ تحقّق", () => {
    const covered = new Set(FORMULA_CASES.map((c) => c.testKey));
    for (const k of FORMULA_SHEET_KEYS) expect(covered.has(k), `الوحدة ${k} بلا حالة`).toBe(true);
  });

  it.each(FORMULA_CASES)("$label", ({ testKey, raw }) => {
    const run = runTestCalc(testKey, raw);
    if (!run.ok) throw new Error(run.error);
    const sheet = buildFormulaSheet(testKey, raw, run.result)!;
    const ev = evaluateSheet(sheet);

    let compared = 0;
    for (const r of ev.rows) {
      if (r.kind !== "data") continue;
      const src = sheet.rows.find((x) => x.name === r.name);
      if (!src?.expect) continue;
      src.expect.forEach((ours, i) => {
        if (ours == null) return;
        const cell = r.cells[i];
        expect(cell, `${testKey}/${src.name}[${i}] لا خليّة`).toBeTruthy();
        expect(cell!.error, `${testKey}/${src.name}[${i}] خطأ ${cell!.error}`).toBeNull();
        const tol = src.relTol != null ? Math.abs(ours) * src.relTol : (src.tol ?? 1e-9);
        expect(Math.abs((cell!.value ?? NaN) - ours), `${testKey}/${src.name}[${i}]: محرّك الجدول ${cell!.value} · محرّك الحساب ${ours}`).toBeLessThanOrEqual(tol);
        compared++;
      });
    }
    expect(compared, `الوحدة ${testKey} لم تُقارَن أيّ خليّة`).toBeGreaterThan(0);
  });

  it("‏ضبطٌ سالب: عيبُ إكسل المختبر (ρd = ρt) يُكشف — وإلّا فالمحرّك لا يحسب", () => {
    const c = FORMULA_CASES.find((x) => x.testKey === "field_density")!;
    const run = runTestCalc(c.testKey, c.raw);
    if (!run.ok) throw new Error(run.error);
    const base = buildFormulaSheet(c.testKey, c.raw, run.result)!;
    const poisoned = { ...base, rows: base.rows.map((r) => (r.name === "rd" ? { ...r, cells: r.cells.map(() => ({ f: "{rt}" })) } : r)) };
    const ev = evaluateSheet(poisoned);
    const rd = ev.rows.find((r) => r.kind === "data" && r.name === "rd");
    const got = rd?.kind === "data" ? rd.cells[0]?.value : null;
    const want = base.rows.find((r) => r.name === "rd")!.expect![0]!;
    expect(got).not.toBeNull();
    expect(Math.abs(got! - want), "لم يُكشف العيب المحقون").toBeGreaterThan(1e-3);
  });
});
