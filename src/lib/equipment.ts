import type { BadgeTone } from "./types";

export type CalStatus = "valid" | "due_soon" | "overdue" | "none" | "not_required";

/**
 * Calibration status from the latest calibration's due date — i.e. **"is this instrument
 * usable today?"**
 *
 * ⚠️ This answers the REGISTER question (may I pick up this balance and use it now), and it
 * is the wrong question for a certificate. Whether a *result* is traceable depends on the
 * instrument's calibration **on the day the test was performed** — see `calibrationAtDate`.
 * Using this one to gate certification both passes tests run on lapsed equipment (dangerous)
 * and blocks valid historical work whose calibration has since expired (which pushes people
 * to backdate). Keep the two questions apart.
 */
export function calibrationStatus(requires: boolean, dueAt: string | null | undefined): CalStatus {
  if (!requires) return "not_required";
  if (!dueAt) return "none";
  const days = (new Date(dueAt).getTime() - Date.now()) / 86_400_000;
  if (days < 0) return "overdue";
  if (days <= 30) return "due_soon";
  return "valid";
}

export const CAL_STATUS_AR: Record<CalStatus, string> = {
  valid: "سارية",
  due_soon: "قريبة الانتهاء",
  overdue: "منتهية",
  none: "غير معايرة",
  not_required: "لا تتطلب معايرة",
};

export const CAL_STATUS_TONE: Record<CalStatus, BadgeTone> = {
  valid: "success",
  due_soon: "warning",
  overdue: "danger",
  none: "neutral",
  not_required: "neutral",
};

/* ────────────────────────────────────────────────────────────────────────────
 * Traceability AT A DATE — the question a certificate actually asks.
 * ──────────────────────────────────────────────────────────────────────────── */

export type CalibrationRecord = {
  id?: string | null;
  calibrated_at: string;
  due_at: string | null;
  certificate_no?: string | null;
};

/**
 * Deliberately a SEPARATE union from `CalStatus`, not extra members on it. They answer
 * different questions, and a single union would let a new member drift into the "usable"
 * bucket by accident — which is exactly how a stale-date check certifies bad work.
 */
export type CalAtDate =
  | "not_required" /* instrument needs no calibration (e.g. a moulded specimen tray) */
  | "in_date" /* a calibration record covers the date */
  | "lapsed" /* calibrated before that date, but expired by then (or open-ended) */
  | "no_record" /* nothing on file at or before that date */
  | "unknown_date"; /* the test carries no performed date — the question is unanswerable */

export type CalibrationAtDate = { status: CalAtDate; covering: CalibrationRecord | null };

/**
 * Was this instrument in calibration **on `asOf`** (the test's performed date)?
 *
 * A deliberate decision on open-ended records: **a calibration with no `due_at` never
 * establishes traceability.** A calibration certificate that states no recalibration due
 * date cannot show the instrument was in tolerance at some arbitrary later time; treating
 * "no due date" as "valid forever" is the loophole that lets a 2020 certificate cover 2026
 * work (and this database really does hold a 2020-01-01 calibration row). This also keeps
 * the two predicates that used to disagree in agreement — `calibrationStatus` already
 * returned `"none"` for a null `due_at`, so nothing gets *looser* here.
 */
export function calibrationAtDate(
  requires: boolean,
  cals: readonly CalibrationRecord[],
  asOf: string | null | undefined,
): CalibrationAtDate {
  if (!requires) return { status: "not_required", covering: null };
  if (!asOf) return { status: "unknown_date", covering: null };

  // Newest first, so an overlapping re-calibration wins as the covering record.
  const sorted = [...cals].sort((a, b) => (a.calibrated_at < b.calibrated_at ? 1 : -1));
  const covering = sorted.find((c) => c.calibrated_at <= asOf && !!c.due_at && c.due_at >= asOf);
  if (covering) return { status: "in_date", covering };

  // Something was on file by then, it just didn't cover the date (expired, or open-ended).
  const priorExists = sorted.some((c) => c.calibrated_at <= asOf);
  return { status: priorExists ? "lapsed" : "no_record", covering: null };
}

/** Only these two establish traceability for certification. Everything else blocks. */
export function establishesTraceability(s: CalAtDate): boolean {
  return s === "in_date" || s === "not_required";
}

export const CAL_AT_DATE_AR: Record<CalAtDate, string> = {
  not_required: "لا تتطلب معايرة",
  in_date: "معايرة سارية وقت التنفيذ",
  lapsed: "المعايرة كانت منتهية وقت التنفيذ",
  no_record: "لا سجل معايرة حتى تاريخ التنفيذ",
  unknown_date: "تاريخ تنفيذ الاختبار غير مسجّل",
};

export const CAL_AT_DATE_TONE: Record<CalAtDate, BadgeTone> = {
  not_required: "neutral",
  in_date: "success",
  lapsed: "danger",
  no_record: "danger",
  unknown_date: "warning",
};
