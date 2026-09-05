import type { XlSheet } from "@/lib/tests/xlsx-formulas";

/**
 * ‏**تموضعُ ورقة الحسابات — طبقةٌ واحدة بلا إكسل.**
 *
 * ‏كان حسابُ العناوين (D5، ‏$D$7، ‏$D$9:$H$9…) محبوسًا داخل كاتب ExcelJS، فما من سبيلٍ
 * ‏لعرض الورقة نفسها **داخل التطبيق** إلّا بنسخ المنطق — وهو بالضبط نمطُ العطب الذي
 * ‏كلّف هذا المشروع أربعةَ مخطّطاتٍ مخفيّة (سجلٌّ مكتوبٌ ثلاث مرّات فانحرف).
 *
 * ‏فأُخرج التموضع إل هنا، و`writeFormulaSheet` صار **يستهلكه** لا يعيد حسابه. النتيجة:
 * ‏ما يراه م. حمزة في الشاشة وما ينزّله ملفَّ إكسل وما يتحقّق منه الشاهدُ الخارجيّ —
 * ‏**ثلاثتها من مجموعةِ عناوينَ واحدة**، لا ثلاث نسخٍ يُرجى ألّا تفترق.
 */

/** ‏أول عمود بيانات (D) — A اسم عربي، B إنجليزي، C وحدة. */
export const FIRST_DATA_COL = 4;
/** ‏الصفوف الثابتة أعلى الورقة: عنوان، شرح، فراغ، ترويسة. */
export const HEADER_ROW = 4;
export const FIRST_DATA_ROW = HEADER_ROW + 1;

export const colLetter = (i: number): string => {
  let s = "", x = i;
  while (x > 0) { const r = (x - 1) % 26; s = String.fromCharCode(65 + r) + s; x = Math.floor((x - 1) / 26); }
  return s;
};

/** ‏عناوين خلايا كل صفّ — تُبنى المعادلات عليها. */
export type Placed = Map<string, { row: number; cols: number[] }>;

/**
 * ‏موضعُ الخليّة في `raw_inputs` — **الخريطةُ العكسية**، وهي كلُّ ما يجعل الحفظ ممكنًا.
 *
 * ‏لا تُشتقّ من `Placed` (‏فيه `{row, cols}` فقط) ولا من اسم الصفّ (‏`mold` لا يدلّ على
 * `mold_mass_g`)، ‏بل **يصرّح بها البنّاء** في السطر الذي يقرأ القيمة (`XlRow.src`).
 * ‏و`index` هو موضعُ العمود في المصفوفة — يُحسب هنا لأنّه شأنُ التموضع.
 */
export type CellSource = { array?: string; field: string; index: number };

export type GridCell =
  | { kind: "value"; col: number; addr: string; v: number; save: CellSource | null }
  | { kind: "text"; col: number; addr: string; t: string }
  | { kind: "formula"; col: number; addr: string; f: string };

export type GridRow =
  | { kind: "heading"; row: number; labelAr: string }
  | {
      kind: "data"; row: number; name: string;
      labelAr: string; labelEn?: string; unit?: string; dp?: number;
      /** ‏بطولِ `sheet.columns`؛ الفراغُ `null` — قياسٌ ناقصٌ يبقى فراغًا ولا يصير صفرًا. */
      cells: (GridCell | null)[];
    };

export type SheetGrid = {
  key: string;
  titleAr: string;
  columns: string[];
  rows: GridRow[];
  notes: string[];
  placed: Placed;
  lastRow: number;
};

/**
 * ‏يستبدل المراجع الرمزية بعناوين حقيقية:
 *  `{x}`        — نفس العمود من الصفّ x
 *  `{$x}`       — أول خليّة بيانات في الصفّ x، مثبَّتة ($D$7) — للثوابت
 *  `{x:range}`  — كامل مدى بيانات الصفّ x، مثبَّتًا
 *  `{x:upto}`   — من أول عمود بيانات إلى العمود الحالي (تراكمي)
 *  `{x~y:block}`— كتلةٌ مستطيلة من صفّ x إلى صفّ y، مثبَّتة — يحتاجها LINEST بمتغيّرين
 */
export function resolveRef(f: string, placed: Placed, colIdx: number): string | null {
  let failed = false;
  const out = f.replace(
    /\{(\$?)([A-Za-z0-9_]+)(?:~([A-Za-z0-9_]+))?(?::(range|upto|block))?\}/g,
    (_m, abs, name, name2, mode) => {
      const p = placed.get(name);
      if (!p || !p.cols.length) { failed = true; return "#REF!"; }
      if (mode === "block") {
        const q = name2 ? placed.get(name2) : p;
        if (!q || !q.cols.length) { failed = true; return "#REF!"; }
        const c0 = Math.min(p.cols[0], q.cols[0]);
        const c1 = Math.max(p.cols[p.cols.length - 1], q.cols[q.cols.length - 1]);
        const r0 = Math.min(p.row, q.row), r1 = Math.max(p.row, q.row);
        return `$${colLetter(c0)}$${r0}:$${colLetter(c1)}$${r1}`;
      }
      if (mode === "range") return `$${colLetter(p.cols[0])}$${p.row}:$${colLetter(p.cols[p.cols.length - 1])}$${p.row}`;
      if (mode === "upto") return `$${colLetter(p.cols[0])}${p.row}:${colLetter(colIdx)}${p.row}`;
      if (abs === "$") return `$${colLetter(p.cols[0])}$${p.row}`;
      // ‏نفس العمود — وإن لم يمتدّ ذلك الصفّ إليه فالمعادلة بلا معنى: تُحذف الخليّة.
      if (!p.cols.includes(colIdx)) { failed = true; return "#REF!"; }
      return `${colLetter(colIdx)}${p.row}`;
    },
  );
  return failed ? null : out;
}

