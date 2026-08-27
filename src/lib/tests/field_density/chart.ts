import type { EChartsOption } from "echarts";
import { arLegend } from "@/lib/tests/chart-legend";

type Point = {
  point_no: string;
  dry_density: number | null;
  rc: number | null;
  w_percent: number | null;
  passed: boolean | null;
  w_passed: boolean | null;
};

type Summary = {
  points?: Point[];
  mdd_ref?: number | null;
  omc_ref?: number | null;
  required_rc?: number | null;
  moisture_window?: [number, number] | null;
  moisture_tolerance?: number | null;
};

const NAVY = "#01122c";
const GOLD = "#c9a24b";
const GREEN = "#16a34a";
const RED = "#dc2626";
const GREY = "#94a3b8";

/** ‏رقمٌ مقرَّبٌ لأسفل إل أقرب مضاعفٍ لـ`step` — لتثبيت حدّ المحور على قيمةٍ مقروءة. */
function floorTo(v: number, step: number) {
  return Math.floor(v / step) * step;
}

/**
 * ‏**نسبة الدك لكل نقطة، مقابل الحدّ المطلوب.**
 *
 * ‏هذا بالضبط ما يحاجّ به كشفُ الكثافة الحقلية: هل بلغت كلُّ نقطةٍ الحدَّ أم لا. وكان
 * ‏الكشف يخرج بلا مخطّطٍ إطلاقًا — وهو أحدُ تقريرَي م. حمزة الحقيقيَّين.
 *
 * ‏**عن قطع المحور الرأسي:** نسب الدك تتجمّع بين ٩٠ و١٠٠٪، فمحورٌ يبدأ من الصفر يسحق
 * ‏الفرق بين «مطابق» و«راسب» إل بضعة بكسلات. ولذلك يبدأ المحور عند مضاعفٍ لـ٥ تحت
 * ‏أدنى عمودٍ وتحت الحدّ المطلوب معًا — والحدّ نفسه مرسومٌ خطًّا مسمّى، فلا يُقرأ العمود
 * ‏إلّا منسوبًا إليه. القطعُ هنا شرطُ القراءة لا تضخيمُها.
 */
export function fieldDensityRcChartOption(summary: Summary): EChartsOption | null {
  const pts = (summary.points ?? []).filter((p) => p.rc != null);
  if (!pts.length) return null;

  const required = summary.required_rc ?? null;
  const values = pts.map((p) => p.rc as number);
  const lo = Math.min(...values, ...(required != null ? [required] : []));
  const axisMin = Math.max(0, floorTo(lo - 5, 5));

  return {
    grid: { left: 54, right: 18, top: required != null ? 44 : 30, bottom: 34 },
    tooltip: { trigger: "axis" },
    xAxis: {
      type: "category",
      data: pts.map((p) => `نقطة ${p.point_no}`),
      axisLabel: { fontSize: 11 },
    },
    yAxis: {
      type: "value",
      name: "نسبة الدك RC (%)",
      nameGap: 38,
      min: axisMin,
      scale: false,
      axisLabel: { fontSize: 10 },
    },
    series: [
      {
        name: "نسبة الدك",
        type: "bar",
        barMaxWidth: 46,
        data: pts.map((p) => ({
          value: p.rc,
          // ‏لونٌ رماديّ حين لا حكم — لا يُوهَم القارئ بنجاحٍ لم يُقرَّر.
          itemStyle: { color: p.passed == null ? GREY : p.passed ? GREEN : RED },
        })),
        label: { show: true, position: "top", fontSize: 11, formatter: "{c}%" },
        ...(required != null
          ? {
              markLine: {
                silent: true,
                symbol: "none",
                lineStyle: { type: "dashed", color: NAVY, width: 2 },
                label: { formatter: `الحد المطلوب ${required}%`, position: "insideEndTop", fontSize: 11 },
                data: [{ yAxis: required }],
              },
            }
          : {}),
      },
    ],
  } as EChartsOption;
}

/**
 * ‏**رطوبة كل نقطة داخل نافذة الرطوبة المثلى.**
 *
 * ‏رسوبُ الرطوبة يُسقِط الحكم ولو نجحت الكثافة (تُدَكّ المادّة خارج مداها فتبلغ الكثافة
 * ‏لحظتَها ثمّ تهبط) — وهو معيارُ قبولٍ كامل لا يظهر في أيّ رسم. يُرسم فقط حين تكون
 * ‏النافذة معلنة؛ وإلّا فلا مخطّط، لا مخطّطٌ فارغ.
 */
export function fieldDensityMoistureChartOption(summary: Summary): EChartsOption | null {
  const win = summary.moisture_window ?? null;
  const omc = summary.omc_ref ?? null;
  const pts = (summary.points ?? []).filter((p) => p.w_percent != null);
  if (!win || omc == null || !pts.length) return null;

  const [wLo, wHi] = win;
  const vals = pts.map((p) => p.w_percent as number);
  const pad = Math.max(1, (wHi - wLo) * 0.6);

  return {
    grid: { left: 54, right: 18, top: 44, bottom: 34 },
    tooltip: { trigger: "axis" },
    legend: arLegend(),
    xAxis: {
      type: "category",
      data: pts.map((p) => `نقطة ${p.point_no}`),
      axisLabel: { fontSize: 11 },
    },
    yAxis: {
      type: "value",
      name: "الرطوبة w (%)",
      nameGap: 38,
      min: Math.max(0, Math.min(...vals, wLo) - pad),
      max: Math.max(...vals, wHi) + pad,
      axisLabel: { fontSize: 10 },
    },
    series: [
      {
        name: "رطوبة النقطة",
        type: "bar",
        barMaxWidth: 46,
        data: pts.map((p) => ({
          value: p.w_percent,
          itemStyle: { color: p.w_passed == null ? GREY : p.w_passed ? GREEN : RED },
        })),
        label: { show: true, position: "top", fontSize: 11, formatter: "{c}%" },
        markArea: {
          silent: true,
          itemStyle: { color: "rgba(201,162,75,0.16)" },
          label: { show: true, formatter: `النافذة المسموحة ${wLo}–${wHi}%`, fontSize: 10, color: NAVY, position: "insideTop" },
          data: [[{ yAxis: wLo }, { yAxis: wHi }]],
        },
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { type: "dashed", color: GOLD, width: 2 },
          label: { formatter: `الرطوبة المثلى ${omc}%`, position: "insideEndBottom", fontSize: 11 },
          data: [{ yAxis: omc }],
        },
      },
    ],
  } as EChartsOption;
}
