import { describe, it, expect } from "vitest";
import { certificateSummaryAr } from "./summary-ar";
import { REPORT_TYPE_AR } from "@/lib/types";

describe("نصُّ الشهادة", () => {
  /*
   * ‏الحارسُ الحقيقيّ: **كلُّ** أنواع التقارير تمرّ، مذكّرُها ومؤنّثُها، ولا صفةَ
   * ‏مؤنّثة تُسنَد إلى نوعٍ مذكّر. وأيُّ نوعٍ يُضاف غدًا يدخل هذا الفحص تلقائيًّا.
   */
  it("‏لا صفةَ مسنَدة إلى نوع التقرير — لكلّ الأنواع", () => {
    const types = Object.values(REPORT_TYPE_AR);
    expect(types.length).toBeGreaterThan(0);
    for (const t of types) {
      const s = certificateSummaryAr(t, "تقرير اختبار — قرص التحميل");
      expect(s, t).not.toMatch(/معتمدة وصحيحة/);
      expect(s, t).toContain("باعتماد هذه الوثيقة وصحّة بياناتها");
      expect(s, t).toContain(t);
    }
  });

  it("‏بلا عنوان: النوع وحدَه، بلا أقواسٍ فارغة", () => {
    const s = certificateSummaryAr("دراسة تربة", null);
    expect(s).not.toMatch(/«\s*»/);
    expect(s).toContain("دراسة تربة");
  });
});
