import { describe, it, expect } from "vitest";
import { STAGING_INSTRUMENTS } from "../../../scripts/staging-instruments.mjs";
import { REQUIRED_EQUIPMENT } from "./equipment-requirements";
import { EQUIPMENT_CATEGORY_AR } from "@/lib/types";

/**
 * ‏بيئة الاختبار يجب أن تكون **قابلة لإصدار شهادة**، وإلّا فهي بيئةٌ تُخضِّر المجموعة بلا
 * ‏أن تُنفِّذ أهمّ ما فيها.
 *
 * ‏بوّابة إصدار الشهادة صارمة: كل متطلّب جهازٍ لنوع الاختبار يجب أن يُشبعه جهازٌ مربوط
 * ‏**من فئته** وبمعايرة سارية يوم التنفيذ. فإن لم تحمل البذرة جهازًا من كل فئة مطلوبة، لا
 * ‏شهادة تُصدَر على staging أبدًا — وترتدّ رحلات الشهادة والتقرير إلى `test.skip("لا شهادات
 * ‏في هذه البيئة")`، فيُقرأ النقص **بيانات ناقصة** وهو في الحقيقة **عيبٌ في البذرة**.
 *
 * ‏وهذا وقع فعلًا: كُتبت الفئتان `spt` و`molds`، وليست أيّ منهما فئةً يعرفها المنتج، فلم
 * ‏يكن أيّ اختبار على staging قابلًا للاعتماد بشهادة. لم يُنتج ذلك خطأً أحمر بل صمتًا
 * ‏أخضر — وهو نفس نمط «التخطّي ليس تغطية».
 */
describe("أجهزة بيئة الاختبار تُشبع كل متطلّبات المعايرة", () => {
  const seeded = new Set(STAGING_INSTRUMENTS.map((i) => i.category));

  it("كل فئة في البذرة فئةٌ يعرفها المنتج", () => {
    // ‏فئة خارج `EQUIPMENT_CATEGORY_AR` تُعرَض للمستخدم بمفتاحها الإنجليزي الخام، ولا
    // ‏يُشبع بها متطلّب قطّ. الفشل هنا أرخص من اكتشافها في رحلة قبول متخطّاة.
    const unknown = STAGING_INSTRUMENTS.filter((i) => !(i.category in EQUIPMENT_CATEGORY_AR));
    expect(unknown.map((i) => `${i.code}:${i.category}`)).toEqual([]);
  });

  it("لكل متطلّب في كل نوع اختبار جهازٌ في البذرة يُشبعه", () => {
    const unmet: string[] = [];
    for (const [testKey, requirements] of Object.entries(REQUIRED_EQUIPMENT)) {
      for (const r of requirements) {
        // ‏`categories` بأكثر من عنصر = «أيٌّ منها يكفي» (مخروط رملي أو جهاز نووي مثلًا).
        if (!r.categories.some((c) => seeded.has(c))) unmet.push(`${testKey}/${r.id}`);
      }
    }
    expect(unmet).toEqual([]);
  });

  it("جهازٌ واحد على الأقل لا يتطلّب معايرة — الفرع الآخر في الشارات", () => {
    expect(STAGING_INSTRUMENTS.some((i) => !i.requiresCalibration)).toBe(true);
  });

  it("الرموز فريدة — البذرة تُحدِّث بالرمز، فتكراره يعني صفًّا لا يُكتب أبدًا", () => {
    const codes = STAGING_INSTRUMENTS.map((i) => i.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});
