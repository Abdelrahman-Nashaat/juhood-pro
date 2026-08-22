import type { EChartsOption } from "echarts";
import { arLegend } from "@/lib/tests/chart-legend";

type Row = { opening_mm: number; pct_passing: number };
type SpecPoint = { opening_mm: number; min_passing?: number | null; max_passing?: number | null };
type SieveChartSummary = {
  table?: Row[]; d10?: number | null; d30?: number | null; d60?: number | null;
  spec_envelope?: SpecPoint[] | null; spec_name?: string | null;
};

const NAVY = "#01122c";
const RED = "#dc2626";

/** Semi-log grain-size distribution curve (coarse on the left), with the optional
 *  project spec envelope (min/max % passing) overlaid as dashed bounds. */
export function sieveChartOption(summary: SieveChartSummary): EChartsOption {
  const rows = (summary.table ?? []).filter((t) => t.opening_mm > 0).sort((a, b) => a.opening_mm - b.opening_mm);
  const data = rows.map((t) => [t.opening_mm, t.pct_passing]);
  const dMarks = [
    { v: summary.d10, label: "D10" },
    { v: summary.d30, label: "D30" },
    { v: summary.d60, label: "D60" },
  ].filter((m) => m.v != null) as { v: number; label: string }[];

  const series: object[] = [
    {
      name: "منحنى التدرّج", type: "line", data, symbolSize: 7,
      lineStyle: { color: NAVY, width: 2.5 }, itemStyle: { color: NAVY },
      markLine: dMarks.length
        ? { silent: true, symbol: "none", lineStyle: { type: "dashed", color: "#c9a24b" }, label: { formatter: (p: { name: string }) => p.name },
            data: dMarks.map((m) => ({ xAxis: m.v, name: m.label })) }
        : undefined,
    },
  ];

  const env = (summary.spec_envelope ?? []).slice().sort((a, b) => a.opening_mm - b.opening_mm);
  const minPts = env.filter((p) => p.min_passing != null).map((p) => [p.opening_mm, p.min_passing]);
  const maxPts = env.filter((p) => p.max_passing != null).map((p) => [p.opening_mm, p.max_passing]);
  if (minPts.length) {
    series.push({ name: "حد المواصفة الأدنى", type: "line", data: minPts, symbol: "triangle", symbolSize: 7, lineStyle: { color: RED, width: 1.5, type: "dashed" }, itemStyle: { color: RED } });
  }
  if (maxPts.length) {
    series.push({ name: "حد المواصفة الأعلى", type: "line", data: maxPts, symbol: "triangle", symbolSize: 7, lineStyle: { color: RED, width: 1.5, type: "dashed" }, itemStyle: { color: RED } });
  }

  return {
    grid: { left: 52, right: 18, top: 30, bottom: 50 },
    legend: arLegend(),
    tooltip: { trigger: "axis" },
    xAxis: {
      type: "log", inverse: true, name: "قطر الحبيبة (mm)", nameLocation: "middle", nameGap: 28,
      axisLabel: { formatter: (v: number) => (v >= 1 ? String(v) : v.toFixed(3)) },
    },
    yAxis: { type: "value", name: "% المار", min: 0, max: 100, nameGap: 30 },
    series,
  } as EChartsOption;
}
