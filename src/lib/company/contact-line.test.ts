import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { contactParts, partDir, CONTACT_SEP } from "./contact-line";
import { ContactLine } from "@/components/company/contact-line";

/**
 * ‏عيبان يثبّتهما هذا الملف، وكلاهما وقع فعلًا على وثيقة تخرج للعميل:
 *
 * ‏**١) رقمٌ ليس رقم المختبر.** ذيل بوّابة التحقّق العامة كان يحمل `+966 55 929 9897`
 * ‏مكتوبًا في الشيفرة بينما رقم المختبر في `company_settings` هو `00966 0511451505`.
 * ‏لا يكشفه بناء ولا نوعٌ ولا اختبار لقطة — النصّ سليم تمامًا وخطؤه في الواقع.
 * ‏القاعدة: **يُقرأ أو يُحذف، ولا يُخمَّن.**
 *
 * ‏**٢) الرقم الصحيح مطبوعًا مقلوبًا.** رأيتُه بعيني على شهادة الإنتاج: «0511451505 00966».
 * ‏السبب في `contact-line.ts` — والمهمّ هنا أن الفحص يقود **التصيير** لا الدالّة وحدها،
 * ‏لأن `contactParts` قد تصيب الاتجاه بينما الوثيقة لا تمرّره إلى `<bdi>` أصلًا.
 */

const LAB_PHONE = "00966 0511451505";

describe("contactParts — ماذا يُطبع أصلًا", () => {
  it("يُبقي الترتيب ويحذف الغائب بلا فاصل معلّق", () => {
    const parts = contactParts(["شركة جهود برو المحدودة", null, LAB_PHONE, "jpro.sa"]);
    expect(parts.map((p) => p.text)).toEqual(["شركة جهود برو المحدودة", LAB_PHONE, "jpro.sa"]);
  });

  it("لا يخترع رقمًا افتراضيًّا حين يغيب الهاتف", () => {
    const parts = contactParts(["شركة جهود برو المحدودة", null, null, null]);
    expect(parts.map((p) => p.text).join(CONTACT_SEP)).not.toMatch(/9897|\d{3}/);
  });

  it("الفراغات والقيم الفارغة تُسقَط كالغائب", () => {
    expect(contactParts(["", "   ", undefined, null])).toEqual([]);
  });
});

describe("partDir — أي مقطع يُعزل يسارًا", () => {
  it("الأرقام والنطاقات والبريد ⇒ ltr", () => {
    for (const s of [LAB_PHONE, "jpro.sa", "info@jpro.sa", "+966 13 000 0000"]) {
      expect(partDir(s)).toBe("ltr");
    }
  });

  it("النصّ العربي ⇒ rtl، ولو حمل أرقامًا", () => {
    expect(partDir("الدمام - شارع أبوبكر - حي المنار")).toBe("rtl");
    expect(partDir("سجل تجاري 2050204481")).toBe("rtl");
  });
});

describe("ContactLine — التصيير هو الدليل", () => {
  it("يعزل الهاتف بـ<bdi dir=\"ltr\"> — بدونه يُطبع مقلوبًا", () => {
    const html = renderToStaticMarkup(createElement(ContactLine, { parts: [LAB_PHONE, "jpro.sa", "الدمام"] }));
    expect(html).toContain(`<bdi dir="ltr">${LAB_PHONE}</bdi>`);
    expect(html).toContain('<bdi dir="rtl">الدمام</bdi>');
  });

  it("يفصل بـ« · » بين المقاطع ولا يبدأ بفاصل", () => {
    const html = renderToStaticMarkup(createElement(ContactLine, { parts: [null, LAB_PHONE, "jpro.sa"] }));
    expect(html).toContain(CONTACT_SEP);
    expect(html.indexOf(CONTACT_SEP)).toBeGreaterThan(html.indexOf(LAB_PHONE));
  });

  it("لا بيانات ⇒ لا عنصر أصلًا (لا فاصل وحيد ولا سطر فارغ)", () => {
    expect(renderToStaticMarkup(createElement(ContactLine, { parts: [null, undefined, ""] }))).toBe("");
  });
});
