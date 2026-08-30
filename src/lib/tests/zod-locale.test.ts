import { describe, it, expect } from "vitest";
import { runTestCalc } from "./run";

/**
 * ‏**رسالةُ التحقّق تصل المستخدم بالعربية — أو لا تصل.**
 *
 * ‏رأيتُها بعيني في كشف بروكتور المطبوع على الإنتاج:
 * «Invalid input: expected number, received undefined»
 * ‏مطبوعةً في وثيقةٍ عربية تخرج لعميل.
 *
 * ‏والفحصُ يمرّ من `runTestCalc` نفسِها لا من `z.config` مباشرةً: **المقياسُ هو ما يصل
 * ‏المستخدم**، لا ما ضُبط في مكانٍ ما. ولو ضُبطت اللغةُ في وحدةٍ لا تُنفَّذ لبقي الفحصُ
 * ‏أحمرَ — وهو المطلوب منه بالضبط.
 */
describe("رسائل التحقّق بالعربية", () => {
  it("‏مدخلاتٌ ناقصة تُنتج رسالةً عربية لا إنجليزية", () => {
    const run = runTestCalc("proctor", {});
    expect(run.ok).toBe(false);
    if (run.ok) return;
    // ‏«Invalid input: expected number, received undefined» تسقط هنا.
    expect(run.error, run.error).not.toMatch(/Invalid input|expected|received|Required/i);
    expect(run.error, run.error).toMatch(/[؀-ۿ]/);
  });

  /*
   * ‏والرسالةُ تسمّي الحقل. «قيمةٌ ناقصة» وحدها تترك الفنّيَّ يبحث في نموذجٍ فيه عشرات
   * ‏الخانات — والغرضُ من الرسالة أن تُقصّر الطريق لا أن تُعلن الفشل.
   */
  it("‏الرسالة تسمّي الحقل الناقص", () => {
    const run = runTestCalc("proctor", {});
    if (run.ok) throw new Error("‏كان يُنتظر فشلُ التحقّق");
    expect(run.error, run.error).toMatch(/«[^»]+»/);
  });

  it("‏نوعُ اختبارٍ غير مدعوم يُقال بالعربية كذلك", () => {
    const run = runTestCalc("not_a_test", {});
    expect(run.ok).toBe(false);
    if (!run.ok) expect(run.error).toMatch(/[؀-ۿ]/);
  });
});
