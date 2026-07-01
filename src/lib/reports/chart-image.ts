import "server-only";
import * as echarts from "echarts";
import type { EChartsOption } from "echarts";
import { Resvg } from "@resvg/resvg-js";
import { proctorChartOption } from "@/lib/tests/proctor/chart";
import { sieveChartOption } from "@/lib/tests/sieve/chart";
import { plasticityChartOption, flowChartOption } from "@/lib/tests/atterberg/chart";
import { cbrChartOption } from "@/lib/tests/cbr/chart";
import { plateLoadChartOption } from "@/lib/tests/plate_load/chart";

/**
 * Server-side chart rendering for exports (decision G). ECharts SSR (no DOM) → SVG (vector,
 * for PDF/print) → resvg PNG data-URI (for Word/DOCX). Reuses the SAME option builders as the
 * on-screen charts so exported figures match. resvg is Vercel-friendly (native + WASM fallback).
 */
export function optionToSvg(option: EChartsOption, width = 680, height = 340): string {
  const chart = echarts.init(null, null, { renderer: "svg", ssr: true, width, height });
  chart.setOption(option);
  const svg = chart.renderToSVGString();
  chart.dispose();
  return svg;
}

export function optionToPngDataUrl(option: EChartsOption, width = 680, height = 340): string {
  const svg = optionToSvg(option, width, height);
  const png = new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng();
  return `data:image/png;base64,${Buffer.from(png).toString("base64")}`;
}

type Summary = Record<string, unknown>;

/** The scientific chart option(s) for a test — mirrors the on-screen TestReportChart mapping. */
export function testChartOptions(testKey: string, summary: Summary): EChartsOption[] {
  switch (testKey) {
    case "proctor": return [proctorChartOption(summary as Parameters<typeof proctorChartOption>[0])];
    case "sieve": return [sieveChartOption(summary as Parameters<typeof sieveChartOption>[0])];
    case "cbr": return [cbrChartOption(summary as Parameters<typeof cbrChartOption>[0])];
    case "plate_load": return [plateLoadChartOption(summary as Parameters<typeof plateLoadChartOption>[0])];
    case "atterberg": {
      const flow = flowChartOption(summary as Parameters<typeof flowChartOption>[0]);
      return [plasticityChartOption(summary as Parameters<typeof plasticityChartOption>[0]), ...(flow ? [flow] : [])];
    }
    default: return [];
  }
}

export function customChartOption(
  chartType: "line" | "bar", categories: string[], series: { name: string; color?: string; data: number[] }[],
): EChartsOption {
  return {
    animation: false,
    legend: { bottom: 0, textStyle: { fontSize: 11 } },
    grid: { left: 48, right: 20, top: 20, bottom: 44 },
    xAxis: { type: "category", data: categories, axisLabel: { fontSize: 10 } },
    yAxis: { type: "value", axisLabel: { fontSize: 10 } },
    series: series.map((s) => ({
      name: s.name, type: chartType, data: s.data,
      ...(s.color ? { itemStyle: { color: s.color }, lineStyle: { color: s.color } } : {}),
    })),
  };
}
