import { describe, it, expect } from "vitest";
import { traceabilityEditPolicy } from "./traceability-edit";

const base = { status: "draft", hasValidCertificate: false, canEnter: true, canReview: true };

describe("traceabilityEditPolicy", () => {
  it("‏قبل الاعتماد: مسار الإدخال كما كان — tests.enter وحدها تكفي", () => {
    expect(traceabilityEditPolicy({ ...base, canReview: false })).toEqual({
      editable: true, reason: null, postApproval: false,
    });
    expect(traceabilityEditPolicy({ ...base, status: "completed", canReview: false }).editable).toBe(true);
  });

  it("‏وبلا صلاحية إدخال يُمنع، ويُقال السبب لا يُترك الحقل صامتًا", () => {
    const p = traceabilityEditPolicy({ ...base, canEnter: false, canReview: false });
    expect(p.editable).toBe(false);
    expect(p.reason).toBeTruthy();
  });

  /*
   * ‏جوهر الإصلاح: قبل هذا كان الجواب «لا» للجميع على اختبار معتمد — والبوابة تطلب الحقل نفسه
   * الذي جُمِّد. اختبار معتمد بلا شهادة سارية لم يكن له مخرج في المنتج إطلاقًا.
   */
  it("‏بعد الاعتماد وبلا شهادة سارية: المراجع يصحّح، وهو تصحيحٌ يُدقَّق", () => {
    expect(traceabilityEditPolicy({ ...base, status: "approved" })).toEqual({
      editable: true, reason: null, postApproval: true,
    });
  });

  it("‏وبعد الاعتماد لا يصحّح الفنّي بعد توقيع المراجع", () => {
    const p = traceabilityEditPolicy({ ...base, status: "approved", canReview: false });
    expect(p.editable).toBe(false);
    expect(p.reason).toContain("صلاحية المراجعة");
    expect(p.postApproval).toBe(true);
  });

  it("‏شهادة سارية تُجمِّد الأثر للجميع — حتى المدير", () => {
    const p = traceabilityEditPolicy({ ...base, status: "approved", hasValidCertificate: true });
    expect(p.editable).toBe(false);
    expect(p.reason).toContain("ألغِ الشهادة");
  });

  it("‏والشهادة الملغاة لا تُجمِّد: الإلغاء هو بالضبط مسار «أخطأنا فصحّحنا»", () => {
    // hasValidCertificate يُحسب على status='valid' وحدها — الملغاة/المحدَّثة تمرّ.
    expect(traceabilityEditPolicy({ ...base, status: "approved", hasValidCertificate: false }).editable).toBe(true);
  });

  it("‏التجميد بالشهادة يسبق كل شيء — قبل الاعتماد أيضًا (شهادة تقرير تضمّ الاختبار)", () => {
    const p = traceabilityEditPolicy({ ...base, status: "completed", hasValidCertificate: true });
    expect(p.editable).toBe(false);
    expect(p.postApproval).toBe(false);
  });
});
