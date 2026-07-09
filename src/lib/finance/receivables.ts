/**
 * Shared receivables KPIs — the single definition used by the dashboard and /finance so the
 * two pages can never disagree.
 *
 * Semantics (aligned with the VAT-return engine in reports.ts, which treats credit notes as
 * reductions):
 *  - a document is COLLECTABLE only once it is a real, ZATCA-accepted receivable
 *    (status issued/partially_paid/paid/overdue AND zatca_status cleared/reported) —
 *    drafts, cancelled and rejected clearances never count;
 *  - standard invoices and debit notes (383) ADD to receivables;
 *  - credit notes (381) SUBTRACT their unapplied value;
 *  - per-document outstanding is clamped at 0 (overpayment never becomes negative debt).
 */

export type ReceivableDoc = {
  total: number | string;
  paid_amount: number | string;
  status: string;
  zatca_status: string | null;
  note_type: string | null;
  due_date?: string | null;
  issue_date?: string | null;
};

const COLLECTABLE_STATUS = new Set(["issued", "partially_paid", "paid", "overdue"]);
const ZATCA_ACCEPTED = new Set(["cleared", "reported"]);

export function isCollectable(d: Pick<ReceivableDoc, "status" | "zatca_status">): boolean {
  return COLLECTABLE_STATUS.has(d.status) && ZATCA_ACCEPTED.has(d.zatca_status ?? "");
}

const remaining = (d: ReceivableDoc) => Math.max(0, Number(d.total) - Number(d.paid_amount));

export function receivablesKpis(docs: ReceivableDoc[], todayIso: string) {
  const collectable = docs.filter(isCollectable);
  const positives = collectable.filter((d) => d.note_type !== "credit"); // invoices + debit notes
  const credits = collectable.filter((d) => d.note_type === "credit");

  const gross = positives.reduce((s, d) => s + remaining(d), 0);
  const creditRemaining = credits.reduce((s, d) => s + remaining(d), 0);
  const outstanding = Math.max(0, gross - creditRemaining);

  const overdue = positives
    .filter((d) => d.due_date && d.due_date < todayIso && Number(d.paid_amount) < Number(d.total))
    .reduce((s, d) => s + (Number(d.total) - Number(d.paid_amount)), 0);

  // Net invoiced this month (credit notes subtract — may legitimately go negative).
  const month = todayIso.slice(0, 7);
  const inMonth = (d: ReceivableDoc) => (d.issue_date ?? "").startsWith(month);
  const thisMonth =
    positives.filter(inMonth).reduce((s, d) => s + Number(d.total), 0) -
    credits.filter(inMonth).reduce((s, d) => s + Number(d.total), 0);

  return { outstanding, overdue, thisMonth, gross, creditRemaining };
}
