import { runTestCalc } from "@/lib/tests/run";
import type { CalcResult, ComputedField } from "@/lib/tests/types";

/**
 * The report engine's integrity core: computed blocks NEVER read a stored `computed` blob —
 * they recompute from `raw_inputs` through the single `runTestCalc` path, exactly like every
 * other official surface in Phase 4. This module is pure (vitest-coverable); the React
 * renderer (M1), exports (M3) and the approval snapshot (M4) all consume it.
 */

export type ReportTestSource = {
  id: string;
  test_key: string;
  raw_inputs: unknown;
  standard?: string | null;
  sample_code?: string | null;
  /** frozen cross-test references (e.g. proctor_ref) copied into the test's raw_inputs */
  references?: Record<string, Record<string, unknown>> | null;
};

export type ResolvedTest =
  | { ok: true; result: CalcResult }
  | { ok: false; error: string };

/** Recompute one test from its raw_inputs (the single integrity path). */
export function resolveTest(src: ReportTestSource): ResolvedTest {
  return runTestCalc(src.test_key, src.raw_inputs, src.references ?? undefined);
}

/**
 * Build a memoized id→recompute lookup for a set of linked tests. A block referencing a
 * test id that isn't in `sources` (edited/removed after linking — decision K) resolves to
 * `{ ok:false }`, which the renderer surfaces as a visible "source changed/removed" warning
 * rather than silently dropping or faking a number.
 */
export function makeTestResolver(sources: ReportTestSource[]) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const cache = new Map<string, ResolvedTest>();
  return (testId: string): ResolvedTest => {
    const hit = cache.get(testId);
    if (hit) return hit;
    const src = byId.get(testId);
    const r: ResolvedTest = src
      ? resolveTest(src)
      : { ok: false, error: "مصدر النتيجة غير موجود أو حُذف — يلزم إعادة التأكيد" };
    cache.set(testId, r);
    return r;
  };
}

/** Select the fields a `test_results` block shows (respecting fields:'all'|[keys], keeping order). */
export function selectFields(result: CalcResult, fields: "all" | string[]): ComputedField[] {
  if (fields === "all") return result.fields;
  const want = new Set(fields);
  return result.fields.filter((f) => want.has(f.key));
}

/**
 * Only Tier-A certified fields — the ONLY values eligible for the certified snapshot
 * (decision F + the Formula Trust Model). Tier-B is never frozen into a certificate.
 */
export function certifiedHeadline(result: CalcResult): ComputedField[] {
  return result.fields.filter((f) => f.certified && f.trust === "A");
}
