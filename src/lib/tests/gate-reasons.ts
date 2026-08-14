import type { EquipmentGateResult } from "./equipment-requirements";

/**
 * Turns per-test calibration verdicts into the sentence an engineer reads when issuance is
 * refused. Pure and free of `server-only` on purpose: this is the branchiest logic on the
 * critical path — a bug here does not throw, it produces a *misleading* refusal, or worse,
 * an empty reason list that lets a certificate out.
 */
export type GateSubject = {
  performed_date: string | null;
  gate: EquipmentGateResult;
};

export function combineGateReasons(
  subjects: Map<string, GateSubject>,
  /** Return "" for a single-test certificate, where a prefix would only add noise. */
  labelOf: (testId: string) => string,
): string[] {
  const reasons: string[] = [];
  const prefix = (id: string) => {
    const l = labelOf(id);
    return l ? `${l}: ` : "";
  };

  for (const [testId, tr] of subjects) {
    if (tr.performed_date == null) {
      // With no date every calibrated instrument reads `unknown_date`, so the per-requirement
      // reasons would be N copies of one root cause. Say it once — then still report the
      // instruments that are simply NOT LINKED, since that is true regardless of the date.
      reasons.push(`${prefix(testId)}تاريخ التنفيذ غير مسجّل — لا يمكن إثبات سريان المعايرة يومها`);
      for (const r of tr.gate.results.filter((x) => x.status === "missing")) {
        reasons.push(`${prefix(testId)}لم يُربط ${r.requirement.labelAr}`);
      }
      continue;
    }
    for (const r of tr.gate.reasons) reasons.push(`${prefix(testId)}${r}`);
  }
  return reasons;
}
