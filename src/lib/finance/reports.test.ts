import { describe, it, expect } from "vitest";
import {
  daysBetween, agingBucket, vatReturnSummary, receivablesAging, periodRange,
  type VatDoc, type AgingDoc,
} from "./reports";

describe("daysBetween (UTC, TZ-free)", () => {
  it("counts whole days both directions", () => {
    expect(daysBetween("2026-06-10", "2026-06-23")).toBe(13);
    expect(daysBetween("2026-06-30", "2026-06-23")).toBe(-7);
    expect(daysBetween("2026-01-01", "2027-01-01")).toBe(365); // 2026 is not a leap year
    expect(daysBetween("2026-05-01", "2026-06-23")).toBe(53);
    expect(daysBetween("2026-03-01", "2026-06-23")).toBe(114);
  });
});

describe("agingBucket", () => {
  it("maps days-overdue to buckets at the boundaries", () => {
    expect(agingBucket(-5)).toBe("current");
    expect(agingBucket(0)).toBe("current");
    expect(agingBucket(1)).toBe("d1_30");
    expect(agingBucket(30)).toBe("d1_30");
    expect(agingBucket(31)).toBe("d31_60");
    expect(agingBucket(60)).toBe("d31_60");
    expect(agingBucket(61)).toBe("d61_90");
    expect(agingBucket(90)).toBe("d61_90");
    expect(agingBucket(91)).toBe("d90_plus");
  });
});

describe("vatReturnSummary", () => {
  const docs: VatDoc[] = [
    { issue_date: "2026-04-15", status: "issued", note_type: null, zatca_status: "cleared", subtotal: 1000, vat_amount: 150 },
    { issue_date: "2026-05-20", status: "issued", note_type: null, zatca_status: "reported", subtotal: 2000, vat_amount: 300 },
    { issue_date: "2026-06-01", status: "issued", note_type: "credit", zatca_status: "cleared", subtotal: 500, vat_amount: 75 },
    { issue_date: "2026-06-10", status: "issued", note_type: "debit", zatca_status: "cleared", subtotal: 200, vat_amount: 30 },
    { issue_date: "2026-07-01", status: "issued", note_type: null, zatca_status: "cleared", subtotal: 999, vat_amount: 149.85 }, // out of period
    { issue_date: "2026-05-01", status: "draft", note_type: null, zatca_status: null, subtotal: 400, vat_amount: 60 }, // draft — excluded
    { issue_date: "2026-05-02", status: "issued", note_type: null, zatca_status: "rejected", subtotal: 400, vat_amount: 60 }, // rejected — excluded
  ];
  const s = vatReturnSummary(docs, "2026-04-01", "2026-06-30");

  /*
   * ‏المستبعَدُ يُعَدّ ولا يُبتلَع: الزكاة خارج النطاق بأمر المالك، فكلُّ فاتورةٍ تبقى
   * `not_submitted` ‏والإقرارُ يطبع أصفارًا فوق فواتيرَ صادرة. والعدُّ هو ما يجعل
   * ‏الشاشةَ تفرّق بين «لا مبيعات» و«لا شيءَ مرّ عبر الزكاة».
   */
  it("‏يعُدّ ما استبعده — الصفرُ الصامت لا يُفرَّق عن الصفر الصحيح", () => {
    // ‏المرفوضة وحدها: المسودّة لا تُعَدّ لأنها ليست وثيقةً بعد.
    expect(s.excludedCount).toBe(1);
    expect(s.excludedVat).toBe(60);
  });

  it("sums only accepted docs in-period; debit notes add, credit notes reduce", () => {
    expect(s.salesBase).toBe(3200); // 1000 + 2000 + 200 (debit)
    expect(s.salesVat).toBe(480); // 150 + 300 + 30
    expect(s.creditBase).toBe(500);
    expect(s.creditVat).toBe(75);
    expect(s.netBase).toBe(2700); // 3200 − 500
    expect(s.netVat).toBe(405); // 480 − 75  ← net output VAT for the quarter
    expect(s.invoiceCount).toBe(3);
    expect(s.creditNoteCount).toBe(1);
  });

  it("excludes drafts, rejected, and out-of-period documents", () => {
    // the 07-01 doc (149.85), the draft, and the rejected must not appear anywhere
    expect(s.salesVat).not.toBeCloseTo(480 + 149.85);
    const empty = vatReturnSummary(docs, "2027-01-01", "2027-12-31");
    expect(empty.netVat).toBe(0);
    expect(empty.invoiceCount).toBe(0);
  });
});

