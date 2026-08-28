import type { EChartsOption } from "echarts";
import { arLegend } from "@/lib/tests/chart-legend";

type Row = { opening_mm: number; pct_passing: number };
type SpecPoint = { opening_mm: number; min_passing?: number | null; max_passing?: number | null };
type SpecSet = { name?: string | null; envelope: SpecPoint[] };
type SieveChartSummary = {
  table?: Row[]; d10?: number | null; d30?: number | null; d60?: number | null;
  spec_envelope?: SpecPoint[] | null; spec_name?: string | null;
  /** ‏الشكل الجديد: مغلَّفٌ واحد أو أكثر. القديم يبقى مقروءًا للفحوص المحفوظة. */
  spec_envelopes?: SpecSet[] | null;
};

const NAVY = "#01122c";
const RED = "#dc2626";
/*
 * ‏ألوانُ المغلَّفات. مغلَّفان بلونٍ واحد على منحنًى مطبوعٍ بالأبيض والأسود لا يُفرَّق بينهما،
 * ‏فلكلٍّ لونُه ونمطُ تقطيعه معًا — واللونُ وحده ليس تمييزًا.
 */
const SPEC_COLORS = [RED, "#0e7490", "#7c3aed", "#b45309", "#15803d", "#be123c"];
const SPEC_DASH: ("dashed" | "dotted")[] = ["dashed", "dotted"];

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
        // ‏`insideEndTop`: تسميةُ D10/D30/D60 تُرسم **داخل** اللوحة، وإلّا وقعت فوق حافّتها حيث ينتهي الإيضاح.
        ? { silent: true, symbol: "none", lineStyle: { type: "dashed", color: "#c9a24b" }, label: { formatter: (p: { name: string }) => p.name, position: "insideEndTop" },
            data: dMarks.map((m) => ({ xAxis: m.v, name: m.label })) }
        : undefined,
    },
  ];

  /*
   * ‏كلُّ مغلَّفٍ معلَن يُرسَم. GeoSystem يسمح بمقارنة عقدةٍ واحدة بأكثر من مواصفة
   * (‏طبقة أساس مقابل تحت أساس مثلًا)، ورسمُ الأوّل وحده كان يُخفي المقارنة التي عليها القرار.
   */
  const sets: SpecSet[] = summary.spec_envelopes?.length
    ? summary.spec_envelopes
    : summary.spec_envelope?.length
      ? [{ name: summary.spec_name ?? null, envelope: summary.spec_envelope }]
      : [];

  sets.forEach((set, i) => {
    const env = set.envelope.slice().sort((a, b) => a.opening_mm - b.opening_mm);
    const color = SPEC_COLORS[i % SPEC_COLORS.length];
    const type = SPEC_DASH[i % SPEC_DASH.length];
    // ‏الاسمُ يُذكر فقط عند تعدّد المغلَّفات: إضافته لمغلَّفٍ وحيد تطويلٌ بلا تمييز.
    const tag = sets.length > 1 ? ` — ${set.name ?? `مواصفة ${i + 1}`}` : "";
    const bounds: [string, "min_passing" | "max_passing"][] = [["حد أدنى", "min_passing"], ["حد أعلى", "max_passing"]];
    for (const [labelAr, key] of bounds) {
      const pts = env.filter((p) => p[key] != null).map((p) => [p.opening_mm, p[key]]);
      if (!pts.length) continue;
      series.push({
        name: `${labelAr}${tag}`, type: "line", data: pts, symbol: "triangle", symbolSize: 7,
        lineStyle: { color, width: 1.5, type }, itemStyle: { color },
      });
    }
  });

  return {
    grid: { left: 52, right: 18, top: 30, bottom: 50 },
    legend: arLegend(),
    tooltip: { trigger: "axis" },
    xAxis: {
      type: "log", inverse: true, name: "قطر الحبيبة (mm)", nameLocation: "middle", nameGap: 28,
      axisLabel: { formatter: (v: number) => (v >= 1 ? String(v) : v.toFixed(3)) },
    },
    yAxis: { type: "value", name: "% المار", min: 0, max: 100, nameLocation: "middle", nameGap: 34 },
    series,
  } as EChartsOption;
}