/**
 * ‏يبني شبكةَ الورقة كاملةً بعناوينَ ومعادلاتٍ محلولة — بلا أيّ اعتمادٍ على إكسل.
 *
 * ‏**لماذا مرورَان حتى الثبات.** كان المرورُ واحدًا من أعلى الورقة لأسفلها، فمعادلةٌ تشير
 * ‏إل صفٍّ **يليها** لا تجد موضعَه بعد فتُسقَط الخليّة **بصمت**. أوراقُنا اليوم كلُّها
 * ‏مرتَّبةٌ من الأسفل إل الأعلى فلم يظهر الأثر — لكنّه فخٌّ منصوبٌ لأوّل صفٍّ يُضاف في
 * ‏غير موضعه، ومن نفس عائلة العيوب التي كلّفتنا ورقةَ قرص التحميل كاملةً.
 *
 * ‏فالمرورُ الأوّل يحجز المواضع لكلّ الصفوف (بافتراض أنّ كلّ معادلةٍ ستُحلّ)، والثاني
 * ‏يحلّ فعلًا. وما يعجز عن الحلّ حقًّا — كنسبة الدك حين تغيب MDD — يُشطب، ثم يُعاد
 * ‏الحساب لأنّ شطبَه قد يُسقط ما يعتمد عليه. تتكرّر حتى تستقرّ.
 */
export function layoutFormulaSheet(sheet: XlSheet): SheetGrid {
  /** ‏الخلايا التي ثبت تعذّرُ حلّها: `"صفّ:عمود"`. */
  const dead = new Set<string>();

  for (let pass = 0; pass < 8; pass++) {
    const { grid, newlyDead } = attempt(sheet, dead);
    if (!newlyDead.length) return grid;
    for (const k of newlyDead) dead.add(k);
  }
  return attempt(sheet, dead).grid;
}

function attempt(sheet: XlSheet, dead: Set<string>): { grid: SheetGrid; newlyDead: string[] } {
  const placed: Placed = new Map();
  let rowNo = HEADER_ROW;

  // ── ‏المرور الأول: حجزُ المواضع، فتُعرَف كلُّ الصفوف قبل حلّ أيّ معادلة.
  const rowNums = new Map<string, number>();
  for (const r of sheet.rows) {
    rowNo += 1;
    if (r.heading) continue;
    rowNums.set(r.name, rowNo);
    const cols: number[] = [];
    r.cells.forEach((cell, i) => {
      const col = FIRST_DATA_COL + i;
      if (cell == null) return;
      if (dead.has(`${r.name}:${col}`)) return;
      if ("v" in cell && cell.v == null) return;
      cols.push(col);
    });
    placed.set(r.name, { row: rowNo, cols });
  }

  // ── ‏المرور الثاني: الحلّ الفعليّ على خريطةٍ مكتملة.
  const rows: GridRow[] = [];
  const newlyDead: string[] = [];
  rowNo = HEADER_ROW;
  for (const r of sheet.rows) {
    rowNo += 1;
    if (r.heading) { rows.push({ kind: "heading", row: rowNo, labelAr: r.labelAr }); continue; }

    const cells: (GridCell | null)[] = [];
    r.cells.forEach((cell, i) => {
      const col = FIRST_DATA_COL + i;
      const addr = `${colLetter(col)}${rowNo}`;
      if (cell == null || dead.has(`${r.name}:${col}`)) { cells.push(null); return; }
      if ("t" in cell) { cells.push({ kind: "text", col, addr, t: cell.t }); return; }
      if ("v" in cell) {
        if (cell.v == null) { cells.push(null); return; }
        // ‏بلا `src` مصرَّحٍ ⇒ `save: null` ⇒ الخليّة تُحرَّر مسوّدةً ولا تُحفظ أبدًا.
        cells.push({
          kind: "value", col, addr, v: cell.v,
          save: r.src ? { ...r.src, index: i } : null,
        });
        return;
      }
      const f = resolveRef(cell.f, placed, col);
      if (f == null) { cells.push(null); newlyDead.push(`${r.name}:${col}`); return; }
      cells.push({ kind: "formula", col, addr, f });
    });

    rows.push({
      kind: "data", row: rowNo, name: r.name, labelAr: r.labelAr,
      labelEn: r.labelEn, unit: r.unit, dp: r.dp, cells,
    });
  }

  return {
    grid: {
      key: sheet.key, titleAr: sheet.titleAr, columns: sheet.columns,
      rows, notes: sheet.notes ?? [], placed, lastRow: rowNo,
    },
    newlyDead,
  };
}
