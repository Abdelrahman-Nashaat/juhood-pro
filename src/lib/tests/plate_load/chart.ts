import type { EChartsOption } from "echarts";

type Summary = { curve?: { q: number; s: number }[] };
const NAVY = "#01122c";
const GOLD = "#c9a24b";

/** Load–settlement curve: pressure on X, settlement on Y (increasing downward). */
export function plateLoadChartOption(summary: Summary): EChartsOption {
  const data = (summary.curve ?? []).map((p) => [p.q, p.s]);
  return {
    grid: { left: 54, right: 18, top: 30, bottom: 46 },
    tooltip: { trigger: "axis" },
    xAxis: { type: "value", name: "الضغط q (kN/m²)", nameLocation: "middle", nameGap: 28, scale: true },
    yAxis: { type: "value", name: "الهبوط s (مم)", inverse: true, nameGap: 34, scale: true },
    series: [
      {
        name: "منحنى الحمل–الهبوط", type: "line", data, symbolSize: 7,
        lineStyle: { color: NAVY, width: 2.5 }, itemStyle: { color: GOLD },
        markLine: { silent: true, symbol: "none", lineStyle: { type: "dashed", color: GOLD }, data: [{ yAxis: 1.25 }, { yAxis: 25 }], label: { formatter: (p: { value: number }) => `${p.value}mm` } },
      },
    ],
  } as EChartsOption;
}
