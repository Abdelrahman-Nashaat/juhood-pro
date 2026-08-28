import { splitTarget, TEMPLATE_SHEETS, type TemplateSheet } from "./template";
import { toBoolean, type CellValue, type SheetPayload } from "./to-raw";

/**
 * ‏**قراءةُ القالب المعبَّأ** — النصف الذي كان ناقصًا.
 *
 * ‏كان في النظام نصفُ المستورد: قالبٌ يُنزَّل، ومحوِّلٌ من صفوفٍ إلى `raw_inputs`. وبينهما
 * ‏فجوة: **لا شيء يقرأ الملفّ العائد من الموقع**. فبقي الفنيّ يُعيد إدخال كلّ رقمٍ يدويًّا،
 * ‏وهو عينُ ما طلب م. حمزة إلغاءه («التقرير يتولّد تلقائيًّا من البيانات المرفوعة من الموقع»).
 *
 * ‏والقراءة هنا **لا تخمّن**: العمودُ يُعرف بمفتاحه الآليّ المكتوب في الصفّ الرمادي داخل
 * ‏الملفّ نفسه، لا بموضعه ولا بعنوانه العربي. فللفنيّ أن يعيد ترتيب الأعمدة أو يترجم
 * ‏عناوينها أو يحذف ما لا يخصّه — ويبقى الاستيراد صحيحًا.
 *
 * ‏وصفُّ المثال (قراءات كشف الكحيلي) **لا يُستورد**: استيرادُه يخلق قياسًا لم يقع. يُعدّ
 * ‏ويُقال للمستخدم كم صفًّا تُخطّي ولماذا — لا يُبتلع بصمت ولا يُمرَّر بصمت.
 */

/** ‏ورقةُ إكسل كما تُقرأ: اسمٌ وشبكةُ خلايا. لا تعرف هذه الوحدة شيئًا عن ExcelJS. */
export type Grid = { sheetName: string; rows: CellValue[][] };

export type ParsedSheet = {
  sheet: TemplateSheet;
  payload: SheetPayload;
  /** ‏صفوفُ المثال المتروكة كما هي — عُدَّت ولم تُستورد. */
  skippedExamples: number;
  /** ‏مفاتيحُ أعمدةٍ في الملفّ لا يعرفها القالب (عمودٌ أضافه المستخدم مثلًا). */
  unknownColumnKeys: string[];
  /** ‏أعمدةٌ إلزامية لا وجود لها في صفّ المفاتيح إطلاقًا. */
  missingRequiredColumns: string[];
  /**
   * ‏خاناتُ «بيانات الكشف» التي **يُطبَع فراغُها واقعةً** وتُركت فارغة — انظر
   * `mustBeAnswered`. ‏لا تُملأ بافتراضٍ ولا تمرّ صامتة.
   */
  unansweredHeaderFields: string[];
  /** ‏صفوفٌ في ورقةٍ ذاتِ عمودٍ فارز، لم يُعرف لأيّ تجربةٍ تنتمي. */
  unroutedRows: number;
  /**
   * ‏خاناتُ «بيانات الكشف» التي **ما زالت بقيمة المثال** — تُذكر ولا تُبتلع.
   *
   * ‏صفُّ المثال لا يُستورد، وكانت القاعدة مطبَّقةً على صفوف الجدول وحدها. أمّا كتلةُ
   * ‏بيانات الكشف فتُقرأ كما هي — فمن كتب قراءاته ولم يلمس الكتلة استورد **الكثافة
   * ‏الجافة القصوى 1.80 ونسبة الدك المطلوبة 95٪ من مثالٍ لا من بروكتور**، وعليهما
   * ‏يقوم حكمُ «مطابق / غير مطابق» في تقريرٍ يُسلَّم.
   */
  exampleHeaderFields: string[];
  /** ‏الكتلةُ كلُّها لم تُمَسّ — ورقةٌ تُرفض، لا تُصحَّح بالتخمين. */
  headerUntouched: boolean;
  /** ‏كم عمودًا من أعمدة هذا القالب وُجد في الورقة — به يُرجَّح قالبٌ على قالب. */
  matchedColumns: number;
};

export type ParseResult = {
  sheets: ParsedSheet[];
  /** ‏أوراقٌ في الملفّ لم يُعرف لها قالب — تُذكر ولا تُتجاهل بصمت. */
  unrecognizedSheets: string[];
};

const txt = (v: CellValue): string => (v == null ? "" : String(v).trim());
const isEmptyRow = (r: CellValue[]): boolean => r.every((c) => txt(c) === "");

/** ‏مقارنةُ صفٍّ بصفّ مثال: تساوي كلّ خانةٍ نصًّا بعد التطبيع. */
function sameAsExample(row: Record<string, CellValue>, keys: string[], example: (string | number | null)[]): boolean {
  return keys.every((k, i) => txt(row[k]) === txt(example[i] ?? null));
}

