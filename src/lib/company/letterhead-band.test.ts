import { describe, it, expect } from "vitest";
import { bandClipPath, servicesLine, TAB, BAR_RATIO } from "./letterhead-band";

/**
 * ‏الترويسة شكلٌ مقيس من ورقة المالك، لا ذوقٌ. وما يحرسه هذا الفحص ليس «تبدو حسنة» بل
 * ‏أن الأرقام لم تنزلق: `clip-path` سلسلةُ نصٍّ يبتلعها المتصفّح صامتًا لو أخطأت،
 * ‏فيخرج الشريط مستطيلًا بلا لسان ولا يكسر شيء.
 */
describe("هندسة شريط الترويسة", () => {
  it("‏الترويسة: شريط كامل العرض ثم لسانٌ يضيق نزولًا", () => {
    const p = bandClipPath(false);
    expect(p.startsWith("polygon(")).toBe(true);
    expect(p).toContain("0% 0%");
    expect(p).toContain("100% 0%");
    // ‏اللسان أضيق في أسفله منه في أعلاه — وهو ما يجعله شبه منحرف لا مستطيلًا.
    expect(TAB.bottomEnd - TAB.bottomStart).toBeLessThan(TAB.topEnd - TAB.topStart);
  });

  it("‏التذييل هو الترويسة معكوسة رأسيًّا — لا شكلٌ ثانٍ يُصان على حدة", () => {
    const head = bandClipPath(false);
    const foot = bandClipPath(true);
    expect(foot).not.toEqual(head);
    const ys = (s: string) => s.slice(8, -1).split(", ").map((pt) => Number(pt.split(" ")[1]!.replace("%", "")));
    expect(ys(foot)).toEqual(ys(head).map((y) => 100 - y));
  });

  it("‏الشريط المصمت يشغل أغلب الارتفاع واللسان أقلّه — كنسبة الورقة الأصلية 37:23", () => {
    expect(BAR_RATIO).toBeGreaterThan(50);
    expect(BAR_RATIO).toBeLessThan(70);
  });

  it("‏كل النسب داخل حدود الصفحة", () => {
    for (const v of Object.values(TAB)) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(100);
    }
  });
});

describe("سطر الخدمات", () => {
  it("‏يُقرأ من الإعدادات كما هو", () => {
    expect(servicesLine("اختبار تربة - اختبار خرسانة")).toBe("اختبار تربة - اختبار خرسانة");
  });

  // ‏لا سطرَ مخترعًا: وصفُ خدماتٍ لم يكتبها المختبر يصف مختبرًا آخر.
  it.each([null, undefined, "", "   "])("‏غيابه يُسقطه ولا يستبدله (%p)", (v) => {
    expect(servicesLine(v)).toBeNull();
  });
});
