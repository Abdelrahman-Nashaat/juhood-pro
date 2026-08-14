import { formatDate } from "@/lib/utils";

/**
 * How «تاريخ تنفيذ الاختبار» is written on a certificate and on the public verify page.
 *
 * Shared by both because they must never disagree: the printed paper and the page a client
 * lands on from its QR are the same attestation, and a reader comparing them is precisely
 * the person we cannot afford to confuse.
 *
 * Reads the certificate SNAPSHOT only — never a live join. A certificate attests to what was
 * frozen at issuance; if the underlying test is later corrected, the certificate must keep
 * saying what it said (and be superseded), not quietly change under the client's feet.
 */
export type PerformedSource = {
  /** Single-test certificate. */
  performed_date?: string | null;
  /** Report/study certificate — one entry per included test. */
  report_tests?: { performed_date?: string | null }[] | null;
};

export function performedLabel(s: PerformedSource | null | undefined): string | null {
  if (!s) return null;
  if (s.performed_date) return formatDate(s.performed_date);

  const dates = [
    ...new Set((s.report_tests ?? []).map((t) => t?.performed_date).filter((d): d is string => !!d)),
  ].sort();
  if (!dates.length) return null;
  // A study's tests can run over a fortnight. Collapsing that to one day would be a false
  // statement on an attestation, so a span is stated as a span.
  if (dates.length === 1) return formatDate(dates[0]);
  return `${formatDate(dates[0])} — ${formatDate(dates[dates.length - 1])}`;
}
