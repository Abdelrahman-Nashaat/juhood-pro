import { isCollectable } from "./receivables";

// Financial reporting aids for the accountant (Phase 6 M6) — pure, deterministic, unit-tested.
//
// Two reports, both derived ONLY from data already on `invoices`:
//   1. vatReturnSummary  — output VAT over a period, an aid for the ZATCA (Fatoora) VAT return.
//   2. receivablesAging  — outstanding balances bucketed by how long they are past due.
//
// Design rules (kept honest per the project's Formula Trust Model):
//   * Only ZATCA-ACCEPTED documents (zatca_status cleared|reported) are real tax documents, so only
//     they enter the VAT return and the receivables ledger. Drafts, signed-but-not-cleared, and
//     rejected invoices are excluded (they are not legally issued).
//   * Credit notes (note_type='credit') REDUCE output VAT; debit notes (note_type='debit') increase
//     it like a sale. The stored amounts are positive; the sign is applied here by document kind.
//   * Amounts are taken at INVOICE level (subtotal = taxable base, vat_amount = output VAT). This is
//     exact while every line is standard-rated 15% (the lab's reality). A zero/exempt split would
//     require item-level vat_category and is intentionally not attempted here.
//   * This is a PREPARATION AID. The legally-operative filing is still submitted via the ZATCA
//     portal; these numbers reconcile against it.

const MS_PER_DAY = 86_400_000;

/** Whole days from `a` to `b` (both 'YYYY-MM-DD'), computed in UTC to avoid any TZ/DST drift. */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / MS_PER_DAY);
}

// ============================================================================
// 1. VAT-return summary
// ============================================================================
export type VatDoc = {
  issue_date: string | null;
  note_type: string | null; // null (invoice) | 'credit' | 'debit'
  status: string;
  zatca_status: string | null;
  subtotal: number; // taxable base (net of line discounts)
  vat_amount: number; // output VAT
};

export type VatReturnSummary = {
  from: string;
  to: string;
  salesBase: number; // taxable base of invoices + debit notes
  salesVat: number; // output VAT of invoices + debit notes
  creditBase: number; // taxable base of credit notes (a reduction)
  creditVat: number; // output VAT of credit notes (a reduction)
  netBase: number; // salesBase − creditBase
  netVat: number; // salesVat − creditVat  → the net output VAT for the period
  invoiceCount: number; // invoices + debit notes counted
  creditNoteCount: number;
  /** ‏وثائقُ الفترة التي استُبعدت لأنها ليست مقبولةً لدى الزكاة — تُعرَض تنبيهًا لا تُحتسب. */
  excludedCount: number;
  excludedVat: number;
};

const ACCEPTED = new Set(["cleared", "reported"]);

/**
 * Sum output VAT for ZATCA-accepted documents whose issue_date falls within [from, to] inclusive.
 *
 * ‏**والمستبعَدُ يُعَدّ ويُقال، ولا يُبتلَع.** الشرطُ `zatca_status ∈ {cleared, reported}` مقصودٌ
 * ‏ولم يُغيَّر: الإقرارُ وثيقةٌ ضريبيّة، وتغييرُ قاعدة احتسابه دعوًى في القانون لا في الكود،
 * ‏ولا أعتمد صيغةً بلا مصدرٍ أوّليّ. **لكنّ الصمت ليس حيادًا:** الزكاة خارج النطاق بأمر
 * ‏المالك، فكلُّ فاتورةٍ تبقى `not_submitted` ⇒ الإقرارُ يطبع **أصفارًا** فوق فواتيرَ
 * ‏صادرة، والمحاسبُ لا يفرّق بين «لا مبيعات» و«لا شيءَ مرّ عبر الزكاة». فصار يُعيد
 * `excludedCount` و`excludedVat`: ما استُبعد، ليُعرَض تنبيهًا على الشاشة.
 */
export function vatReturnSummary(docs: VatDoc[], from: string, to: string): VatReturnSummary {
  let salesBase = 0, salesVat = 0, creditBase = 0, creditVat = 0, invoiceCount = 0, creditNoteCount = 0;
  let excludedCount = 0, excludedVat = 0;
  for (const d of docs) {
    if (!d.issue_date || d.issue_date < from || d.issue_date > to) continue;
    if (!ACCEPTED.has(d.zatca_status ?? "")) {
      // ‏داخل الفترة وليس وثيقةً مقبولةً لدى الزكاة — يُعَدّ ليُقال، لا ليُحتسب.
      if (d.status !== "cancelled" && d.status !== "draft") { excludedCount += 1; excludedVat += round2(d.vat_amount); }
      continue;
    }
    const base = round2(d.subtotal), vat = round2(d.vat_amount);
    if (d.note_type === "credit") {
      creditBase += base; creditVat += vat; creditNoteCount += 1;
    } else {
      // regular invoice or debit note — both add to output VAT
      salesBase += base; salesVat += vat; invoiceCount += 1;
    }
  }
  return {
    from, to,
    salesBase: round2(salesBase), salesVat: round2(salesVat),
    creditBase: round2(creditBase), creditVat: round2(creditVat),
    netBase: round2(salesBase - creditBase), netVat: round2(salesVat - creditVat),
    invoiceCount, creditNoteCount, excludedCount, excludedVat: round2(excludedVat),
  };
}

