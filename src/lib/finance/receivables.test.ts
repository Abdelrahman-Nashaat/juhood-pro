import { describe, it, expect } from "vitest";
import { receivablesKpis, isCollectable, type ReceivableDoc } from "./receivables";

const doc = (over: Partial<ReceivableDoc> = {}): ReceivableDoc => ({
  total: 1000, paid_amount: 0, status: "issued", zatca_status: "cleared", note_type: null,
  due_date: null, issue_date: "2026-07-01", ...over,
});
const TODAY = "2026-07-09";

describe("receivables KPIs (shared dashboard + /finance definition)", () => {
  it("drafts, cancelled and rejected clearances never count", () => {
    const { outstanding } = receivablesKpis(
      [
        doc({ status: "draft", zatca_status: null }),
        doc({ status: "cancelled" }),
        doc({ zatca_status: "rejected" }),
        doc({ zatca_status: "signed" }), // signed-but-not-cleared is not yet a receivable
      ],
      TODAY,
    );
    expect(outstanding).toBe(0);
  });

  it("credit notes subtract their unapplied value from receivables", () => {
    const { outstanding } = receivablesKpis(
      [doc(), doc({ note_type: "credit", total: 300 })],
      TODAY,
    );
    expect(outstanding).toBe(700);
  });

  it("debit notes add like invoices", () => {
    const { outstanding } = receivablesKpis(
      [doc(), doc({ note_type: "debit", total: 200 })],
      TODAY,
    );
    expect(outstanding).toBe(1200);
  });

  it("clamps at zero: overpayment and excess credit never produce negative receivables", () => {
    const { outstanding } = receivablesKpis(
      [doc({ paid_amount: 1200 }), doc({ note_type: "credit", total: 500 })],
      TODAY,
    );
    expect(outstanding).toBe(0);
  });

  it("overdue counts only past-due unpaid positive documents", () => {
    const { overdue } = receivablesKpis(
      [
        doc({ due_date: "2026-07-01", paid_amount: 400 }), // 600 past due
        doc({ due_date: "2026-08-01" }), // not due yet
        doc({ note_type: "credit", total: 100, due_date: "2026-01-01" }), // a credit note is never overdue
      ],
      TODAY,
    );
    expect(overdue).toBe(600);
  });

  it("net invoiced this month subtracts same-month credit notes", () => {
    const { thisMonth } = receivablesKpis(
      [
        doc({ issue_date: "2026-07-05" }),
        doc({ issue_date: "2026-06-20" }), // previous month
        doc({ note_type: "credit", total: 250, issue_date: "2026-07-06" }),
      ],
      TODAY,
    );
    expect(thisMonth).toBe(750);
  });

  it("isCollectable matches the documented rule", () => {
    expect(isCollectable({ status: "paid", zatca_status: "reported" })).toBe(true);
    expect(isCollectable({ status: "partially_paid", zatca_status: "cleared" })).toBe(true);
    expect(isCollectable({ status: "issued", zatca_status: "signed" })).toBe(false);
    expect(isCollectable({ status: "draft", zatca_status: null })).toBe(false);
  });
});
