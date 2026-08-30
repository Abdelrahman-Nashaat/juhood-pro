import { describeCalcIssues } from "./calc-error";
import { getTestDefinition } from "./registry";
import type { CalcResult } from "./types";

export type RunResult =
  | { ok: true; result: CalcResult }
  | { ok: false; error: string };

/**
 * The single authoritative calc path — used for live preview, server-side recompute on
 * save, the report, and certificate issuance. Parses raw inputs with the test's own schema
 * then runs its pure calc. Callers MUST recompute through this rather than trusting any
 * stored/transmitted `computed` blob (Formula Trust Model).
 */
export function runTestCalc(
  testKey: string,
  rawInputs: unknown,
  references?: Record<string, Record<string, unknown>>,
): RunResult {
  const def = getTestDefinition(testKey);
  if (!def) return { ok: false, error: `نوع اختبار غير مدعوم: ${testKey}` };
  const parsed = def.schema.safeParse(rawInputs);
  // ‏الرسالةُ بالعربية وباسم الخانة — انظر `calc-error`: أثرٌ جانبيّ في وحدةِ أنواعٍ لا يقع.
  if (!parsed.success) return { ok: false, error: describeCalcIssues(parsed.error) };
  const result = def.calc(parsed.data, references ? { references } : undefined);
  return { ok: true, result };
}
