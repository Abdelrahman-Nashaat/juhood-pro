/**
 * ‏يرسم `XlSheet` ورقةَ إكسل حقيقية — بمعادلاتٍ حيّة.
 *
 * ‏يشترك فيه مسارُ التصدير للمستخدم وشاهدُ التحقّق الخارجي
 * (`scripts/cross-check-excel/run.mts`) — **نسخةٌ واحدة**. لو كان لكلٍّ نسخته لصار
 * ‏الشاهد يتحقّق من شيءٍ آخر غير الذي ينزّله حمزة، وهو أسوأ من لا شاهد.
 */

import type ExcelJS from "exceljs";
import type { XlSheet } from "./xlsx-formulas";
import { layoutFormulaSheet, FIRST_DATA_COL, colLetter, type Placed } from "@/lib/sheet/layout";

const NAVY = "FF01122C";
const GOLD = "FFC9A24B";
const GREY = "FFF3F4F6";

const numFmt = (dp?: number): string | undefined =>
  dp == null ? undefined : dp === 0 ? "0" : `0.${"0".repeat(dp)}`;

/**
 * ‏يكتب الورقة ويُرجع خريطة مواضع الصفوف — يحتاجها الشاهد ليقرأ ما أعاد إكسل حسابه.
 */
export async function writeFormulaSheet(wb: ExcelJS.Workbook, sheet: XlSheet): Promise<Placed> {
  /*
   * ‏العناوين والمعادلات المحلولة تأتي من `lib/sheet/layout.ts` — **نفسها** التي يعرضها
   * ‏الجدول الحيّ داخل التطبيق ويقرؤها الشاهد الخارجي. هذا الملفّ لم يعد يحسب موضعًا،
   * ‏بل **يُلبس** الشبكةَ هيئةَ إكسل. ولو بقي يحسب لكان نسخةً ثانيةً تنتظر أن تنحرف.
   */
  const grid = layoutFormulaSheet(sheet);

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

  for (const r of grid.rows) {
    if (r.kind === "heading") {
      const hr = ws.addRow([r.labelAr]);
      hr.getCell(1).font = { bold: true, color: { argb: GOLD } };
      hr.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREY } }; });
      continue;
    }
    const row = ws.addRow([r.labelAr, r.labelEn ?? "", r.unit ?? ""]);
    row.getCell(1).font = { color: { argb: NAVY } };
    row.getCell(2).font = { size: 9, color: { argb: "FF666666" } };
    row.getCell(3).alignment = { horizontal: "center" };

    r.cells.forEach((cell, i) => {
      const colIdx = FIRST_DATA_COL + i;
      const target = row.getCell(colIdx);
      target.alignment = { horizontal: "center" };
      const fmt = numFmt(r.dp);
      if (fmt) target.numFmt = fmt;
      if (!cell) return;
      if (cell.kind === "text") { target.value = cell.t; return; }
      if (cell.kind === "value") {
        target.value = cell.v;
        // ‏خانةُ قياسٍ يحرّرها الفنيّ ⇒ تُفتح. وما عداها يبقى مقفلًا بحماية الورقة أدناه.
        target.protection = { locked: false };
        return;
      }
      /*
       * ⚠️ ‏بلا `result`. المعادلة تُكتب عارية، فمن لا يُعيد الحساب لا يحصل على رقم.
       * ‏لو خزّنّا ناتجنا هنا لقرأه الشاهدُ ظانًّا أنه ناتج إكسل — فيوافق نفسه.
       */
      target.value = { formula: cell.f } as ExcelJS.CellFormulaValue;
      target.font = { color: { argb: "FF1D4ED8" } };
    });

    // ‏الصفُّ في ExcelJS يجب أن يقع حيث حسبته الشبكة، وإلّا صارت كلُّ معادلةٍ تشير لمكانٍ آخر.
    if (row.number !== r.row) {
      throw new Error(`انزياحُ صفٍّ بين الشبكة وExcelJS: ${r.name} متوقَّعٌ ${r.row} ووُضع ${row.number}`);
    }
  }

  if (sheet.notes?.length) {
    ws.addRow([]);
    for (const nt of sheet.notes) {
      const nr = ws.addRow([nt]);
      nr.getCell(1).font = { size: 9, italic: true, color: { argb: "FF444444" } };
      ws.mergeCells(nr.number, 1, nr.number, 3 + Math.max(1, sheet.columns.length));
    }
  }

  /*
   * ‏**قفلُ خلايا المعادلات** — طلبه م. حمزة نصًّا («خانات المعادلات مقفلة»).
   * ‏بلا هذا يكفي أن يكتب فنيٌّ رقمًا فوق خليّةٍ محسوبة ليصير في الملفّ رقمٌ لا معادلةَ
   * ‏وراءه، ثم يُنقل إلى النظام كأنّه محسوب. خانات القياس وحدها مفتوحة.
   *
   * ‏وبلا كلمة مرور بقصد: الغرضُ منعُ الخطأ لا منعُ المهندس. من أراد الفتح يفتح بنقرة،
   * ‏وكلمةُ مرورٍ في ملفٍّ يُنزَّل تُنسى فتُعطِّل ورقةً بلا فائدةٍ أمنية.
   */
  await ws.protect("", {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: true,
    formatColumns: true,
    formatRows: true,
    insertRows: true,
    deleteRows: true,
    sort: true,
    autoFilter: true,
  });

  return grid.placed;
}

export type { Placed };
export { colLetter, FIRST_DATA_COL };
