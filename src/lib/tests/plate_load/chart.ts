import type { EChartsOption } from "echarts";
import { arLegend } from "@/lib/tests/chart-legend";

type Summary = {
  curve?: { q: number; s: number }[];
  unload_curve?: { q: number; s: number }[];
  time_series?: { stage: number; q: number | null; readings: { t_min: number; s_mm: number }[] }[];
};
const NAVY = "#01122c";
const GOLD = "#c9a24b";
const RED = "#dc2626";

/** Load–settlement curve (+ unloading cycle when recorded): pressure X, settlement Y (downward). */
export function plateLoadChartOption(summary: Summary): EChartsOption {
  const data = (summary.curve ?? []).map((p) => [p.q, p.s]);
  const unload = (summary.unload_curve ?? []).map((p) => [p.q, p.s]);
  const series: object[] = [
    {
      name: "التحميل", type: "line", data, symbolSize: 7,
      lineStyle: { color: NAVY, width: 2.5 }, itemStyle: { color: GOLD },
      markLine: { silent: true, symbol: "none", lineStyle: { type: "dashed", color: GOLD }, data: [{ yAxis: 1.25 }, { yAxis: 25 }], label: { formatter: (p: { value: number }) => `${p.value}mm` } },
    },
  ];
  if (unload.length) {
    series.push({
      name: "الرفع", type: "line", data: unload, symbolSize: 6, symbol: "diamond",
      lineStyle: { color: RED, width: 2, type: "dashed" }, itemStyle: { color: RED },
    });
  }
  return {
    // محور الإجهاد أعلى الرسم والهبوط نازلًا — نفس اتجاه منحنى كشف المختبر المعتمد.
    grid: { left: 54, right: 18, top: unload.length ? 64 : 44, bottom: 24 },
    tooltip: { trigger: "axis" },
    legend: unload.length ? arLegend() : undefined,
    xAxis: { type: "value", name: "الضغط q (kN/m²)", nameLocation: "middle", nameGap: 28, scale: true, position: "top" },
    yAxis: { type: "value", name: "الهبوط s (مم)", inverse: true, nameLocation: "middle", nameGap: 38, scale: true },
    series,
  } as EChartsOption;
}

/** Ks distribution: secant modulus q/(s/1000) per stage vs pressure. */
export function plateLoadKsChartOption(summary: Summary): EChartsOption {
  const data = (summary.curve ?? [])
    .filter((p) => p.s > 0)
    .map((p) => [p.q, Math.round(p.q / (p.s / 1000))]);
  return {
    grid: { left: 70, right: 18, top: 30, bottom: 46 },
    tooltip: { trigger: "axis" },
    xAxis: { type: "value", name: "الضغط q (kN/m²)", nameLocation: "middle", nameGap: 28, scale: true },
    yAxis: { type: "value", name: "Ks (kN/m³)", nameLocation: "middle", nameGap: 52, scale: true },
    series: [{
      name: "معامل رد الفعل عند كل مرحلة", type: "line", data, symbolSize: 7,
      lineStyle: { color: GOLD, width: 2.5 }, itemStyle: { color: NAVY },
    }],
  } as EChartsOption;
}

/** Settlement–time curves, one line per load stage (slow / maintained-load procedure). */
export function plateLoadTimeChartOption(summary: Summary): EChartsOption {
  const palette = [NAVY, GOLD, "#3b82f6", "#16a34a", RED, "#7c3aed", "#0891b2", "#ea580c"];
  const series = (summary.time_series ?? []).map((st, i) => ({
    name: `مرحلة ${st.stage}${st.q != null ? ` (${st.q} kPa)` : ""}`,
    type: "line" as const,
    data: st.readings.map((r) => [r.t_min, r.s_mm]),
    symbolSize: 6,
    lineStyle: { color: palette[i % palette.length], width: 2 },
    itemStyle: { color: palette[i % palette.length] },
  }));
  return {
    grid: { left: 54, right: 18, top: 34, bottom: 46 },
    tooltip: { trigger: "axis" },
    legend: arLegend({ type: "scroll" }),
    xAxis: { type: "value", name: "الزمن (دقيقة)", nameLocation: "middle", nameGap: 28 },
    // ‏`nameLocation: "middle"` كما في شقيقَيه: بدونها يذهب اسمُ المحور إلى طرفه —
    // ‏ومع `inverse` يصير الطرفُ **أسفلَ** اللوحة، فيُطبع الاسم في زاويةٍ سائبة.
    // ‏رُئي بالعين في PDF قرص التحميل: منحنيان اسمُهما على المحور، والثالثُ في الأسفل.
    yAxis: { type: "value", name: "الهبوط s (مم)", inverse: true, nameLocation: "middle", nameGap: 34, scale: true },
    series,
  } as EChartsOption;
}
