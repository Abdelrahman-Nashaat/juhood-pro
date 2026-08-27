/**
 * ‏يرسم `XlSheet` ورقةَ إكسل حقيقية — بمعادلاتٍ حيّة.
 *
 * ‏يشترك فيه مسارُ التصدير للمستخدم وشاهدُ التحقّق الخارجي
 * (`scripts/cross-check-excel/run.mts`) — **نسخةٌ واحدة**. لو كان لكلٍّ نسخته لصار
 * ‏الشاهد يتحقّق من شيءٍ آخر غير الذي ينزّله حمزة، وهو أسوأ من لا شاهد.
 */

import type ExcelJS from "exceljs";
import type { XlSheet } from "./xlsx-formulas";

const NAVY = "FF01122C";
const GOLD = "FFC9A24B";
const GREY = "FFF3F4F6";

/** ‏أول عمود بيانات (D) — A اسم عربي، B إنجليزي، C وحدة. */
const FIRST_DATA_COL = 4;

const colLetter = (i: number): string => {
  let s = "", x = i;
  while (x > 0) { const r = (x - 1) % 26; s = String.fromCharCode(65 + r) + s; x = Math.floor((x - 1) / 26); }
  return s;
};

const numFmt = (dp?: number): string | undefined =>
  dp == null ? undefined : dp === 0 ? "0" : `0.${"0".repeat(dp)}`;

/** ‏عناوين خلايا كل صفّ بعد كتابته — تُبنى المعادلات عليها. */
type Placed = Map<string, { row: number; cols: number[] }>;

/**
 * ‏يستبدل المراجع الرمزية بعناوين حقيقية:
 *  `{x}`        — نفس العمود من الصفّ x
 *  `{$x}`       — أول خليّة بيانات في الصفّ x، مثبَّتة ($D$7) — للثوابت
 *  `{x:range}`  — كامل مدى بيانات الصفّ x، مثبَّتًا
 *  `{x:upto}`   — من أول عمود بيانات إلى العمود الحالي (تراكمي)
 *  `{x~y:block}`— كتلةٌ مستطيلة من صفّ x إلى صفّ y، مثبَّتة — يحتاجها LINEST بمتغيّرين
 */
function resolve(f: string, placed: Placed, colIdx: number): string | null {
  let failed = false;
  const out = f.replace(/\{(\$?)([A-Za-z0-9_]+)(?:~([A-Za-z0-9_]+))?(?::(range|upto|block))?\}/g, (_m, abs, name, name2, mode) => {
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
    if (mode === "range") {
      return `$${colLetter(p.cols[0])}$${p.row}:$${colLetter(p.cols[p.cols.length - 1])}$${p.row}`;
    }
    if (mode === "upto") {
      return `$${colLetter(p.cols[0])}${p.row}:${colLetter(colIdx)}${p.row}`;
    }
    if (abs === "$") return `$${colLetter(p.cols[0])}$${p.row}`;
    // ‏نفس العمود — وإن لم يمتدّ ذلك الصفّ إليه فالمعادلة بلا معنى: تُحذف الخليّة.
    if (!p.cols.includes(colIdx)) { failed = true; return "#REF!"; }
    return `${colLetter(colIdx)}${p.row}`;
  });
  return failed ? null : out;
}

/**
 * ‏يكتب الورقة ويُرجع خريطة مواضع الصفوف — يحتاجها الشاهد ليقرأ ما أعاد إكسل حسابه.
 */
export function writeFormulaSheet(wb: ExcelJS.Workbook, sheet: XlSheet): Placed {
  const ws = wb.addWorksheet("الحسابات", { views: [{ rightToLeft: true }] });
  ws.columns = [
    { width: 40 }, { width: 26 }, { width: 10 },
    ...sheet.columns.map(() => ({ width: 15 })),
  ];

  const title = ws.addRow([sheet.titleAr]);
  title.font = { bold: true, size: 13, color: { argb: NAVY } };
  ws.mergeCells(title.number, 1, title.number, 3 + Math.max(1, sheet.columns.length));

  const sub = ws.addRow(["‏الخلايا الملوّنة معادلاتٌ حيّة: غيّر أيّ قياسٍ أعلاه ويُعاد الحساب فورًا."]);
  sub.font = { italic: true, size: 9, color: { argb: "FF666666" } };
  ws.addRow([]);

  const head = ws.addRow(["البيان", "Item", "الوحدة", ...sheet.columns]);
  head.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  const placed: Placed = new Map();

  for (const r of sheet.rows) {
    if (r.heading) {
      const hr = ws.addRow([r.labelAr]);
      hr.getCell(1).font = { bold: true, color: { argb: GOLD } };
      hr.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREY } }; });
      continue;
    }
    const row = ws.addRow([r.labelAr, r.labelEn ?? "", r.unit ?? ""]);
    row.getCell(1).font = { color: { argb: NAVY } };
    row.getCell(2).font = { size: 9, color: { argb: "FF666666" } };
    row.getCell(3).alignment = { horizontal: "center" };

    const cols: number[] = [];
    r.cells.forEach((cell, i) => {
      const colIdx = FIRST_DATA_COL + i;
      const target = row.getCell(colIdx);
      target.alignment = { horizontal: "center" };
      const fmt = numFmt(r.dp);
      if (fmt) target.numFmt = fmt;

      if (cell == null) return;
      if ("t" in cell) { target.value = cell.t; cols.push(colIdx); return; }
      if ("v" in cell) {
        // ‏حقلٌ ناقصٌ يُترك فارغًا ولا يصير صفرًا: الصفرُ الصامت هو عينُ عطب وزن القالب.
        if (cell.v == null) return;
        target.value = cell.v;
        cols.push(colIdx);
        return;
      }
      const f = resolve(cell.f, placed, colIdx);
      if (f == null) return;
      /*
       * ⚠️ ‏بلا `result`. المعادلة تُكتب عارية، فمن لا يُعيد الحساب لا يحصل على رقم.
       * ‏لو خزّنّا ناتجنا هنا لقرأه الشاهدُ ظانًّا أنه ناتج إكسل — فيوافق نفسه.
       */
      target.value = { formula: f } as ExcelJS.CellFormulaValue;
      target.font = { color: { argb: "FF1D4ED8" } };
      cols.push(colIdx);
    });
    placed.set(r.name, { row: row.number, cols });
  }

  if (sheet.notes?.length) {
    ws.addRow([]);
    for (const nt of sheet.notes) {
      const nr = ws.addRow([nt]);
      nr.getCell(1).font = { size: 9, italic: true, color: { argb: "FF444444" } };
      ws.mergeCells(nr.number, 1, nr.number, 3 + Math.max(1, sheet.columns.length));
    }
  }

  return placed;
}

export type { Placed };
export { colLetter, FIRST_DATA_COL };
