"use client";

import type { EChartsOption } from "echarts";
import { EChart } from "@/components/charts/echart";

/** User-authored chart (custom_chart block, REQUIREMENTS §4.3) — non-certified. */
export function CustomChart({
  chartType, categories, series, height = 300,
}: {
  chartType: "line" | "bar";
  categories: string[];
  series: { name: string; color?: string; data: number[] }[];
  height?: number;
}) {
  const option: EChartsOption = {
    tooltip: { trigger: "axis" },
    legend: { bottom: 0, textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 20, top: 20, bottom: 44 },
    xAxis: { type: "category", data: categories, axisLabel: { fontSize: 10 } },
    yAxis: { type: "value", axisLabel: { fontSize: 10 } },
    series: series.map((s) => ({
      name: s.name,
      type: chartType,
      data: s.data,
      ...(s.color ? { itemStyle: { color: s.color }, lineStyle: { color: s.color } } : {}),
    })),
  };
  return <EChart option={option} height={height} />;
}