/** ‏صفُّ المفاتيح: أكثرُ صفٍّ تطابقًا مع مفاتيح أعمدة الورقة، بشرط مفتاحين على الأقلّ. */
function findKeyRow(rows: CellValue[][], sheet: TemplateSheet): number {
  const known = new Set(sheet.columns.map((c) => c.key));
  let best = -1, bestHits = 1;
  rows.forEach((r, i) => {
    const hits = r.filter((c) => known.has(txt(c))).length;
    if (hits > bestHits) { bestHits = hits; best = i; }
  });
  return best;
}

function parseSheet(grid: Grid, sheet: TemplateSheet): ParsedSheet | null {
  const keyRowIdx = findKeyRow(grid.rows, sheet);
  if (keyRowIdx < 0) return null;

  const keyRow = grid.rows[keyRowIdx];
  const known = new Map(sheet.columns.map((c) => [c.key, c]));
  const colIndex = new Map<string, number>();
  const unknownColumnKeys: string[] = [];
  keyRow.forEach((cell, i) => {
    const k = txt(cell);
    if (!k) return;
    if (known.has(k)) { if (!colIndex.has(k)) colIndex.set(k, i); }
    // ‏ما يُشبه مفتاحًا (لاتينيّ بشرطة سفلية) ولا يعرفه القالب يُذكر؛ وما عداه عنوانٌ عربيّ.
    else if (/^[a-z][a-z0-9_]*$/i.test(k)) unknownColumnKeys.push(k);
  });

  /*
   * ‏كتلةُ «بيانات الكشف» تُكتب فوق الجدول: العنوان في العمود الأوّل، والقيمة في الثاني،
   * ‏والمفتاح الآليّ في الثالث. تُقرأ بالمفتاح لا بالموضع.
   */
  const headerKeys = new Set(sheet.header.map((c) => c.key));
  const header: Record<string, CellValue> = {};
  for (let i = 0; i < keyRowIdx; i++) {
    const r = grid.rows[i] ?? [];
    for (let c = 1; c < r.length; c++) {
      const k = txt(r[c]);
      if (headerKeys.has(k) && !(k in header)) header[k] = r[c - 1] ?? null;
    }
  }

  const keys = sheet.columns.map((c) => c.key);
  const rows: Record<string, CellValue>[] = [];
  let skippedExamples = 0;
  let unroutedRows = 0;
  for (let i = keyRowIdx + 1; i < grid.rows.length; i++) {
    const r = grid.rows[i] ?? [];
    if (isEmptyRow(r)) continue;
    const rec: Record<string, CellValue> = {};
    for (const [k, idx] of colIndex) rec[k] = r[idx] ?? null;
    if (sheet.exampleRows.some((ex) => sameAsExample(rec, keys, ex))) { skippedExamples++; continue; }
    // ‏صفٌّ في ورقةٍ ذاتِ عمودٍ فارز بقيمةٍ لا تُعرف: يُعدّ ويُقال، ولا يُلحق بتجربةٍ تخمينًا.
    if (sheet.rowSplit && !splitTarget(sheet, rec[sheet.rowSplit.columnKey])) { unroutedRows++; continue; }
    rows.push(rec);
  }

  const missingRequiredColumns = sheet.columns
    .filter((c) => c.required && !colIndex.has(c.key))
    .map((c) => c.labelAr);

  /*
   * ‏خانةٌ فارغةٌ يُطبَع فراغُها واقعةً (`soaked` في CBR): تُرفض الورقة ويُسأل عنها. وقراءتُها
   * ‏بنفس المحوِّل الذي يقرؤها الاستيراد — فكلمةٌ غامضة («ربّما») تُعدّ فراغًا هنا كما تُعدّ
   * ‏فراغًا هناك، ولا يقع أن يقبل أحدُهما ما يرفضه الآخر.
   */
  const unansweredHeaderFields = sheet.header
    .filter((c) => c.mustBeAnswered && (c.type === "boolean" ? toBoolean(header[c.key]) == null : txt(header[c.key]) === ""))
    .map((c) => c.labelAr);

  /*
   * ‏وكتلةُ الكشف تُقاس بالمثال كما تُقاس الصفوف. والحكمُ على درجتين عمدًا:
   *
   * ‏لم تُمَسّ الكتلةُ كلُّها ⇒ **ترفض الورقة**، فهذا نسيانٌ لا مصادفة.
   * ‏بقيت خانةٌ أو اثنتان ⇒ **تُذكران** ولا تُحذفان: 0.30 م مقاسُ اللوحة القياسيّ،
   * ‏و«sand_cone» طريقةُ أكثر الكشوف — فحذفُ ما يوافق المثالَ يمحو قيمًا صحيحة.
   */
  const exampleHeaderFields: string[] = [];
  let filled = 0;
  let atExample = 0;
  sheet.header.forEach((col, i) => {
    const v = header[col.key];
    if (txt(v) === "") return;
    filled++;
    if (txt(v) !== txt(sheet.headerExample[i] ?? null)) return;
    // ‏حكمُ «لم تُمَسّ الكتلة» يَعُدّ كلَّ خانةٍ بما فيها الضبط — فنسيانُها كلِّها نسيانٌ تامّ.
    atExample++;
    /*
     * ‏وضبطُ الأجهزة لا يُنبَّه عليه: لوحةُ قرص التحميل 0.30 م دائرية بعدّادَين في كلّ
     * ‏فحصٍ يجرونه، والمكبسُ 1935 مم² في كلّ CBR. فلو نُبِّه عليها لصرخ التنبيهُ في كلّ
     * ‏استيرادٍ صحيح — وحين يصرخ دائمًا لا يُقرأ حين يُسمّي «الكثافة الجافة القصوى».
     */
    if (!col.standardSetting) exampleHeaderFields.push(col.labelAr);
  });

  return {
    sheet,
    payload: { header, rows },
    skippedExamples,
    unknownColumnKeys,
    missingRequiredColumns,
    unansweredHeaderFields,
    unroutedRows,
    exampleHeaderFields,
    headerUntouched: filled > 1 && atExample === filled,
    matchedColumns: colIndex.size,
  };
}

