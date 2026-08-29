import { describe, it, expect } from "vitest";
import { receivablesKpis, isCollectable, type ReceivableDoc } from "./receivables";

const doc = (over: Partial<ReceivableDoc> = {}): ReceivableDoc => ({
  total: 1000, paid_amount: 0, status: "issued", zatca_status: "cleared", note_type: null,
  due_date: null, issue_date: "2026-07-01", ...over,
});
const TODAY = "2026-07-09";

describe("receivables KPIs (shared dashboard + /finance definition)", () => {
  it("drafts and cancelled never count", () => {
    const { outstanding } = receivablesKpis(
      [doc({ status: "draft", zatca_status: null }), doc({ status: "cancelled" })],
      TODAY,
    );
    expect(outstanding).toBe(0);
  });

  /*
   * ‏**انحدارٌ مقيسٌ على بيانات الإنتاج، لا حالةٌ متخيَّلة.**
   *
   * ‏كان الشرط يزيد `zatca_status ∈ {cleared, reported}`؛ والزكاة خارج النطاق بأمر
   * ‏المالك فكلُّ فاتورةٍ تبقى `not_submitted` ⇒ **كلُّ** دَينٍ يسقط من الحساب.
   * ‏والأرقام هنا هي أرقام الإنتاج يوم ٢٠٢٦-٠٨-٢٩ حرفيًّا: ٩٢٠٠ متبقّية كانت مخفيّة،
   * ‏و٨٦٢٫٥٠ ظاهرة، والصحيح ١٠٠٦٢٫٥٠.
   *
   * ‏والاختبارُ القديم كان **يثبّت العطب**: `isCollectable({status:"issued",
   * zatca_status:"signed"}) === false` ‏سطرٌ أخضر يصف بالضبط ما يمحو الدَّين.
   */
  it("‏فاتورةٌ لم تُرسَل للزكاة تبقى دَينًا — الزكاة خارج النطاق ولا تمحو المستحقّ", () => {
    const { outstanding } = receivablesKpis(
      [
        doc({ status: "partially_paid", zatca_status: "not_submitted", total: 13800, paid_amount: 4600 }),
        doc({ status: "issued", zatca_status: "reported", total: 862.5, paid_amount: 0 }),
      ],
      TODAY,
    );
    expect(outstanding).toBe(10062.5);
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

  it("isCollectable يحكم بحالة الفاتورة وحدها", () => {
    for (const status of ["issued", "partially_paid", "paid", "overdue"]) {
      expect(isCollectable({ status }), status).toBe(true);
    }
    for (const status of ["draft", "cancelled"]) {
      expect(isCollectable({ status }), status).toBe(false);
    }
  });
});
