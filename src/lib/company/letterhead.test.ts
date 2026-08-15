import { describe, it, expect } from "vitest";
import { letterheadLine } from "./letterhead-line";

/**
 * ‏العيب الذي يثبّته هذا الملف: ذيل بوّابة التحقّق العامة كان يحمل الهاتف
 * `+966 55 929 9897` مكتوبًا في الشيفرة، بينما رقم المختبر في `company_settings`
 * `00966 0511451505`. الصفحة الوحيدة التي يفتحها طرفٌ خارجي للتأكّد من شهادة كانت
 * تدلّه على رقمٍ ليس رقم المختبر — ولا يكشف ذلك بناءٌ ولا نوعٌ ولا اختبار لقطة، لأن
 * النصّ سليم تمامًا وخطؤه في الواقع لا في الشيفرة. القاعدة إذن: **يُقرأ أو يُحذف،
 * ولا يُخمَّن.**
 */
describe("letterheadLine", () => {
  it("يجمع الحقول الموجودة بفاصل واحد", () => {
    expect(
      letterheadLine({
        nameAr: "شركة جهود برو المحدودة",
        address: "الدمام - حي المنار",
        phone: "00966 0511451505",
        website: "jpro.sa",
      }),
    ).toBe("شركة جهود برو المحدودة · الدمام - حي المنار · 00966 0511451505 · jpro.sa");
  });

  it("يحذف الحقل الغائب ولا يترك فاصلًا معلّقًا", () => {
    expect(letterheadLine({ nameAr: "شركة جهود برو المحدودة", address: null, phone: null, website: "jpro.sa" }))
      .toBe("شركة جهود برو المحدودة · jpro.sa");
  });

  it("يعيد نصًّا فارغًا حين لا تتوفّر بيانات — فلا يُطبع فاصل وحيد", () => {
    expect(letterheadLine({ nameAr: null, address: null, phone: null, website: null })).toBe("");
  });

  it("لا يخترع رقمًا افتراضيًّا حين يغيب الهاتف", () => {
    const line = letterheadLine({ nameAr: "شركة جهود برو المحدودة", address: null, phone: null, website: null });
    expect(line).not.toMatch(/9897|\d{3}/);
  });
});
