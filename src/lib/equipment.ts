import type { BadgeTone } from "./types";

export type CalStatus = "valid" | "due_soon" | "overdue" | "none" | "not_required";

/** Calibration status from the latest calibration's due date. */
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
