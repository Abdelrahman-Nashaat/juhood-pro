import "server-only";
import * as echarts from "echarts";
import type { EChartsOption } from "echarts";
import { Resvg } from "@resvg/resvg-js";
import { chartsFor } from "@/lib/tests/charts";
import { logWarn } from "@/lib/observability/log";
import { chartFontOptions, CHART_FONT_FAMILY, CHART_FONT_PATH } from "./chart-font";
import { staticLegendOption } from "./chart-legend";

/**
 * Server-side chart rendering for exports (decision G). ECharts SSR (no DOM) → SVG (vector,
 * for PDF/print) → resvg PNG data-URI (for Word/DOCX). Reuses the SAME option builders as the
 * on-screen charts so exported figures match. resvg is Vercel-friendly (native + WASM fallback).
 */
/**
 * ‏**تطبيعُ الخيار قبل الرسم على الخادم — لأنّ المطبوع وسطٌ آخر.**
 *
 * ‏١) `textStyle`: راسمُ SVG في echarts يكتب `Microsoft YaHei` افتراضًا (خطٌّ صينيّ لا
 * ‏يشكّل العربية وغيرُ موجودٍ على Linux). فرضُها هنا يُصلح **كلّ** مخطّط، الحاليَّ والقادم.
 *
 * ‏٢) `legend.type`: وسيلةُ إيضاحٍ من نوع `scroll` تعرض صفحةً واحدةً وسهمَي تصفّح. وهذا
 * ‏مقبولٌ على الشاشة حيث يُنقَر السهم — أمّا في **صورةٍ ساكنة داخل تقرير أو ملفّ Word
 * ‏فالسهم ميّت وبقيّة البنود مفقودةٌ إل الأبد**. قِسْتُها على منحنى الدك: ٤ بنودٍ ظاهرة
 * ‏من ٦، والباقي خلف «1/3». فتُحوَّل إل `plain` لتلتفّ في أسطر.
 *
 * ‏٣) `grid.top`: والالتفافُ بلا مساحةٍ يضع السطر الثاني **فوق** منطقة الرسم. فيُقدَّر عددُ
 * ‏الأسطر من عدد البنود وعرض اللوحة، ويُنزَّل الرسم بقدرها.
 *
 * ‏٤) `grid.right`: تسميةُ خطّ المرجع تُرسم خارج الشبكة يمينًا فتُقصّ («1.9» ← «1.9|»).
 */
function ssrNormalize(option: EChartsOption, width: number): EChartsOption {
  const o = option as Record<string, unknown>;
  const legend = o.legend as Record<string, unknown> | undefined;
  const grid = (o.grid as Record<string, number> | undefined) ?? {};

  /*
   * ‏الرصُّ والتحويل في `chart-legend` — **الدالّة نفسُها** التي يستدعيها الراسمُ
   * ‏المتصفّحيّ لكلّ مخطّطٍ داخل `#report`. ونسختان تتباعدان هي بعينها العلّة التي
   * ‏أُصلحت هنا مرّةً وبقيت في المطبوع: رأيتُ «1/5» وسهمين مطبوعَين في أوّل PDF.
   */
  const shared = legend ? (staticLegendOption(option, width) as Record<string, unknown>) : null;
  const gridTop = shared ? (shared.grid as Record<string, number>).top : grid.top;
  const normLegend = shared ? (shared.legend as Record<string, unknown>) : undefined;

  return {
    ...o,
    textStyle: { ...(o.textStyle as object), fontFamily: CHART_FONT_FAMILY },
    ...(normLegend ? { legend: normLegend } : {}),
    grid: { ...grid, ...(gridTop != null ? { top: gridTop } : {}), right: Math.max(grid.right ?? 0, 46) },
  } as EChartsOption;
}

/**
 * ‏عرضُ التصدير الافتراضي ٩٠٠ بكسل بينما تُعرض الصورة بعرض ٦٤٠ في الوثيقة: الفائضُ
 * ‏يشتري حدّةً في الطباعة **وسعةً لوسيلة الإيضاح العربية** التي يقيسها echarts أضيقَ
 * ‏من حقيقتها. ولا يكلّف شيئًا — الصورة تُصغَّر عند العرض.
 */
