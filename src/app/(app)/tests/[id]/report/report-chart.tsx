"use client";

import { EChart } from "@/components/charts/echart";
import { proctorChartOption } from "@/lib/tests/proctor/chart";
import { sieveChartOption } from "@/lib/tests/sieve/chart";
import { plasticityChartOption, flowChartOption } from "@/lib/tests/atterberg/chart";
import { cbrChartOption } from "@/lib/tests/cbr/chart";
import { plateLoadChartOption } from "@/lib/tests/plate_load/chart";

export function TestReportChart({ testKey, summary }: { testKey: string; summary: Record<string, unknown> }) {
  if (testKey === "proctor") {
    return <EChart option={proctorChartOption(summary as Parameters<typeof proctorChartOption>[0])} height={320} />;
  }
  if (testKey === "sieve") {
    return <EChart option={sieveChartOption(summary as Parameters<typeof sieveChartOption>[0])} height={300} />;
  }
  if (testKey === "cbr") {
    return <EChart option={cbrChartOption(summary as Parameters<typeof cbrChartOption>[0])} height={300} />;
  }
  if (testKey === "plate_load") {
    return <EChart option={plateLoadChartOption(summary as Parameters<typeof plateLoadChartOption>[0])} height={300} />;
  }
  if (testKey === "atterberg") {
    const flow = flowChartOption(summary as Parameters<typeof flowChartOption>[0]);
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <EChart option={plasticityChartOption(summary as Parameters<typeof plasticityChartOption>[0])} height={280} />
        {flow && <EChart option={flow} height={280} />}
      </div>
    );
  }
  return null;
}
