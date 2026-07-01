import { newBlock, type Block, type ReportContent } from "./blocks";
import type { ReportType } from "@/lib/types";

/**
 * Seeds a report's initial block layout (decision C). The engineer then edits narrative;
 * computed blocks stay live. A `references` block left empty renders in "auto" mode
 * (derives codes from the linked tests' standards + method equations).
 */
export type SkeletonTest = { id: string; test_key: string };

// Tests whose calc modules emit a scientific chart (mirrors TestReportChart).
const CHART_KEYS = new Set(["proctor", "sieve", "cbr", "plate_load", "atterberg"]);
// Tests that feed USCS/AASHTO classification.
const CLASSIFY_KEYS = new Set(["sieve", "atterberg"]);

function perTestBlocks(t: SkeletonTest): Block[] {
  const b: Block[] = [newBlock("test_results", { test_id: t.id })];
  if (CHART_KEYS.has(t.test_key)) b.push(newBlock("test_chart", { test_id: t.id }));
  if (CLASSIFY_KEYS.has(t.test_key)) b.push(newBlock("classification", { test_id: t.id }));
  b.push(newBlock("method_equation", { test_id: t.id }));
  return b;
}

export function buildReportSkeleton(reportType: ReportType, tests: SkeletonTest[]): ReportContent {
  const blocks: Block[] = [];
  const ids = tests.map((t) => t.id);

  if (reportType === "soil_study") {
    blocks.push(newBlock("cover"));
    blocks.push(newBlock("heading", { level: 2, textAr: "مقدمة ونطاق الدراسة" }));
    blocks.push(newBlock("richtext"));
    if (ids.length) blocks.push(newBlock("summary_table", { test_ids: ids }));
    blocks.push(newBlock("heading", { level: 2, textAr: "نتائج الاختبارات المخبرية والحقلية" }));
    for (const t of tests) blocks.push(...perTestBlocks(t));
    if (ids.length) blocks.push(newBlock("special_soils", { test_ids: ids }));
    blocks.push(newBlock("borehole_log"));
    blocks.push(newBlock("heading", { level: 2, textAr: "قدرة التحمّل والتوصيات الإنشائية" }));
    blocks.push(newBlock("bearing_foundation"));
    blocks.push(newBlock("conclusion"));
    if (ids.length) blocks.push(newBlock("equipment_used", { test_ids: ids }));
    blocks.push(newBlock("references"));
    blocks.push(newBlock("signatures"));
    blocks.push(newBlock("qr_serial"));
  } else {
    const t = tests[0];
    blocks.push(newBlock("heading", { level: 2, textAr: "النتائج" }));
    if (t) {
      blocks.push(...perTestBlocks(t));
      blocks.push(newBlock("equipment_used", { test_ids: [t.id] }));
    }
    blocks.push(newBlock("conclusion"));
    blocks.push(newBlock("references"));
    blocks.push(newBlock("signatures"));
    blocks.push(newBlock("qr_serial"));
  }
  return { blocks };
}
