import type { EChartsOption } from "echarts";
import { arLegend } from "@/lib/tests/chart-legend";

type Pt = { w: number; rd: number; zav: number };
type CurvePt = { w: number; d: number };
type ProctorChartSummary = {
  points?: Pt[];
  curve?: CurvePt[];
  saturation_lines?: { s: number; line: CurvePt[] }[];
  mdd?: number | null;
  omc?: number | null;
  curveValid?: boolean;
};

const NAVY = "#01122c";
const GOLD = "#c9a24b";

/** Moisture–dry-density compaction curve + ZAV/saturation overlays + peak marker. */
export function proctorChartOption(summary: ProctorChartSummary): EChartsOption {
  const points = summary.points ?? [];
  const curve = summary.curve ?? [];
  const sat = summary.saturation_lines ?? [];
  const series: Record<string, unknown>[] = [];

  if (curve.length) {
    series.push({
      name: "منحنى الدك", type: "line", smooth: true, showSymbol: false,
      data: curve.map((c) => [c.w, c.d]), lineStyle: { color: NAVY, width: 2.5 }, z: 3,
    });
  }
  for (const s of sat) {
    const isZav = Math.abs(s.s - 1) < 1e-6;
    series.push({
      name: isZav ? "خط انعدام الهواء (ZAV)" : `تشبّع ${Math.round(s.s * 100)}%`,
      type: "line", showSymbol: false, data: s.line.map((p) => [p.w, p.d]),
      lineStyle: { type: "dashed", color: isZav ? "#e65100" : "#9aa6b2", width: isZav ? 1.8 : 1 }, z: 1,
    });
  }
  series.push({
    name: "النقاط المقيسة", type: "scatter", symbolSize: 9,
    data: points.map((p) => [p.w, p.rd]), itemStyle: { color: GOLD }, z: 4,
  });
  if (summary.curveValid && summary.mdd != null && summary.omc != null) {
    series.push({
      name: "القمة (MDD@OMC)", type: "scatter", symbol: "diamond", symbolSize: 13,
      data: [[summary.omc, summary.mdd]], itemStyle: { color: "#1e7e34" },
      markLine: {
        silent: true, symbol: "none", lineStyle: { color: "#1e7e34", type: "dotted" },
        data: [{ xAxis: summary.omc }, { yAxis: summary.mdd }],
      },
      z: 5,
    });
  }

  return {
    grid: { left: 58, right: 18, top: 38, bottom: 46 },
    legend: arLegend({ type: "scroll" }),
    tooltip: { trigger: "item" },
    xAxis: { type: "value", name: "المحتوى الرطوبي w (%)", nameLocation: "middle", nameGap: 26, scale: true },
    yAxis: { type: "value", name: "الكثافة الجافة ρd (g/cm³)", nameLocation: "middle", nameGap: 42, scale: true },
    series,
  } as EChartsOption;
}
