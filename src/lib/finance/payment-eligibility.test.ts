import { describe, it, expect } from "vitest";
import { canRecordPaymentOn, paymentBlockedReasonAr, PAYMENT_BLOCKED_STATUSES } from "./payment-eligibility";
import { INVOICE_STATUS_AR } from "@/lib/types";
import type { InvoiceStatus } from "@/lib/types";

const ALL = Object.keys(INVOICE_STATUS_AR) as InvoiceStatus[];

describe("قبولُ دفعةٍ على فاتورة", () => {
  it("‏الحالاتُ الستّ كلُّها محكومٌ عليها — لا حالةَ تمرّ بلا قرار", () => {
    expect(ALL).toHaveLength(6);
    for (const s of ALL) expect(typeof canRecordPaymentOn(s)).toBe("boolean");
  });

  it("‏الملغاة تُمنع، وما عداها يُقبل", () => {
    for (const s of ALL) {
      expect(canRecordPaymentOn(s), s).toBe(s !== "cancelled");
    }
    expect(PAYMENT_BLOCKED_STATUSES).toEqual(["cancelled"]);
  });

  /*
   * ‏المسودّة مقبولةٌ **بقصد**: «مسودّةٌ قبضت عربونًا تنقلب إلى `partially_paid`» —
   * ‏تعليقُ `invoice-detail` نفسُه. وهذا ما كان الشرطُ القديم (`zatca_icv != null`)
   * ‏يمنعه، فيمنع العربونَ على المسودّة وهو المقصودُ أصلًا.
   */
  it("‏المسودّة تُقبل — والعربونُ عليها هو ما كان الشرطُ القديم يمنعه", () => {
    expect(canRecordPaymentOn("draft")).toBe(true);
  });

  it("‏حالةٌ غائبة تُمنع — الغيابُ ليس إذنًا", () => {
    expect(canRecordPaymentOn(null)).toBe(false);
    expect(canRecordPaymentOn(undefined)).toBe(false);
    expect(paymentBlockedReasonAr(null)).toContain("تعذّر تحديد حالة الفاتورة");
  });

  it("‏سببُ المنع يُقال بالعربية، ولا سببَ حين لا منع", () => {
    expect(paymentBlockedReasonAr("cancelled")).toContain("ملغاة");
    for (const s of ALL) {
      if (s === "cancelled") continue;
      expect(paymentBlockedReasonAr(s), s).toBeNull();
    }
  });
});
