import type { EChartsOption } from "echarts";
import type { SptIntervalResult } from "./calc";
import { arLegend } from "@/lib/tests/chart-legend";

type Summary = { intervals?: SptIntervalResult[]; water_table_m?: number | null };

const NAVY = "#01122c";
const GOLD = "#c9a24b";
const BLUE = "#2563eb";

/**
 * مقطع SPT: N على المحور الأفقي والعمق نازلًا — نفس اتجاه سجلّ الجسّة المطبوع.
 * تُرسم N60 حين أُعلنت نسبة الطاقة، ويُعلَّم منسوب المياه الجوفية بخط أفقي.
 */
export function sptProfileChartOption(summary: Summary): EChartsOption {
  const rows = (summary.intervals ?? []).filter((r) => r.n_value != null);
  const midDepth = (r: SptIntervalResult) => (r.depth_from_m + r.depth_to_m) / 2;
  const nData = rows.map((r) => [r.n_value as number, midDepth(r)]);
  const n60Data = rows.filter((r) => r.n60 != null).map((r) => [r.n60 as number, midDepth(r)]);
  const wt = summary.water_table_m ?? null;

  const series: object[] = [
    {
      name: "N (خام)",
      type: "line",
      data: nData,
      symbolSize: 8,
      lineStyle: { color: NAVY, width: 2.5 },
      itemStyle: { color: GOLD },
      ...(wt != null
        ? {
            markLine: {
              silent: true,
              symbol: "none",
              lineStyle: { type: "dashed", color: BLUE },
              label: { formatter: `منسوب المياه ${wt} م`, position: "insideEndTop" },
              data: [{ yAxis: wt }],
            },
          }
        : {}),
    },
  ];
  if (n60Data.length) {
    series.push({
      name: "N60 (تقديري)",
      type: "line",
      data: n60Data,
      symbolSize: 7,
      symbol: "diamond",
      lineStyle: { color: GOLD, width: 2, type: "dashed" },
      itemStyle: { color: NAVY },
    });
  }

  return {
    grid: { left: 60, right: 20, top: n60Data.length ? 62 : 42, bottom: 26 },
    tooltip: { trigger: "axis" },
    legend: n60Data.length ? arLegend() : undefined,
    xAxis: { type: "value", name: "عدد الضربات N", nameLocation: "middle", nameGap: 26, min: 0, position: "top" },
    yAxis: { type: "value", name: "العمق (م)", inverse: true, min: 0, nameLocation: "middle", nameGap: 40 },
    series,
  } as EChartsOption;
}
