import type { CalcResult, ComputedField } from "./types";

/**
 * Registry invariant for the Formula Trust Model:
 *  - a Tier-A field must carry a primary-source citation;
 *  - a `certified` field must be Tier A.
 * Returns a list of human-readable violations (empty = clean). Asserted by the golden
 * tests and re-checked before any value is presented as certified.
 */
export function trustViolations(result: CalcResult): string[] {
  const errs: string[] = [];
  for (const f of result.fields) {
    if (f.trust === "A" && !f.citation) errs.push(`Tier-A field "${f.key}" lacks a primary-source citation`);
    if (f.certified && f.trust !== "A") errs.push(`certified field "${f.key}" is not Tier A (trust=${f.trust})`);
  }
  return errs;
}

/** The Arabic estimate label that Tier-B fields must carry in any report/UI. */
export const TIER_B_LABEL_AR = "تقديري — غير مُتحقَّق منه مستقلًّا";

/**
 * Only Tier-A, certified-eligible fields may populate a certificate.
 * Null-valued fields are dropped: a value that could not be computed must never appear
 * "certified" (as a dash) on an official certificate — callers must refuse issuance
 * when this list comes back empty.
 */
export function certifiedFields(result: CalcResult): ComputedField[] {
  return result.fields.filter((f) => f.certified && f.trust === "A" && f.citation && f.value != null);
}
