import type { BadgeTone } from "@/lib/types";

/** Arabic labels + badge tones for the ZATCA lifecycle (invoices.zatca_status). Client-safe. */
export const ZATCA_STATUS_AR: Record<string, string> = {
  not_submitted: "غير مُرسلة",
  signed: "مُوقّعة — بانتظار الإرسال",
  cleared: "مُصفّاة لدى الزكاة",
  reported: "مُبلّغة لدى الزكاة",
  rejected: "مرفوضة",
};

export const ZATCA_STATUS_TONE: Record<string, BadgeTone> = {
  not_submitted: "neutral",
  signed: "warning",
  cleared: "success",
  reported: "success",
  rejected: "danger",
};

export function zatcaStatusLabel(s: string | null | undefined): string {
  return ZATCA_STATUS_AR[s ?? "not_submitted"] ?? "—";
}

/** Submission kinds (zatca_submissions.kind) as they appear in the sending log. */
export const ZATCA_KIND_AR: Record<string, string> = {
  clearance: "تصفية",
  reporting: "إبلاغ",
  compliance: "فحص امتثال",
};