/**
 * ‏يقرأ مصنَّفًا كاملًا. الأوراقُ غير المعبَّأة تُسقَط بلا خطأ — الفنيّ يعبّئ ورقةَ فحصه وحدها.
 */
export function parseFieldWorkbook(grids: Grid[]): ParseResult {
  const sheets: ParsedSheet[] = [];
  const unrecognizedSheets: string[] = [];
  const claimed = new Set<TemplateSheet>();

  for (const grid of grids) {
    // ‏المطابقةُ بالاسم أوّلًا (القالبُ يسمّي الورقة بعنوان الفحص)، ثم بمحتوى صفّ المفاتيح.
    const byName = TEMPLATE_SHEETS.find((s) => s.titleAr === grid.sheetName.trim());
    const candidates = byName ? [byName] : TEMPLATE_SHEETS.filter((s) => !claimed.has(s));
    /*
     * ‏**أفضلُ مرشَّحٍ لا أوّلُ مرشَّحٍ ينجح.**
     *
     * ‏كان يُؤخذ أوّلُ قالبٍ يقرأ الورقة، فيكفيه مفتاحان. وأعمدةُ العلبة الثلاثة
     * (`m_c` · `m_cws` · `m_cs`) ‏تتكرّر في الرطوبة وبروكتور وأتربرغ — فورقةُ حدود
     * ‏أتربرغ أعاد الفنيّ تسميتها تُقرأ **رطوبةً** ويُنشأ لها فحصٌ من نوعٍ آخر، بلا خطأ
     * ‏ولا إنذار. فصار الاختيارُ بعدد الأعمدة المتطابقة: أتربرغ خمسة والرطوبة ثلاثة.
     */
    let parsed: ParsedSheet | null = null;
    let bestScore = -1;
    for (const s of candidates) {
      const p = parseSheet(grid, s);
      if (!p) continue;
      const score = p.matchedColumns * 10 + (p.payload.rows.length > 0 || p.skippedExamples > 0 ? 1 : 0);
      if (score > bestScore) { bestScore = score; parsed = p; }
    }
    if (!parsed) { if (!isGuideSheet(grid)) unrecognizedSheets.push(grid.sheetName); continue; }
    /*
     * ‏ورقةٌ بلا صفٍّ واحدٍ معبَّأ ليست خطأً — هي ورقةُ فحصٍ لم يُجرَ. **إلّا** أن تكون
     * ‏صفوفُها موجودةً ومرفوضةً كلُّها لأنّ عمودها الفارز مجهول: هذه ورقةٌ عمِل فيها
     * ‏الفنيّ ولم يُقرأ منها شيء، وصمتُها عنه أسوأ من رفضها.
     */
    if (parsed.payload.rows.length === 0 && parsed.unroutedRows === 0) continue;
    claimed.add(parsed.sheet);
    sheets.push(parsed);
  }

  return { sheets, unrecognizedSheets };
}

/** ‏ورقةُ الشرح ليست بياناتٍ ناقصة — لا تُبلَّغ كورقةٍ مجهولة. */
function isGuideSheet(grid: Grid): boolean {
  return grid.sheetName.trim() === "كيف يُعبَّأ";
}
