import { describe, it, expect } from "vitest";
import { traceabilityEditPolicy, instrumentSetChanged } from "./traceability-edit";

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

describe("instrumentSetChanged", () => {
  const A = "aaaaaaaa-0000-0000-0000-000000000001";
  const B = "bbbbbbbb-0000-0000-0000-000000000002";
  const C = "cccccccc-0000-0000-0000-000000000003";

  /*
   * ‏وقع فعلًا على الإنتاج: تصحيح تاريخ تنفيذ اختبار الكحيلي المعتمد خلّف في سجلّ التدقيق
   * ‏صفَّ «تصحيح أجهزة» بـ`before` مطابقة تمامًا لـ`after` — لأن مسار التاريخ يُعيد استدعاء
   * ‏مسار الأجهزة بالمجموعة نفسها ليُعيد حلّ شهادة المعايرة على اليوم الجديد.
   */
  it("‏المجموعة نفسها ⇒ لا قيد: صفٌّ يشهد بتغييرٍ لم يقع يُفسد الدفتر الذي يقرؤه المدقّق", () => {
    expect(instrumentSetChanged([A, B], [A, B])).toBe(false);
    expect(instrumentSetChanged([], [])).toBe(false);
  });

  it("‏الترتيب ليس تغييرًا — الشرط على المجموعة", () => {
    expect(instrumentSetChanged([A, B, C], [C, A, B])).toBe(false);
  });

  it("‏إضافة أو حذف أو استبدال ⇒ يُقيَّد", () => {
    expect(instrumentSetChanged([A], [A, B])).toBe(true);
    expect(instrumentSetChanged([A, B], [A])).toBe(true);
    expect(instrumentSetChanged([A, B], [A, C])).toBe(true);
    expect(instrumentSetChanged([], [A])).toBe(true);
  });

  it("‏`null` تعني تعذّرت القراءة لا «لا أجهزة» — فلا يُدّعى عدم التغيير", () => {
    expect(instrumentSetChanged(null, [])).toBe(true);
    expect(instrumentSetChanged(null, [A])).toBe(true);
  });
});