// ============================================================================
// 2. Receivables aging
// ============================================================================
export type AgingDoc = {
  id: string;
  invoice_number: string | null;
  client_name: string;
  issue_date: string | null;
  due_date: string | null;
  total: number;
  paid_amount: number;
  status: string;
  zatca_status: string | null;
};

export const AGING_BUCKETS = ["current", "d1_30", "d31_60", "d61_90", "d90_plus"] as const;
export type AgingBucket = (typeof AGING_BUCKETS)[number];

export type AgingLine = AgingDoc & { outstanding: number; daysOverdue: number; bucket: AgingBucket };
export type AgingReport = {
  asOf: string;
  totals: Record<AgingBucket, { count: number; amount: number }>;
  lines: AgingLine[];
  totalOutstanding: number;
};

/** Which bucket a number of days-past-due falls in. 0 or negative ⇒ not yet due ⇒ current. */
export function agingBucket(daysOverdue: number): AgingBucket {
  if (daysOverdue <= 0) return "current";
  if (daysOverdue <= 30) return "d1_30";
  if (daysOverdue <= 60) return "d31_60";
  if (daysOverdue <= 90) return "d61_90";
  return "d90_plus";
}

/**
 * Age every OPEN receivable (outstanding > 0) as of `asOf` ('YYYY-MM-DD').
 * A missing due_date is treated as not-yet-due (current) — we never fabricate an overdue age.
 *
 * ‏**والاستحقاقُ من حالة الفاتورة لا من حالتها لدى الزكاة** — `isCollectable` نفسُها التي
 * ‏تقرؤها لوحةُ التحكّم و`/finance`. كان الشرطُ هنا `zatca_status ∈ {cleared, reported}`،
 * ‏والزكاةُ خارج النطاق بأمر المالك فكلُّ فاتورةٍ تبقى `not_submitted` ⇒ **جدولُ الأعمار
 * ‏كان يكاد يكون فارغًا دائمًا** — وهو الجدول الذي يُقرأ لمعرفة مَن يتأخّر في السداد.
 * ‏ولو أُصلحت المؤشّراتُ وحدها لاختلفت الشاشتان: ١٠٠٦٢٫٥٠ في `/finance` و٨٦٢٫٥٠ هنا.
 */
export function receivablesAging(docs: AgingDoc[], asOf: string): AgingReport {
  const totals = Object.fromEntries(AGING_BUCKETS.map((b) => [b, { count: 0, amount: 0 }])) as AgingReport["totals"];
  const lines: AgingLine[] = [];
  let totalOutstanding = 0;

  for (const d of docs) {
    if (!isCollectable(d)) continue;
    const outstanding = round2(d.total - d.paid_amount);
    if (outstanding <= 0) continue; // fully paid or credit → not a receivable
    const daysOverdue = d.due_date ? Math.max(0, daysBetween(d.due_date, asOf)) : 0;
    const bucket = agingBucket(daysOverdue);
    totals[bucket].count += 1;
    totals[bucket].amount = round2(totals[bucket].amount + outstanding);
    totalOutstanding = round2(totalOutstanding + outstanding);
    lines.push({ ...d, outstanding, daysOverdue, bucket });
  }
  // most overdue first, then largest balance
  lines.sort((a, b) => b.daysOverdue - a.daysOverdue || b.outstanding - a.outstanding);
  return { asOf, totals, lines, totalOutstanding };
}

// ============================================================================
// Period helpers (for the VAT-return period selector) — testable, TZ-free.
// ============================================================================
export type PeriodPreset = "this_month" | "this_quarter" | "last_quarter" | "this_year";

const pad = (n: number) => String(n).padStart(2, "0");
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m = 1..12

/** Resolve a preset to an inclusive {from, to} range, relative to `ref` ('YYYY-MM-DD'). */
export function periodRange(preset: PeriodPreset, ref: string): { from: string; to: string } {
  const [y, m] = ref.split("-").map(Number); // m = 1..12
  switch (preset) {
    case "this_month":
      return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDayOfMonth(y, m))}` };
    case "this_quarter": {
      const qs = Math.floor((m - 1) / 3) * 3 + 1; // 1,4,7,10
      return { from: `${y}-${pad(qs)}-01`, to: `${y}-${pad(qs + 2)}-${pad(lastDayOfMonth(y, qs + 2))}` };
    }
    case "last_quarter": {
      const curQs = Math.floor((m - 1) / 3) * 3 + 1;
      let ly = y, qs = curQs - 3;
      if (qs < 1) { qs = 10; ly = y - 1; }
      return { from: `${ly}-${pad(qs)}-01`, to: `${ly}-${pad(qs + 2)}-${pad(lastDayOfMonth(ly, qs + 2))}` };
    }
    case "this_year":
      return { from: `${y}-01-01`, to: `${y}-12-31` };
  }
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
