import type { TemplateSheet } from "./template";

/**
 * تحويل ورقة معبّأة إلى `raw_inputs` — نصف المستورد الذي لا يحتاج تخمينًا.
 *
 * قراءة ملف إكسل لم نره تخمين؛ أمّا تحويل صفوفٍ مفاتيحها معلومة إلى شكل المدخلات الخام
 * فمحدَّد بالكامل بالقالب. لذلك يُبنى هذا الجزء ويُختبر الآن، ولا يبقى معلّقًا حتى يصل
 * ملف المختبر — وحين يصل لا يُكتب إلا مُطابِقُ الأعمدة فوقه.
 *
 * لا يُتحقّق هنا من شيء: الناتج يُمرَّر على `def.schema` الذي يملك وحده حقّ الرفض. تكرار
 * التحقق في مكانين يُنتج رسالتَي خطأ مختلفتين للسبب الواحد.
 */

export type CellValue = string | number | boolean | null | undefined;

export type SheetPayload = {
  /** قيم كتلة «بيانات الكشف»، بمفاتيحها الآلية. */
  header: Record<string, CellValue>;
  /** صفوف جدول القراءات، كلٌّ منها بمفاتيحه الآلية. */
  rows: Record<string, CellValue>[];
};

/**
 * تحويل خلية إلى رقم. الأرقام الآتية من إكسل أرقامٌ أصلًا، لكن اللصق اليدوي يُنتج نصًّا
 * قد يحمل فاصلة آلاف أو أرقامًا عربية-هندية أو مسافة غير فاصلة — وكلّها تُقرأ NaN بلا هذا.
 */
export function toNumber(v: CellValue): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const normalized = v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)) // ٠-٩
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)) // ۰-۹ (فارسية)
    .replace(/[٫٬]/g, (d) => (d === "٫" ? "." : "")) // الفاصلة العشرية العربية
    .replace(/[,\s  ]/g, "")
    .trim();
  if (!normalized) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function toText(v: CellValue): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s : null;
}

/** هل يُقرأ هذا العمود رقمًا؟ الوحدة دليلٌ كافٍ، ومفاتيح الأوزان والكثافات مُلحقة بلاحقاتها. */
function isNumericKey(key: string, unit?: string): boolean {
  if (unit) return true;
  return /_(g|mm|m|cm|kg|kn|mpa|kpa|percent|c|g_cm3)$/.test(key) || key.endsWith("_ref");
}

/** صفٌّ لا يحمل قيمة واحدة — الصفوف الفارغة المتروكة أسفل الجدول للتعبئة. */
function isBlank(row: Record<string, CellValue>): boolean {
  return Object.values(row).every((v) => v == null || (typeof v === "string" && !v.trim()));
}

export function toRawInputs(sheet: TemplateSheet, payload: SheetPayload): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const col of sheet.header) {
    const raw = payload.header[col.key];
    const value = isNumericKey(col.key, col.unit) ? toNumber(raw) : toText(raw);
    // الحقل غير المعبّأ يُحذف لا يُصفَّر: `null` صريح قد يتجاوز قيمة افتراضية في المخطط.
    if (value != null) out[col.key] = value;
  }

  out[sheet.rowsKey] = payload.rows
    .filter((r) => !isBlank(r))
    .map((r) => {
      const row: Record<string, unknown> = {};
      for (const col of sheet.columns) {
        const value = isNumericKey(col.key, col.unit) ? toNumber(r[col.key]) : toText(r[col.key]);
        if (value != null) row[col.key] = value;
      }
      return row;
    });

  return out;
}

/** الصفوف المعبّأة مسبقًا في القالب — تُستعمل للاختبار وللمعاينة قبل الاستيراد. */
export function examplePayload(sheet: TemplateSheet): SheetPayload {
  const header: Record<string, CellValue> = {};
  sheet.header.forEach((col, i) => { header[col.key] = sheet.headerExample[i]; });
  const rows = sheet.exampleRows.map((ex) => {
    const row: Record<string, CellValue> = {};
    sheet.columns.forEach((col, i) => { row[col.key] = ex[i]; });
    return row;
  });
  return { header, rows };
}
