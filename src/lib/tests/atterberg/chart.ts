import type { EChartsOption } from "echarts";
import { arLegend } from "@/lib/tests/chart-legend";

type Summary = {
  ll?: number | string | null;
  pi?: number | string | null;
  ll_trials?: { blows: number; w: number }[];
  flow_fit?: { m: number; b: number } | null;
};
const NAVY = "#01122c";
const GOLD = "#c9a24b";

/** Casagrande plasticity chart: A-line, U-line, LL=50 divider, and the soil point. */
export function plasticityChartOption(summary: Summary): EChartsOption {
  const ll = typeof summary.ll === "number" ? summary.ll : null;
  const pi = typeof summary.pi === "number" ? summary.pi : null;
  return {
    grid: { left: 48, right: 16, top: 28, bottom: 44 },
    legend: arLegend(),
    tooltip: { trigger: "item" },
    /*
     * ‏`showMaxLabel`: عند عرض الطباعة يُخفي echarts آخرَ تسميةٍ إن ضاقت — فاختفى
     * ‏«100» من محور حد السيولة على الورقة، وهو حدُّ المحور المعلَن.
     */
    xAxis: { type: "value", name: "حد السيولة LL", min: 0, max: 100, nameLocation: "middle", nameGap: 26, axisLabel: { showMaxLabel: true } },
    yAxis: { type: "value", name: "معامل اللدونة PI", min: 0, max: 60, nameLocation: "middle", nameGap: 34, axisLabel: { showMaxLabel: true } },
    /*
     * ‏**أسماءٌ قصيرة في وسيلة الإيضاح — والمعادلتان في ملاحظات الكشف.**
     *
     * ‏كانت «خط A: PI=0.73(LL−20)» و«خط U: PI=0.9(LL−8)»، وأربعةُ بنودٍ بهذا الطول لا
     * ‏تسع عرضَ المخطّط عند الطباعة (٣٤٠ بكسل بدل ٣٦٩)، فيُسقط echarts البندَ الرابع
     * ‏بلا إنذار: «LL=50» موجودٌ على الشاشة وغائبٌ عن الورقة — تحقّقتُ بأن نصّه ليس في
     * ‏ملفّ الـPDF أصلًا. والمعادلتان لا تضيعان: تُطبعان نصًّا في كتلة الملاحظات.
     */
    series: [
      { name: "خط A", type: "line", showSymbol: false, data: [[20, 0], [100, 58.4]], lineStyle: { color: NAVY, width: 2 } },
      { name: "خط U", type: "line", showSymbol: false, data: [[8, 0], [75.5, 60.75]], lineStyle: { color: "#e65100", type: "dashed", width: 1.4 } },
      { name: "LL = 50", type: "line", showSymbol: false, data: [[50, 0], [50, 60]], lineStyle: { color: "#9aa6b2", type: "dotted", width: 1 } },
      ...(ll != null && pi != null
        ? [{ name: "العينة", type: "scatter" as const, symbol: "diamond", symbolSize: 14, data: [[ll, pi]], itemStyle: { color: GOLD } }]
        : []),
    ],
  } as EChartsOption;
}

/** Flow curve (multipoint): water content vs log(blows) with LL read at 25 blows. */
export function flowChartOption(summary: Summary): EChartsOption | null {
  const trials = (summary.ll_trials ?? []).filter((t) => t.blows > 0);
  if (trials.length < 2 || !summary.flow_fit) return null;
  const ns = trials.map((t) => t.blows);
  const lo = Math.min(...ns, 20), hi = Math.max(...ns, 30);
  const fit = summary.flow_fit;
  const line: number[][] = [];
  for (let n = lo; n <= hi; n += 1) line.push([n, fit.m * Math.log10(n) + fit.b]);
  return {
    grid: { left: 50, right: 16, top: 28, bottom: 44 },
    legend: arLegend(),
    tooltip: { trigger: "item" },
    xAxis: { type: "log", name: "عدد الضربات N", nameLocation: "middle", nameGap: 26 },
    yAxis: { type: "value", name: "المحتوى الرطوبي w (%)", scale: true, nameLocation: "middle", nameGap: 36 },
    series: [
      { name: "خط السيولة", type: "line", showSymbol: false, data: line, lineStyle: { color: NAVY, width: 2 },
        /*
         * ‏تسميةُ خطّ N=25 **داخل الرسم أسفله** لا فوقه: موضعُها الافتراضي أعلى
         * ‏الخطّ، وهو الشريطُ نفسه الذي تشغله وسيلةُ الإيضاح — فطُبعت على الورقة
         * ‏فوق كلمة «خط السيولة».
         */
        markLine: {
          silent: true, symbol: "none", lineStyle: { color: GOLD, type: "dashed" },
          data: [{ xAxis: 25 }],
          label: { formatter: "N=25", position: "insideEndBottom", color: "#8a6d1f", fontSize: 10 },
        } },
      { name: "التجارب", type: "scatter", symbolSize: 9, data: trials.map((t) => [t.blows, t.w]), itemStyle: { color: GOLD } },
    ],
  } as EChartsOption;
}
