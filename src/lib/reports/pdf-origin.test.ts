import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolvePdfOrigin, pdfTargetUrl } from "./pdf-origin";

describe("أصلُ طباعة الـPDF — من الخادم لا من الطلب", () => {
  it("‏التجاوزُ الصريح يسبق كلَّ شيء", () => {
    expect(resolvePdfOrigin({ PDF_ORIGIN: "https://jpro.example/x", VERCEL_URL: "d.vercel.app" }))
      .toBe("https://jpro.example");
  });

  it("‏الإنتاج: نطاقُ المشروع الثابت لا عنوانُ النشرة", () => {
    expect(resolvePdfOrigin({
      VERCEL_ENV: "production",
      VERCEL_PROJECT_PRODUCTION_URL: "juhood-pro.vercel.app",
      VERCEL_URL: "juhood-pro-abc123.vercel.app",
    })).toBe("https://juhood-pro.vercel.app");
  });

  /*
   * ‏والمعاينة تطبع **نفسَها**: لو رجعت إلى نطاق الإنتاج لخرجت من فرعٍ تجريبيّ وثيقةٌ
   * ‏محتواها من الإنتاج — وهي أسوأ صور الالتباس، بيئتان بمظهرٍ واحد.
   */
  it("‏المعاينة: عنوانُ النشرة نفسِها", () => {
    expect(resolvePdfOrigin({ VERCEL_ENV: "preview", VERCEL_URL: "jp-abc.vercel.app" }))
      .toBe("https://jp-abc.vercel.app");
  });

  it("‏محلّيًّا: منفذُ الجهاز", () => {
    expect(resolvePdfOrigin({ PORT: "3100" })).toBe("http://127.0.0.1:3100");
    expect(resolvePdfOrigin({})).toBe("http://127.0.0.1:3000");
  });

  it("‏المسارُ النسبيّ يبقى داخل الأصل", () => {
    const env = { PDF_ORIGIN: "https://juhood-pro.vercel.app" };
    expect(pdfTargetUrl(env, "/reports/abc")).toBe("https://juhood-pro.vercel.app/reports/abc");
  });

  /*
   * ‏الحارسُ الحقيقيّ: مسارٌ مطلق يبتلع الأصل. `new URL("https://evil/x", origin)` تُعيد
   * `https://evil/x` ‏— فلو تسرّب مضيفٌ من مدخلٍ ما إلى بناء العنوان، لخرجت **كعكةُ جلسة
   * ‏الموظّف** إلى خادمٍ غريب. تُرفض.
   */
  it("‏هدفٌ يخرج عن الأصل يُرفض ولا يُنفَّذ", () => {
    const env = { PDF_ORIGIN: "https://juhood-pro.vercel.app" };
    expect(() => pdfTargetUrl(env, "https://evil.example/steal")).toThrow(/الموثوق/);
    expect(() => pdfTargetUrl(env, "//evil.example/steal")).toThrow(/الموثوق/);
  });

  /*
   * ‏وحارسٌ على المصدر: العيبُ الأصليّ كان `new URL(req.url).origin` — أي **ترويسة
   * `Host` ‏التي يرسلها الطالب**. مُنعت الصيغةُ نفسُها من العودة إلى مسار الطباعة.
   */
  it("‏مسارُ التصدير لا يشتقّ أصلًا من الطلب", () => {
    const src = readFileSync("src/app/(app)/reports/[id]/export/pdf/route.ts", "utf8");
    const code = src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
    expect(code.length).toBeGreaterThan(200);
    expect(code).not.toMatch(/new URL\(\s*req\.url\s*\)/);
    expect(code).toMatch(/pdfTargetUrl/);
  });
});
