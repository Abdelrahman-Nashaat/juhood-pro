"use client";

import { EChart } from "@/components/charts/echart";

const BRAND = ["#C9A24B", "#01122C", "#3B82F6", "#16A34A", "#DC2626", "#7C3AED", "#0891B2", "#EA580C"];

/** Doughnut of test counts by type (approved prototype's dashPie). */
export function TestTypePie({ data }: { data: { name: string; value: number }[] }) {
  if (!data.length) {
    return <p className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">لا توجد اختبارات بعد.</p>;
  }
  return (
    <EChart
      height={280}
      option={{
        color: BRAND,
        tooltip: { trigger: "item", textStyle: { fontFamily: "inherit" } },
        legend: { bottom: 0, type: "scroll", textStyle: { fontFamily: "inherit", fontSize: 11 } },
        series: [{
          type: "pie",
          radius: ["42%", "68%"],
          center: ["50%", "44%"],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 2 },
          label: { show: false },
          emphasis: { label: { show: true, fontWeight: "bold", formatter: "{b}\n{c}" } },
          data,
        }],
      }}
    />
  );
}

/** Monthly bars: requests vs reports over the last months (approved prototype's dashBar). */
export function MonthlyBars({ months, requests, reports }: { months: string[]; requests: number[]; reports: number[] }) {
  return (
    <EChart
      height={280}
      option={{
        color: ["#C9A24B", "#01122C"],
        tooltip: { trigger: "axis", textStyle: { fontFamily: "inherit" } },
        legend: { bottom: 0, textStyle: { fontFamily: "inherit", fontSize: 11 } },
        grid: { top: 24, bottom: 44, left: 12, right: 12, containLabel: true },
        xAxis: { type: "category", data: months, axisLabel: { fontFamily: "inherit", fontSize: 11 } },
        yAxis: { type: "value", minInterval: 1, axisLabel: { fontFamily: "inherit" } },
        series: [
          { name: "الطلبات", type: "bar", data: requests, barMaxWidth: 26, itemStyle: { borderRadius: [4, 4, 0, 0] } },
          { name: "التقارير", type: "bar", data: reports, barMaxWidth: 26, itemStyle: { borderRadius: [4, 4, 0, 0] } },
        ],
      }}
    />
  );
}
