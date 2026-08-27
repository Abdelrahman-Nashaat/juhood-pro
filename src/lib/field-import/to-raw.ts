import { splitTarget, type TemplateColumn, type TemplateSheet } from "./template";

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

/**
 * ‏نعم/لا — بكل ما يكتبه إنسانٌ عربيّ أو إنجليزيّ في خانةٍ كهذه، ومعها ما يُنتجه إكسل
 * ‏نفسه (`TRUE`/`FALSE` منطقيّان لا نصّان). وما لا يُفهم يعود `null` لا `false`:
 * ‏كلمةٌ غامضة تُقرأ «لا» تصير ادّعاءً مطبوعًا، وهو ما تمنعه `mustBeAnswered`.
 */
const YES = new Set(["نعم", "أجل", "ايوه", "صح", "مغمورة", "yes", "y", "true", "1", "✓"]);
const NO = new Set(["لا", "كلا", "غيرمغمورة", "no", "n", "false", "0", "✗", "-"]);

export function toBoolean(v: CellValue): boolean | null {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v === 1 ? true : v === 0 ? false : null;
  const s = String(v ?? "").trim().toLowerCase().replace(/[\sً-ْ]/g, "");
  if (!s) return null;
  if (YES.has(s)) return true;
  if (NO.has(s)) return false;
  return null;
}

/** ‏قراءةُ خليةٍ بنوع عمودها. النوعُ المصرَّح مقدَّمٌ على الاستنتاج من الوحدة. */
function readCell(col: TemplateColumn, v: CellValue): string | number | boolean | null {
  if (col.type === "boolean") return toBoolean(v);
  if (col.type === "number") return toNumber(v);
  if (col.type === "text") return toText(v);
  return isNumericKey(col.key, col.unit) ? toNumber(v) : toText(v);
}

/** صفٌّ لا يحمل قيمة واحدة — الصفوف الفارغة المتروكة أسفل الجدول للتعبئة. */
function isBlank(row: Record<string, CellValue>): boolean {
  return Object.values(row).every((v) => v == null || (typeof v === "string" && !v.trim()));
}

export function toRawInputs(sheet: TemplateSheet, payload: SheetPayload): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  for (const col of sheet.header) {
    const value = readCell(col, payload.header[col.key]);
    // الحقل غير المعبّأ يُحذف لا يُصفَّر: `null` صريح قد يتجاوز قيمة افتراضية في المخطط.
    if (value != null) out[col.key] = value;
  }

  /*
   * ‏المصفوفاتُ كلُّها تُنشأ ولو فارغة: ورقةٌ فيها تجاربُ سيولةٍ بلا لدونةٍ يجب أن تُرفض
   * ‏برسالة المخطّط («أدخل تجربة حدّ لدونة واحدة على الأقل») لا أن تسقط بمفتاحٍ غائب.
   */
  const targets = sheet.rowSplit ? [...new Set(Object.values(sheet.rowSplit.map))] : [sheet.rowsKey];
  for (const t of targets) out[t] = [];

  const nest = sheet.rowNest;
  /** ‏مجموعاتُ المراحل بترتيب ظهورها: «المصفوفةُ الهدف # رقمُ المرحلة». */
  const groups = new Map<string, Record<string, unknown>>();

  for (const r of payload.rows) {
    if (isBlank(r)) continue;
    const target = splitTarget(sheet, r[sheet.rowSplit?.columnKey ?? ""]);
    // ‏صفٌّ لا يُعرف مصيره لا يُلحق بمصفوفةٍ تخمينًا — يُبلَّغ عنه في `parse`.
    if (!target) continue;
    const row: Record<string, unknown> = {};
    for (const col of sheet.columns) {
      // ‏العمودُ الفارز وسمٌ للصفّ لا قراءةٌ فيه — لا يدخل المدخلات الخام.
      if (col.key === sheet.rowSplit?.columnKey) continue;
      const value = readCell(col, r[col.key]);
      if (value != null) row[col.key] = value;
    }

    if (!nest) { (out[target] as Record<string, unknown>[]).push(row); continue; }

    /*
     * ‏الصفُّ فترةٌ زمنية لا مرحلة. ومفتاحُ المجموعة يحمل المصفوفةَ الهدف معه، وإلّا
     * ‏لالتقت مرحلةُ تحميلٍ ومرحلةُ تفريغٍ تحملان الرقم نفسه في مرحلةٍ واحدة.
     */
    const gid = `${target}#${String(row[nest.groupByKey] ?? "")}`;
    let stage = groups.get(gid);
    if (!stage) {
      stage = { [nest.childKey]: [] as Record<string, unknown>[] };
      groups.set(gid, stage);
      (out[target] as Record<string, unknown>[]).push(stage);
    }
    // ‏قيمُ المرحلة تُكتب في أوّل صفٍّ من صفوفها عادةً — فتُؤخذ أوّلَ قيمةٍ غير فارغة.
    for (const k of nest.stageKeys) if (stage[k] == null && row[k] != null) stage[k] = row[k];

    const interval: Record<string, unknown> = {};
    for (const col of sheet.columns) {
      if (col.key === nest.groupByKey || col.key === sheet.rowSplit?.columnKey) continue;
      if (nest.stageKeys.includes(col.key)) continue;
      if (nest.arrayKey?.from.includes(col.key)) continue;
      if (row[col.key] != null) interval[col.key] = row[col.key];
    }
    if (nest.arrayKey) {
      /*
       * ‏العدّاداتُ مصفوفةٌ بترتيب أعمدتها، ويُقتصّ الذيلُ الفارغ: مختبرٌ بعدّادين لا
       * ‏يُسجَّل له أربعةُ عدّادات أحدُها فارغ. أمّا فراغٌ **بين** قراءتين فيبقى `null`
       * (‏عدّادٌ لم يُقرأ في تلك الفترة)، ولا يُزاح فيصير عدّادُ ٣ مكانَ عدّادِ ٢.
       */
      const g = nest.arrayKey.from.map((k) => (row[k] == null ? null : row[k]));
      while (g.length && g[g.length - 1] == null) g.pop();
      if (g.length) interval[nest.arrayKey.key] = g;
    }
    (stage[nest.childKey] as Record<string, unknown>[]).push(interval);
  }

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
