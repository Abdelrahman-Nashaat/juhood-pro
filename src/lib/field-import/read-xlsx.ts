import ExcelJS from "exceljs";
import type { Grid } from "./parse";
import type { CellValue } from "./to-raw";

/**
 * ‏تحويلُ مصنَّف ExcelJS إلى شبكاتٍ نقيّة — الحدُّ الوحيد الذي يعرف المكتبة.
 *
 * ‏بقيّةُ الاستيراد (`parse` ثم `to-raw`) لا تعرف إكسل إطلاقًا، فتُختبَر بشبكاتٍ مكتوبة
 * ‏بيدٍ، ويبقى هذا الملفّ وحده هو ما يحتاج ملفًّا حقيقيًّا ليُختبَر.
 */

/**
 * ‏**«6:00» ليست تاريخًا.**
 *
 * ‏كشفُ قرص التحميل يُدوَّن بالزمن المنقضي داخل المرحلة: 0:30 · 1:00 · 6:00. ومن يكتبها
 * ‏في إكسل يُخزّنها إكسل **وقتًا** — أي تاريخًا على يومه الصفريّ 1899-12-30. فكانت تُقرأ
 * «1899-12-30» ‏وتُطبع كذلك في جدول الفترات على كشفٍ يُسلَّم.
 *
 * ‏والتمييزُ ليس تخمينًا: يومُ إكسل الصفريّ علامةُ «وقتٌ بلا تاريخ» لا يقع مصادفةً في
 * ‏بيانةِ مختبر. فما كان عليه يُقرأ ساعةً، وما عداه تاريخًا كما كان.
 */
function dateOrClock(d: Date): string {
  const isExcelZeroDay = d.getUTCFullYear() === 1899 && d.getUTCMonth() === 11 && d.getUTCDate() === 30;
  if (!isExcelZeroDay) return d.toISOString().slice(0, 10);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  const s = d.getUTCSeconds();
  return s ? `${h}:${m}:${String(s).padStart(2, "0")}` : `${h}:${m}`;
}

/** ‏قيمةُ الخليّة كما يفهمها المستورد: نصّ أو رقم أو تاريخ أو ناتجُ معادلة. */
function cellValue(v: ExcelJS.CellValue): CellValue {
  if (v == null) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (v instanceof Date) return dateOrClock(v);
  if (typeof v === "object") {
    const o = v as unknown as Record<string, unknown>;
    // ‏خليّةُ معادلة: تُؤخذ نتيجتُها المخزَّنة. ولو لم يُخزَّن ناتجٌ فهي فراغٌ لا صفر.
    if ("result" in o) return cellValue(o.result as ExcelJS.CellValue);
    if ("text" in o) return String(o.text);
    if ("richText" in o && Array.isArray(o.richText)) {
      return (o.richText as { text?: string }[]).map((t) => t.text ?? "").join("");
    }
    if ("hyperlink" in o && "text" in o) return String(o.text);
  }
  return null;
}

export async function readWorkbookGrids(data: ArrayBuffer | Buffer): Promise<Grid[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as ArrayBuffer);
  const grids: Grid[] = [];
  wb.eachSheet((ws) => {
    const rows: CellValue[][] = [];
    ws.eachRow({ includeEmpty: true }, (row) => {
      const out: CellValue[] = [];
      // ‏`row.values` مُزاحةٌ بواحد في ExcelJS؛ الفهرس صفر دائمًا فارغ.
      const vals = row.values as ExcelJS.CellValue[];
      for (let c = 1; c < vals.length; c++) out.push(cellValue(vals[c]));
      rows.push(out);
    });
    grids.push({ sheetName: ws.name, rows });
  });
  return grids;
}
