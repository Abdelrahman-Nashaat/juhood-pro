"use client";

import * as React from "react";
import { EChart } from "@/components/charts/echart";

const BRAND = ["#C9A24B", "#01122C", "#3B82F6", "#16A34A", "#DC2626", "#7C3AED", "#0891B2", "#EA580C"];

/**
 * ‏**توزيع الاختبارات** — حلقةٌ على الشاشة الواسعة، وأعمدةٌ أفقية على الهاتف.
 *
 * ‏قِسْتُها بعرض ٣٩٠ بكسل: وسيلةُ الإيضاح تصير «1/5» بسهمين، فيرى الفنيّ نوعين من تسعة
 * ‏ولا يعرف ما البقيّة إلّا بخمس نقرات — وبقيّةُ البنود تُرسَم خارج الشاشة فيقصّها
 * `body{overflow-x:hidden}` (‏قِيس التجاوز: ٦٦٠ بكسل، و`scrollWidth` يقول ٣٩٠ فيُطمئن كذبًا).
 *
 * ‏والحلُّ ليس تصغير الخطّ بل **تغيير الشكل**: عمودٌ أفقيّ لكلّ نوع واسمُه على المحور،
 * ‏فتُقرأ التسعةُ كلُّها دفعةً واحدة بلا وسيلة إيضاح أصلًا. والحلقةُ تبقى حيث تتّسع.
 */
export function TestTypePie({ data }: { data: { name: string; value: number }[] }) {
  // ‏يبدأ بالحلقة ثم يبدّل بعد التركيب — فلا يختلف ناتجُ الخادم عن أوّل رسمٍ في المتصفّح.
  const [narrow, setNarrow] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  if (!data.length) {
    return <p className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">لا توجد اختبارات بعد.</p>;
  }

  if (narrow) {
    // ‏من الأكبر أعلى: `inverse` لأنّ محور القيم يبدأ من الأسفل في echarts.
    const asc = [...data].sort((a, b) => a.value - b.value);
    return (
      <EChart
        height={Math.max(200, 34 * asc.length + 40)}
        option={{
          color: BRAND,
          tooltip: { trigger: "item" },
          grid: { top: 8, bottom: 24, left: 2, right: 26, containLabel: true },
          xAxis: { type: "value", minInterval: 1, axisLabel: { fontSize: 11 } },
          yAxis: { type: "category", data: asc.map((d) => d.name), axisLabel: { fontSize: 10, width: 150, overflow: "truncate" } },
          series: [{
            type: "bar",
            data: asc.map((d, i) => ({ value: d.value, itemStyle: { color: BRAND[(asc.length - 1 - i) % BRAND.length], borderRadius: [0, 4, 4, 0] } })),
            barMaxWidth: 18,
            label: { show: true, position: "right", fontSize: 11 },
          }],
        }}
      />
    );
  }

  return (
    <EChart
      height={280}
      option={{
        color: BRAND,
        tooltip: { trigger: "item" },
        legend: { bottom: 0, type: "scroll", textStyle: { fontSize: 11 } },
        series: [{
          type: "pie",
          radius: ["42%", "68%"],
          center: ["50%", "44%"],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 2 },
          label: { show: false },
          emphasis: { label: { show: true, fontWeight: "bold", formatter: "{b}" + String.fromCharCode(10) + "{c}" } },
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
        tooltip: { trigger: "axis" },
        legend: { bottom: 0, textStyle: { fontSize: 11 } },
        grid: { top: 24, bottom: 44, left: 12, right: 12, containLabel: true },
        xAxis: { type: "category", data: months, axisLabel: { fontSize: 11 } },
        yAxis: { type: "value", minInterval: 1, axisLabel: {} },
        series: [
          { name: "الطلبات", type: "bar", data: requests, barMaxWidth: 26, itemStyle: { borderRadius: [4, 4, 0, 0] } },
          { name: "التقارير", type: "bar", data: reports, barMaxWidth: 26, itemStyle: { borderRadius: [4, 4, 0, 0] } },
        ],
      }}
    />
  );
}
