import { evaluateFormula, type CellValue, type EvalResult } from "./engine";
import { layoutFormulaSheet, type SheetGrid, type GridRow } from "./layout";
import type { XlSheet } from "@/lib/tests/xlsx-formulas";

/**
 * ‏**تقييمُ ورقةٍ كاملة** — القيمُ المُدخَلة أوّلًا، ثم المعادلات بترتيبِ اعتمادها.
 *
 * ‏لا تكرار حتى الاستقرار: تُبنى شجرةُ الاعتماد من المراجع الظاهرة في نصّ كلّ معادلة،
 * ‏وتُقيَّم بترتيبٍ طوبولوجيّ. والخليّةُ الداخلة في دائرة تُعلَّم `#CIRC!` صراحةً — لا
 * ‏تُترك فارغةً تُشبه القياسَ الناقص. (**الفراغُ الصامت** هو العطبُ الذي كلّفنا ورقةَ
 * ‏قرص التحميل كاملةً، ومخطّطاتِ ثلاثِ وحدات.)
 */

export type EvaluatedCell = {
  addr: string;
  col: number;
  /** ‏`input` قياسٌ يحرّره الفنيّ · `formula` محسوبةٌ حيّة · `text` نصٌّ ثابت. */
  kind: "input" | "formula" | "text";
  formula: string | null;
  value: number | null;
  text: string | null;
  error: string | null;
  /**
   * ‏موضعُ الخليّة في `raw_inputs`، أو `null` فلا تُحفَظ.
   *
   * `kind: "input"` ‏تعني «قابلةٌ للتحرير في المسوّدة»؛ و`save` تعني «تُكتب في الفحص».
   * ‏وهما ليسا واحدًا: خانتا قرص التحميل `p`/`s` مبنيّتان من `summary.curve` — أي
   * ‏مخرجاتٌ محسوبة — فتُحرَّر تجريبًا ولا تُحفَظ، وإلّا صار ناتجٌ مشتقٌّ «قياسًا أصليًّا».
   */
  save: import("./layout").CellSource | null;
};

export type EvaluatedRow = {
  kind: "data";
  row: number;
  name: string;
  labelAr: string;
  labelEn?: string;
  unit?: string;
  dp?: number;
  cells: (EvaluatedCell | null)[];
} | {
  kind: "heading";
  row: number;
  labelAr: string;
};

export type EvaluatedSheet = {
  key: string;
  titleAr: string;
  columns: string[];
  rows: EvaluatedRow[];
  notes: string[];
  /** ‏كلُّ خليّةٍ بعنوانها — يستعملها الشاهد والاختبارات. */
  byAddr: Map<string, EvaluatedCell>;
};

/** ‏مراجعُ A1 الظاهرة في نصّ معادلة، بما فيها أطرافُ المدى. */
export function referencedAddrs(f: string): string[] {
  const out: string[] = [];
  const re = /\$?([A-Za-z]{1,3})\$?(\d+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(f)) !== null) out.push(`${m[1].toUpperCase()}${m[2]}`);
  return out;
}

/**
 * ‏المدى `A1:C3` يذكر طرفيه فقط، فيجب توسيعه ليعرف الترتيبُ أنّ الخليّةَ الوسطى سابقة.
 * ‏وبلا هذا التوسيع تُقيَّم `SUM(D9:H9)` قبل أن تُحسب `F9` — فيخرج مجموعٌ ناقصٌ **بلا خطأ**.
 */
function expandRanges(f: string): string[] {
  const out: string[] = [];
  const re = /\$?([A-Za-z]{1,3})\$?(\d+)\s*:\s*\$?([A-Za-z]{1,3})\$?(\d+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(f)) !== null) {
    const c1 = colNum(m[1]);
    const r1 = Number(m[2]);
    const c2 = colNum(m[3]);
    const r2 = Number(m[4]);
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) out.push(`${colLet(c)}${r}`);
    }
  }
  return out;
}

const colNum = (s: string): number => {
  let n = 0;
  for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
};
const colLet = (i: number): string => {
  let s = "";
  let x = i;
  while (x > 0) { const r = (x - 1) % 26; s = String.fromCharCode(65 + r) + s; x = Math.floor((x - 1) / 26); }
  return s;
};

/**
 * ‏يُقيّم الشبكة.
 *
 * `overrides` تحملُ ما حرّره المستخدم في الشاشة (بالعنوان). وهي المفتاحُ الذي يجعل
 * ‏الجدول «إكسل»: يغيّر وزنًا فتتغيّر الكثافةُ ونسبةُ الدك أمامه فورًا.
 */
