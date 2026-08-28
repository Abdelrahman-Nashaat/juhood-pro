import type { EChartsOption } from "echarts";

type Summary = { curve?: { penetration_mm: number; stress_mpa: number }[] };
const NAVY = "#01122c";

/** Stress–penetration curve with the 0.1″/0.2″ reference penetrations marked. */
export function cbrChartOption(summary: Summary): EChartsOption {
  const data = (summary.curve ?? []).map((p) => [p.penetration_mm, p.stress_mpa]);
  return {
    grid: { left: 56, right: 18, top: 30, bottom: 44 },
    tooltip: { trigger: "axis" },
    xAxis: { type: "value", name: "الاختراق (مم)", nameLocation: "middle", nameGap: 26 },
    yAxis: { type: "value", name: "الإجهاد (MPa)", nameLocation: "middle", nameGap: 40, scale: true },
    series: [
      {
        name: "منحنى الإجهاد–الاختراق", type: "line", data, smooth: true, symbolSize: 6,
        lineStyle: { color: NAVY, width: 2.5 }, itemStyle: { color: NAVY },
        markLine: { silent: true, symbol: "none", lineStyle: { type: "dashed", color: "#c9a24b" }, label: { formatter: (p: { value: number }) => `${p.value}mm` }, data: [{ xAxis: 2.54 }, { xAxis: 5.08 }] },
      },
    ],
  } as EChartsOption;
}
