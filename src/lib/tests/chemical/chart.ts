import type { EChartsOption } from "echarts";

type Summary = { so4_pct?: number | null; exposure_class?: string | null };

const NAVY = "#01122c";
const GOLD = "#c9a24b";

/**
 * ‏نطاقات فئة التعرّض الكبريتي — العتبات ٠٫١٠ / ٠٫٢٠ / ٢٫٠٠٪ متطابقة بين
 * ‏ACI 318-19 Table 19.3.1.1 و SBC 304 §4.3/§19.3 (مُتحقَّق منها في `chemical/calc.ts`).
 */
const BANDS: { cls: string; lo: number; hi: number; color: string }[] = [
  { cls: "S0", lo: 0.01, hi: 0.1, color: "rgba(22,163,74,0.20)" },
  { cls: "S1", lo: 0.1, hi: 0.2, color: "rgba(202,138,4,0.20)" },
  { cls: "S2", lo: 0.2, hi: 2.0, color: "rgba(234,88,12,0.22)" },
  { cls: "S3", lo: 2.0, hi: 20, color: "rgba(220,38,38,0.24)" },
];

/**
 * ‏**الكبريتات المقيسة على سلّم فئات التعرّض.**
 *
 * ‏ليست زينة: هذه الفئة هي التي تُملي نوع الأسمنت وw/cm لأساسات العميل. وكان التحليل
 * ‏الكيميائي يخرج بلا أيّ مخطّط، فيقرأ العميل رقمًا مجرّدًا (`0.34%`) لا يعرف أين يقع منه.
 *
 * ‏السلّم لوغاريتميّ لأنّ العتبات تمتدّ على نحو قرنٍ ونصف من المقادير (٠٫١ ← ٢٫٠)؛
 * ‏وبسلّمٍ خطّي ينسحق S0 وS1 في شعرةٍ عند الأصل.
 */
export function sulfateExposureChartOption(summary: Summary): EChartsOption | null {
  const so4 = summary.so4_pct ?? null;
  if (so4 == null || so4 <= 0) return null;
  const cls = summary.exposure_class ?? null;

  return {
    grid: { left: 92, right: 24, top: 30, bottom: 46 },
    tooltip: { trigger: "axis" },
    xAxis: {
      type: "log",
      name: "الكبريتات الذائبة SO₄ (٪ بالكتلة)",
      nameLocation: "middle",
      nameGap: 30,
      min: 0.01,
      max: 20,
      axisLabel: { fontSize: 10, formatter: (v: number) => String(v) },
    },
    yAxis: { type: "category", data: ["العيّنة"], axisLabel: { fontSize: 11 } },
    series: [
      {
        name: "الكبريتات المقيسة",
        type: "scatter",
        symbolSize: 20,
        symbol: "diamond",
        data: [[so4, 0]],
        itemStyle: { color: NAVY, borderColor: GOLD, borderWidth: 2 },
        label: {
          show: true,
          position: "top",
          fontSize: 12,
          fontWeight: "bold",
          color: NAVY,
          formatter: cls ? `${so4}٪ — ${cls}` : `${so4}٪`,
        },
        markArea: {
          silent: true,
          label: { show: true, fontSize: 11, fontWeight: "bold", color: NAVY, position: "insideTop" },
          data: BANDS.map((b) => [
            { xAxis: b.lo, itemStyle: { color: b.color }, label: { formatter: b.cls } },
            { xAxis: b.hi },
          ]),
        },
      },
    ],
  } as EChartsOption;
}
