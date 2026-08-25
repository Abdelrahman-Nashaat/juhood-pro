import { describe, it, expect } from "vitest";
import { reviewerIsIndependent } from "./separation-of-duties";

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";

describe("‏استقلال المراجِع عن المنفِّذ — ISO/IEC 17025 §6.2.6 / §7.7.1", () => {
  it("‏يمنع من يراجع عملَ نفسه", () => {
    const r = reviewerIsIndependent(A, A);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("بنفسك");
  });

  it("‏يسمح لزميلٍ آخر", () => {
    expect(reviewerIsIndependent(A, B).ok).toBe(true);
  });

  /*
   * ‏الفراغ **سكوتٌ لا اتّهام**: سجلّات أُدخلت قبل تسجيل المنفِّذ لا يُعرف منفّذها،
   * ‏ومنعُها يقفل عملًا سليمًا بلا دليل. وهذا الفرق هو ما يمنع الحارس أن يصير عائقًا.
   */
  it("‏لا يمنع حين يكون المنفِّذ غير مسجَّل", () => {
    expect(reviewerIsIndependent(null, A).ok).toBe(true);
    expect(reviewerIsIndependent(undefined, A).ok).toBe(true);
    expect(reviewerIsIndependent("", A).ok).toBe(true);
  });

  it("‏يذكر نوع العمل في الرسالة — الاختبار أو التقرير", () => {
    const t = reviewerIsIndependent(A, A, "الاختبار");
    const p = reviewerIsIndependent(A, A, "التقرير");
    if (!t.ok) expect(t.error).toContain("الاختبار");
    if (!p.ok) expect(p.error).toContain("التقرير");
  });

  it("‏الرسالة تستشهد بالبند — لا تكتفي بالمنع", () => {
    const r = reviewerIsIndependent(A, A);
    if (!r.ok) expect(r.error).toContain("ISO/IEC 17025");
  });
});
