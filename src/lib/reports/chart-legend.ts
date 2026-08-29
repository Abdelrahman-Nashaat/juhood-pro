import type { EChartsOption } from "echarts";

/**
 * ‏**وسيلةُ الإيضاح في وثيقةٍ ساكنة — بلا أسهم، وبكلّ بنودها.**
 *
 * ‏`legend.type: "scroll"` تعرض صفحةً واحدة وسهمَي تصفّح ورقمًا مثل «1/5». وهذا مقبولٌ
 * ‏على الشاشة حيث يُنقر السهم — أمّا في **وثيقةٍ تُطبع أو تُصدَّر فالسهمُ ميّت وبقيّة
 * ‏البنود مفقودةٌ إلى الأبد**.
 *
 * ‏والعيبُ أُصلح مرّةً في مسار التصدير (`chart-image` للـWord وExcel) وبقي في **المطبوع**:
 * ‏رأيتُه بعيني في أوّل PDF يخرج من الإنتاج — منحنى «الهبوط مقابل الزمن» يحمل «1/5»
 * ‏وسهمين مطبوعين في وثيقةٍ تخرج لعميل. إصلاحٌ في راسمٍ واحد من راسمَين هو بعينه
 * ‏`feedback-fix-the-measure-not-the-component`. فصار التحويل **دالّةً واحدة** يستدعيها
 * ‏الراسمان: الخادميّ للتصدير، والمتصفّحيّ لكلّ مخطّطٍ داخل `#report`.
 *
 * ‏والالتفافُ بلا مساحةٍ يضع السطر الثاني **فوق** منطقة الرسم، فيُقدَّر عددُ الأسطر من
 * ‏أطوال الأسماء وعرض اللوحة ويُنزَّل الرسم بقدرها. والتقديرُ من الاسم لا ثابتٌ لكلّ بند:
 * ‏بندٌ اسمه «حد أعلى — MOT Base Course Class A» يقارب ٣٠٠ بكسل، فثابتُ ١٩٠ حشر بندين
 * ‏في مكان أربعة وتراكب النصُّ على النصّ.
 */

/** ‏أيقونة + فجوة، ثمّ عرضُ المحرف عند Cairo/12px — قياسٌ لا تخمين. */
const ENTRY_PAD = 40;
const PER_CHAR = 7;

/** ‏أسماءُ بنود الإيضاح، من `legend.data` أو من أسماء السلاسل. */
function legendNames(o: Record<string, unknown>, legend: Record<string, unknown>): string[] {
  if (Array.isArray(legend.data)) {
    return (legend.data as unknown[]).map((d) => (typeof d === "string" ? d : String((d as { name?: string })?.name ?? "")));
  }
  if (Array.isArray(o.series)) {
    return (o.series as { name?: string }[]).filter((x) => x && typeof x.name === "string").map((x) => x.name!);
  }
  return [];
}

/** ‏عددُ الأسطر التي ستشغلها البنود عند عرضٍ معلوم — رصٌّ جشعٌ كما ترصّه echarts. */
export function legendRows(names: string[], legendWidth: number): number {
  if (!names.length) return 0;
  let rows = 1;
  let used = 0;
  for (const n of names) {
    const w = ENTRY_PAD + n.length * PER_CHAR;
    if (used > 0 && used + w > legendWidth) { rows += 1; used = w; } else { used += w; }
  }
  return rows;
}

/**
 * ‏كم بكسلًا تحتاجه اللوحة **زيادةً** حين يلتفّ الإيضاح؟
 *
 * ‏تنزيلُ `grid.top` وحدَه داخل ارتفاعٍ ثابت **يضغط منطقة الرسم**: رأيتُها بعيني في
 * ‏PDF بعد إزالة المصفِّح — خمسةُ بنودٍ في ثلاثة أسطر، والمنحنى انضغط في شريطٍ لا
 * ‏يُقرأ. فالأسطرُ الزائدة تُضاف إلى **ارتفاع الحاوية** لا إلى إزاحة الشبكة وحدها.
 */
export function legendExtraHeight(option: EChartsOption, width: number): number {
  const o = option as Record<string, unknown>;
  const legend = o.legend as Record<string, unknown> | undefined;
  if (!legend) return 0;
  const rows = legendRows(legendNames(o, legend), Math.max(120, width - 40));
  return Math.max(0, rows - 1) * 27;
}

/**
 * ‏يُعيد الخيار وقد صار إيضاحُه ساكنًا كاملًا، ومنطقةُ الرسم منزَّلةً بقدر أسطره.
 * ‏وبلا `legend` يُعاد الخيار كما هو — لا تُخترع وسيلةُ إيضاحٍ لمخطّطٍ لا يريدها.
 */
export function staticLegendOption(option: EChartsOption, width: number): EChartsOption {
  const o = option as Record<string, unknown>;
  const legend = o.legend as Record<string, unknown> | undefined;
  if (!legend) return option;

  const grid = (o.grid as Record<string, number> | undefined) ?? {};
  const legendWidth = Math.max(120, width - 40);
  const rows = Math.max(legendRows(legendNames(o, legend), legendWidth), 1);

  return {
    ...o,
    // ‏العرضُ يُثبَّت على ما رُصَّ عليه، وإلّا رصّته echarts رصًّا آخر.
    legend: { ...legend, type: "plain", width: legendWidth },
    grid: { ...grid, top: Math.max(grid.top ?? 0, 20 + rows * 27) },
  } as EChartsOption;
}
