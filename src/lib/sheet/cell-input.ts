/**
 * ‏**ما يُكتب في خليّة — مطبِّعٌ واحد لكلّ الأسطح.**
 *
 * ‏كان المطبِّعُ اثنين: واحدٌ في `field-import/to-raw.ts` يقرأ الفاصلة العشرية العربية
 * `٫` ‏وفاصلة الآلاف والأرقام العربية-الهندية والفارسية، وآخرُ داخل `live-sheet.tsx`
 * ‏يقرأ الأرقام `٠-٩` **ولا يقرأ `٫`**. والأثرُ ليس تجميليًّا: الفنّيُّ بلوحةٍ عربية يكتب
 * `1٫67` ‏فيقبلها **الملفُّ المرفوع** وترفضها **الشاشة** — ورفضًا صامتًا (لا تُحوَّل صفرًا،
 * ‏فلا يُكتب شيء ولا يُقال شيء). نفسُ المنتج يعطي جوابين للمدخل الواحد.
 *
 * ‏فصار هنا، ويستورده الجميع: الجدولُ على الشاشة، ومستوردُ ملفّ الحقل، ولصقُ الكتلة من
 * ‏إكسل. و`to-raw` يُعيد تصديره فلا يتغيّر مستدعٍ واحد.
 *
 * ‏**والصفرُ الصامت ممنوع:** ما ليس رقمًا يعود `null` لا `0`. صفرٌ مخترَع هو عينُ العطب
 * ‏الذي رفع نسبة دكٍّ راسبة إلى «مطابق» في إكسل المختبر.
 */

export type CellValue = string | number | boolean | null | undefined;

/**
 * ‏تحويلُ خليّةٍ إلى رقم. أرقامُ إكسل أرقامٌ أصلًا، لكنّ اللصق اليدويّ والكتابةَ بلوحةٍ
 * ‏عربية يُنتجان نصًّا قد يحمل فاصلةَ آلاف أو أرقامًا عربية-هندية أو فارسية أو مسافةً
 * ‏غير فاصلة — وكلُّها تُقرأ `NaN` بلا هذا.
 */
export function parseCellNumber(v: CellValue): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const normalized = v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)) // ٠-٩
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)) // ۰-۹ (فارسية)
    .replace(/[٫٬]/g, (d) => (d === "٫" ? "." : "")) // الفاصلة العشرية العربية / فاصلة الآلاف
    .replace(/[,\s  ]/g, "")
    .trim();
  if (!normalized) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/**
 * ‏**كتلةٌ مُلصَقة من إكسل.** الحافظةُ تحمل TSV: أعمدةٌ بـ`\t` وصفوفٌ بسطرٍ جديد. وإكسل
 * ‏يلفّ الخليّةَ التي فيها سطرٌ جديد بعلامتَي اقتباس ويضاعف الاقتباس داخلها — فتحليلٌ
 * ‏بـ`split("\n")` يشطر الخليّةَ الواحدة صفَّين ويُزيح كلَّ ما بعدها.
 *
 * ‏والإزاحةُ هي الخطر بعينه: عمودٌ مُزاح ينشئ قياساتٍ في الحقول الخطأ **بلا رسالةِ خطأ**.
 */
export function parseClipboardGrid(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === "") { quoted = true; continue; }
    if (ch === "\t") { row.push(cell); cell = ""; continue; }
    if (ch === "\r") continue;
    if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; continue; }
    cell += ch;
  }
  /*
   * ‏السطرُ الختاميّ `\n` يخلّف صفًّا وهميًّا `[""]`. وكان يُحذف بقاعدة «احذف كلَّ صفٍّ
   * ‏أخيرٍ كلُّ خلاياه فراغ» — وهي تبتلع أيضًا **لصقةً مقصودةً لمسح خليّة**: من مسح خانةً
   * ‏في إكسل ولصقها يقصد مسحَها، فتُتخطّى بلا أن يُقال شيء.
   * ‏فالحذفُ الآن للأثر البنيويّ وحده: صفٌّ لم يُكتب فيه شيء أصلًا بعد فاصلِ سطر.
   */
  if (!(rows.length > 0 && row.length === 0 && cell === "")) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/**
 * ‏**نسخٌ إلى الحافظة بصيغةٍ يفهمها إكسل.** يُلفّ ما فيه فاصلٌ أو سطرٌ جديد باقتباس،
 * ‏وإلّا خرجت الكتلةُ من عندنا مُزاحةً عنده — وهو نفسُ عطب اللصق في الاتّجاه المعاكس.
 */
export function toClipboardGrid(rows: (string | number | null)[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = c == null ? "" : String(c);
          return /[\t\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join("\t"),
    )
    .join("\n");
}