/**
 * ‏**قياسُ ارتفاع وسيلة الإيضاح بدل تقديره.**
 *
 * ‏كلُّ تقديرٍ لعرض بندٍ عربيّ جرّبناه أخطأ: الثابتُ ١٩٠ بكسل حشرَ بندين في مكانِ أربعة،
 * ‏والتقديرُ من عدد المحارف أخطأ في الجهة الأخرى. وecharts نفسها تقيس العربية قياسًا
 * ‏لا نستطيع محاكاته من الخارج.
 *
 * ‏فالحلُّ ألّا نقدّر: يُرسَم المخطّط مرّة، ويُقرأ من الـSVG الناتج **الموضعُ الحقيقيّ**
 * ‏لآخر بندٍ رسمته echarts، ثم يُعاد الرسمُ بمنطقةِ رسمٍ تبدأ تحته. الرسمُ الأوّل
 * ‏لا يُعرَض، والثاني وحده يخرج.
 */
function legendBottom(svg: string): number | null {
  let bottom: number | null = null;
  // ‏كلُّ بندٍ مجموعةٌ منقولة بـ`translate(x y)`، ونصُّه على y ثابتة داخلها.
  const re = /<text[^>]*y="([\d.]+)"[^>]*transform="translate\(([-\d.]+)[ ,]+([-\d.]+)\)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg)) !== null) {
    const y = Number(m[1]) + Number(m[3]);
    // ‏نصوصُ المحاور تقع أسفل اللوحة؛ يُقتصر على النصف العلويّ حيث الإيضاح.
    if (Number.isFinite(y) && y < 200 && (bottom == null || y > bottom)) bottom = y;
  }
  return bottom;
}

export function optionToSvg(option: EChartsOption, width = 900, height = 400): string {
  const render = (opt: EChartsOption): string => {
    const chart = echarts.init(null, null, { renderer: "svg", ssr: true, width, height });
    chart.setOption(opt);
    const svg = chart.renderToSVGString();
    chart.dispose();
    return svg;
  };

  const normalized = ssrNormalize(option, width);
  const first = render(normalized);

  const o = normalized as Record<string, unknown>;
  if (!o.legend) return first;
  const grid = (o.grid as Record<string, number> | undefined) ?? {};
  const bottom = legendBottom(first);
  // ‏سطرُ البند نصفُ ارتفاعه فوق مركزه؛ ١٦ بكسل تحته تفصله عن أعلى منطقة الرسم.
  const needed = bottom == null ? null : Math.ceil(bottom + 16);
  if (needed == null || needed <= (grid.top ?? 0)) return first;
  return render({ ...o, grid: { ...grid, top: needed } } as EChartsOption);
}

let fontWarned = false;

export function optionToPngDataUrl(option: EChartsOption, width = 900, height = 400): string {
  const svg = optionToSvg(option, width, height);
  const { font, missing } = chartFontOptions();
  if (missing && !fontWarned) {
    fontWarned = true;
    // ‏غيابُ الخطّ لا يُبتلع: مخرَجُه عربيةٌ مربّعاتٌ في وثيقةٍ تذهب لعميل.
    logWarn("chart_image.font_missing", { path: CHART_FONT_PATH });
  }
  const png = new Resvg(svg, { fitTo: { mode: "width", value: width }, font }).render().asPng();
  return `data:image/png;base64,${Buffer.from(png).toString("base64")}`;
}

type Summary = Record<string, unknown>;

/**
 * ‏خيارات المخطّطات العلمية لهذا الفحص — تُقرأ من **السجلّ الواحد** `lib/tests/charts.ts`،
 * ‏وهو نفسه الذي تقرأ منه الشاشة. كان هنا مفتاحُ `switch` ثانٍ انحرف عن الوحدات فأخفى
 * ‏أربعة مخطّطات عن العميل؛ التفصيل في رأس السجلّ.
 */
export function testChartOptions(testKey: string, summary: Summary): EChartsOption[] {
  return chartsFor(testKey, summary).map((c) => c.option);
}

/** ‏عناوين المخطّطات المتاحة فعلًا لهذه البيانات — ليقول المطبوع ما الذي رسمه. */
export function testChartTitles(testKey: string, summary: Summary): string[] {
  return chartsFor(testKey, summary).map((c) => c.def.titleAr);
}

export function customChartOption(
  chartType: "line" | "bar", categories: string[], series: { name: string; color?: string; data: number[] }[],
): EChartsOption {
  return {
    animation: false,
    legend: { bottom: 0, textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 20, top: 20, bottom: 44 },
    xAxis: { type: "category", data: categories, axisLabel: { fontSize: 10 } },
    yAxis: { type: "value", axisLabel: { fontSize: 10 } },
    series: series.map((s) => ({
      name: s.name, type: chartType, data: s.data,
      ...(s.color ? { itemStyle: { color: s.color }, lineStyle: { color: s.color } } : {}),
    })),
  };
}
