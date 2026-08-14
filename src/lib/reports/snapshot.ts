import "server-only";
import { reportError } from "@/lib/observability/report";
import type { SupabaseClient } from "@supabase/supabase-js";
import { certifiedFields } from "@/lib/tests/trust";
import { TEST_KEY_AR, type TestKey } from "@/lib/types";
import { renderTiptapToSafeHtml } from "./sanitize-core";
import { equationsFor } from "./equations";
import { blockTestIds, type ReportContent } from "./blocks";
import { makeTestResolver, type ReportTestSource } from "./resolve";

/**
 * The frozen certified snapshot for an approved report (decision F): recomputed Tier-A numbers
 * + frozen sanitized narrative, captured at approval so a later edit (which forks to draft)
 * can never mutate a certified report. The certificate is issued from this. `nowIso` is passed
 * in (server actions may use Date; keep this fn deterministic given inputs).
 */
export type SnapshotTest = {
  test_id: string;
  test_key: string;
  test_type: string;
  standard: string | null;
  sample_code: string | null;
  /** Date the work was actually done (ISO 17025 §7.8.2.1(g)) — printed on the certificate.
   *  Optional because snapshots frozen before this field existed do not carry it; readers
   *  must fall back to the live `tests.performed_date` rather than print a blank. */
  performed_date?: string | null;
  results: { label: string; value: string | number | null; unit: string | null }[];
  passed: boolean | null;
};
export type ApprovalSnapshot = {
  frozen_at: string;
  report_type: string;
  title: string;
  serial: string | null;
  overall_passed: boolean | null;
  standards: string[];
  tests: SnapshotTest[];
  narrative: { id: string; type: string; html: string }[];
};

/**
 * Throws (Arabic message) instead of freezing an incomplete record: a query failure, a deleted
 * linked test, or a test whose recompute fails must BLOCK approval — an approved report with
 * silently-missing certified results is worse than no approval.
 */
export async function buildApprovalSnapshot(
  supabase: SupabaseClient,
  report: { id: string; report_type: string; title: string; serial: string | null },
  content: ReportContent,
  nowIso: string,
): Promise<ApprovalSnapshot> {
  const testIds = [...new Set(content.blocks.flatMap(blockTestIds))];
  const { data: tests, error: testsErr } = testIds.length
    ? await supabase.from("tests").select("id, test_key, standard, raw_inputs, performed_date, samples(code)").in("id", testIds).is("deleted_at", null)
    : { data: [] as { id: string; test_key: string; standard: string | null; raw_inputs: unknown; performed_date: string | null; samples: { code: string } | null }[], error: null };
  if (testsErr) {
    await reportError({
      source: "action", event: "snapshot.linked_tests_query_failed", error: testsErr,
      context: { report_id: report.id, test_ids: testIds.length },
    });
    throw new Error("تعذّر قراءة الاختبارات المرتبطة بالتقرير — أعد المحاولة؛ لا يُعتمد تقرير بلقطة ناقصة.");
  }
  const found = new Set((tests ?? []).map((t) => t.id));
  if (testIds.some((id) => !found.has(id))) {
    throw new Error("بعض الاختبارات المرتبطة بالتقرير محذوفة أو غير متاحة — أزل كتلها من التقرير قبل الاعتماد.");
  }

  const sources: ReportTestSource[] = (tests ?? []).map((t) => ({ id: t.id, test_key: t.test_key, raw_inputs: t.raw_inputs, standard: t.standard }));
  const resolve = makeTestResolver(sources);

  const snapTests: SnapshotTest[] = [];
  const standards = new Set<string>();
  for (const t of tests ?? []) {
    const r = resolve(t.id);
    if (!r.ok) {
      throw new Error(`تعذّر إعادة حساب نتائج اختبار «${TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key}»${r.error ? ` (${r.error})` : ""} — صحّح مدخلات الاختبار قبل الاعتماد.`);
    }
    const results = certifiedFields(r.result).map((f) => ({ label: f.labelAr, value: f.value, unit: f.unit ?? null }));
    if (t.standard) standards.add(t.standard);
    for (const e of equationsFor(t.test_key)) standards.add(e.ref);
    snapTests.push({
      test_id: t.id,
      test_key: t.test_key,
      test_type: TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key,
      standard: t.standard ?? null,
      sample_code: (t as typeof t & { samples: { code: string } | null }).samples?.code ?? null,
      performed_date: t.performed_date ?? null,
      results,
      passed: r.result.passed,
    });
  }

  // Overall pass: false if any test failed; true if all determinate tests passed; else null.
  const determinate = snapTests.map((t) => t.passed).filter((p): p is boolean => p != null);
  const overall_passed = determinate.length === 0 ? null : determinate.every(Boolean);

  // Freeze narrative (sanitized) for the immutable record (decision F).
  const narrative: { id: string; type: string; html: string }[] = [];
  for (const b of content.blocks) {
    if (b.type === "richtext" || b.type === "conclusion" || b.type === "bearing_foundation") {
      const html = renderTiptapToSafeHtml(b.doc);
      if (html) narrative.push({ id: b.id, type: b.type, html });
    }
  }

  return {
    frozen_at: nowIso,
    report_type: report.report_type,
    title: report.title,
    serial: report.serial,
    overall_passed,
    standards: [...standards],
    tests: snapTests,
    narrative,
  };
}