describe("receivablesAging", () => {
  const asOf = "2026-06-23";
  const docs: AgingDoc[] = [
    { id: "1", invoice_number: "INV-1", client_name: "أ", issue_date: "2026-06-01", due_date: "2026-06-30", total: 1000, paid_amount: 0, status: "issued", zatca_status: "cleared" }, // future due → current
    { id: "2", invoice_number: "INV-2", client_name: "ب", issue_date: "2026-05-10", due_date: "2026-06-10", total: 500, paid_amount: 100, status: "partially_paid", zatca_status: "cleared" }, // 13d
    { id: "3", invoice_number: "INV-3", client_name: "ج", issue_date: "2026-04-01", due_date: "2026-05-01", total: 2000, paid_amount: 0, status: "overdue", zatca_status: "reported" }, // 53d
    { id: "4", invoice_number: "INV-4", client_name: "د", issue_date: "2026-02-01", due_date: "2026-03-01", total: 300, paid_amount: 0, status: "overdue", zatca_status: "cleared" }, // 114d
    { id: "5", invoice_number: "INV-5", client_name: "هـ", issue_date: "2026-03-20", due_date: "2026-04-20", total: 800, paid_amount: 0, status: "overdue", zatca_status: "cleared" }, // 64d
    { id: "6", invoice_number: "INV-6", client_name: "و", issue_date: "2026-04-01", due_date: "2026-05-01", total: 100, paid_amount: 100, status: "paid", zatca_status: "cleared" }, // fully paid → excluded
    { id: "7", invoice_number: null, client_name: "ز", issue_date: "2026-05-01", due_date: "2026-06-01", total: 700, paid_amount: 0, status: "draft", zatca_status: null }, // draft → excluded
    { id: "8", invoice_number: "INV-8", client_name: "ح", issue_date: "2026-06-05", due_date: null, total: 250, paid_amount: 0, status: "issued", zatca_status: "cleared" }, // no due date → current
  ];
  const r = receivablesAging(docs, asOf);

  it("buckets open receivables by days past due", () => {
    expect(r.totals.current).toEqual({ count: 2, amount: 1250 }); // INV-1 (1000) + INV-8 (250)
    expect(r.totals.d1_30).toEqual({ count: 1, amount: 400 }); // INV-2 outstanding 400
    expect(r.totals.d31_60).toEqual({ count: 1, amount: 2000 }); // INV-3
    expect(r.totals.d61_90).toEqual({ count: 1, amount: 800 }); // INV-5
    expect(r.totals.d90_plus).toEqual({ count: 1, amount: 300 }); // INV-4
    expect(r.totalOutstanding).toBe(4750);
  });

  it("excludes fully-paid and non-accepted invoices, and never fabricates an age for a null due date", () => {
    expect(r.lines.find((l) => l.id === "6")).toBeUndefined();
    expect(r.lines.find((l) => l.id === "7")).toBeUndefined();
    expect(r.lines.find((l) => l.id === "8")!.bucket).toBe("current");
    expect(r.lines).toHaveLength(6);
  });

  it("sorts most-overdue first, then largest balance", () => {
    expect(r.lines.map((l) => l.id)).toEqual(["4", "5", "3", "2", "1", "8"]); // 114,64,53,13,0(1000),0(250)
  });
});

describe("periodRange", () => {
  it("resolves presets relative to a reference date (mid-Q2)", () => {
    expect(periodRange("this_month", "2026-05-15")).toEqual({ from: "2026-05-01", to: "2026-05-31" });
    expect(periodRange("this_quarter", "2026-05-15")).toEqual({ from: "2026-04-01", to: "2026-06-30" });
    expect(periodRange("last_quarter", "2026-05-15")).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    expect(periodRange("this_year", "2026-05-15")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });

  it("rolls last_quarter across the year boundary (Q1 → prior Q4)", () => {
    expect(periodRange("this_quarter", "2026-02-10")).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    expect(periodRange("last_quarter", "2026-02-10")).toEqual({ from: "2025-10-01", to: "2025-12-31" });
  });

  it("handles February end-of-month correctly (non-leap 2026)", () => {
    expect(periodRange("this_month", "2026-02-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
});