export function evaluateGrid(
  grid: SheetGrid,
  overrides: Record<string, number | null> = {},
): EvaluatedSheet {
  const raw = new Map<string, CellValue>();
  const formulas = new Map<string, string>();
  const kinds = new Map<string, "input" | "formula" | "text">();

  for (const r of grid.rows) {
    if (r.kind !== "data") continue;
    for (const c of r.cells) {
      if (!c) continue;
      if (c.kind === "value") { raw.set(c.addr, c.v); kinds.set(c.addr, "input"); }
      else if (c.kind === "text") { raw.set(c.addr, c.t); kinds.set(c.addr, "text"); }
      else { formulas.set(c.addr, c.f); kinds.set(c.addr, "formula"); }
    }
  }

  // ‏تجاوزُ المستخدم يفوز على القيمة المبنيّة — لكن لا يُنشئ خليّةً لم تكن موجودة.
  for (const [addr, v] of Object.entries(overrides)) {
    if (!kinds.has(addr) || kinds.get(addr) === "formula") continue;
    if (v == null) raw.delete(addr);
    else raw.set(addr, v);
  }

  const results = new Map<string, EvalResult>();
  const state = new Map<string, "pending" | "done">();
  /*
   * ‏الخلايا التي ثبتت دائريّتها. تُحفظ منفصلةً لأنّ الحسابَ يستأنف بعد كشف الدائرة
   * (‏فتقرأ الخليّةُ الدائرية فراغًا وتُنتج رقمًا يبدو سليمًا)، فلولا هذا السجلّ لَطُمس
   * ‏الإعلانُ `#CIRC!` برقمٍ مختلَق — وهو أسوأ من الخطأ نفسه.
   */
  const circular = new Set<string>();

  const read = (addr: string): CellValue => {
    const key = addr.replace(/\$/g, "").toUpperCase();
    if (formulas.has(key)) {
      const r = compute(key);
      return r.error ? "" : r.text ?? r.value;
    }
    return raw.get(key) ?? null;
  };

  function compute(addr: string): EvalResult {
    const cached = results.get(addr);
    if (cached) return cached;
    if (state.get(addr) === "pending") {
      const circ = { value: null, text: null, error: "#CIRC!" };
      circular.add(addr);
      results.set(addr, circ);
      return circ;
    }
    state.set(addr, "pending");
    const f = formulas.get(addr)!;
    // ‏تُقيَّم الاعتماديات أوّلًا صراحةً — بما فيها ما داخل المديات.
    for (const dep of [...referencedAddrs(f), ...expandRanges(f)]) {
      if (dep !== addr && formulas.has(dep) && !results.has(dep)) compute(dep);
    }
    const r = evaluateFormula(f, read);
    state.set(addr, "done");
    if (circular.has(addr)) return results.get(addr)!;
    results.set(addr, r);
    return r;
  }

  for (const addr of formulas.keys()) compute(addr);

  const byAddr = new Map<string, EvaluatedCell>();
  const rows: EvaluatedRow[] = grid.rows.map((r: GridRow) => {
    if (r.kind === "heading") return { kind: "heading" as const, row: r.row, labelAr: r.labelAr };
    return {
      kind: "data" as const,
      row: r.row,
      name: r.name,
      labelAr: r.labelAr,
      labelEn: r.labelEn,
      unit: r.unit,
      dp: r.dp,
      cells: r.cells.map((c) => {
        if (!c) return null;
        let cell: EvaluatedCell;
        if (c.kind === "value") {
          const v = raw.get(c.addr);
          cell = { addr: c.addr, col: c.col, kind: "input", formula: null, value: typeof v === "number" ? v : null, text: null, error: null, save: c.save };
        } else if (c.kind === "text") {
          cell = { addr: c.addr, col: c.col, kind: "text", formula: null, value: null, text: c.t, error: null, save: null };
        } else {
          const r2 = results.get(c.addr) ?? { value: null, text: null, error: "#N/A" };
          cell = { addr: c.addr, col: c.col, kind: "formula", formula: c.f, value: r2.value, text: r2.text, error: r2.error, save: null };
        }
        byAddr.set(c.addr, cell);
        return cell;
      }),
    };
  });

  return { key: grid.key, titleAr: grid.titleAr, columns: grid.columns, rows, notes: grid.notes, byAddr };
}

/** ‏اختصارٌ: من نموذج الورقة إل شبكةٍ مُقيَّمة في خطوة. */
export function evaluateSheet(sheet: XlSheet, overrides: Record<string, number | null> = {}): EvaluatedSheet {
  return evaluateGrid(layoutFormulaSheet(sheet), overrides);
}
