import { describe, it, expect } from "vitest";
import { resolveSiteUrl, FALLBACK_SITE_URL, verifyUrl, printedVerifyUrl, sampleScanUrl, SITE_URL, verifyHomeLabel } from "./site-url";

/**
 * Regression suite for a defect that shipped silently and stayed shipped.
 *
 * The host was hard-defaulted to `https://jpro.sa`, the company's WordPress marketing
 * site. Verified against the live domain on 2026-08-14:
 *   GET https://jpro.sa/verify/JPR-CERT-2026-00001 → 404 «الصفحة غير موجودة»
 * so every certificate QR issued before that date scanned to a dead page. Nothing
 * failed. Nothing warned. The build was green the whole time — because a URL baked into
 * a PNG is invisible to every other kind of test we run.
 *
 * These assertions are that missing alarm.
 */
describe("site-url — the host that gets printed on paper", () => {
  it("يفضّل النطاق الصريح متى ضُبط", () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://app.jpro.sa" }).url).toBe("https://app.jpro.sa");
  });

  it("يحذف الشرطة الأخيرة حتى لا يصير الرابط //verify", () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://app.jpro.sa///" }).url).toBe("https://app.jpro.sa");
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "juhood-pro.vercel.app/" }).url).toBe(
      "https://juhood-pro.vercel.app",
    );
  });

  it("يتجاهل المتغيّر الفارغ أو المسافات ولا يتّخذها نطاقًا", () => {
    // ‏"" و" " كلاهما falsy-بعد-trim: لولا الـtrim لأنتج SITE_URL = "" وصار كل رابط نسبيًّا
    // فيبدو سليمًا في المتصفّح ويستحيل مسحه من ورقة.
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "   " }).url).toBe(FALLBACK_SITE_URL);
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "" }).url).toBe(FALLBACK_SITE_URL);
  });

  it("يستعمل نطاق الإنتاج الذي تحقنه Vercel حين لا يوجد صريح — ويضيف https", () => {
    // Vercel تُعطي المضيف بلا مخطَّط. بدون البادئة يصير الرابط نسبيًّا داخل QR = رابط ميّت.
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "juhood-pro.vercel.app" }).url).toBe(
      "https://juhood-pro.vercel.app",
    );
    // ولا يُضاعف المخطَّط إن جاء موجودًا.
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "https://juhood-pro.vercel.app" }).url).toBe(
      "https://juhood-pro.vercel.app",
    );
  });

  it("يسقط إلى مضيف يخدم النظام فعلًا لا إلى الموقع التسويقي", () => {
    expect(resolveSiteUrl({}).url).toBe(FALLBACK_SITE_URL);
    // العيب نفسه، مثبَّتًا: أي سقوط إلى jpro.sa يعني ٤٠٤ على ووردبريس.
    expect(FALLBACK_SITE_URL).not.toMatch(/^https:\/\/(www\.)?jpro\.sa\/?$/);
  });

  it("النطاق المُهيَّأ في هذه البيئة مطلق وبـhttps — لا مضيف نسبيّ في ورقة مطبوعة", () => {
    expect(SITE_URL).toMatch(/^https:\/\/[^/]+$/);
  });

  /*
   * ‏المصدر يُعلَن ولا يُخمَّن. اليوم `VERCEL_PROJECT_PRODUCTION_URL` والقيمة الاحتياطية
   * متساويتان نصًّا، فلا شيء في هذه البيئة يستطيع التمييز بينهما — وهذا بالضبط سبب وجود
   * الحقل: بطاقة الإعدادات ستقول أيّهما حسم النطاق يوم يُسنَد نطاق مخصّص، بدل أن نفترض.
   */
  it("يُعلن أيّ مصدر حسم النطاق", () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://app.jpro.sa" }).source).toBe("explicit");
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" }).source).toBe("vercel");
    expect(resolveSiteUrl({}).source).toBe("fallback");
    // الصريح يغلب حتى مع وجود نطاق Vercel.
    expect(
      resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://a.tld", VERCEL_PROJECT_PRODUCTION_URL: "b.vercel.app" }),
    ).toEqual({ url: "https://a.tld", source: "explicit" });
  });

  it("رابط التحقّق ورابط مسح العيّنة يُبنيان على المضيف نفسه ويُرمِّزان الكود", () => {
    expect(verifyUrl("JPR-CERT-2026-00011")).toBe(`${SITE_URL}/verify/JPR-CERT-2026-00011`);
    expect(sampleScanUrl("JPR-S-2026-00003")).toBe(`${SITE_URL}/s/JPR-S-2026-00003`);
    // كود فيه مسافة أو شرطة مائلة يجب ألّا يكسر المسار — الترميز يمنع ذلك.
    expect(sampleScanUrl("A B/C")).toBe(`${SITE_URL}/s/A%20B%2FC`);
  });
});

/*
 * ‏عيبٌ ثانٍ من العائلة نفسها، شُحن صامتًا أيضًا: صفحة الشهادة كانت تُشفّر الرمز المبهم
 * ‏في الـQR بينما **كل** وثيقة يُصدرها المختبر — كشف الاختبار المطبوع، وصفحة التقرير،
 * ‏وتصديرا DOCX وHTML — تُشفّر الرقم المتسلسل. والرقم يفتح الحمولة المختصرة التي تقول
 * ‏للقارئ «امسح رمز QR المطبوع على الشهادة» — وهو ما فعله للتوّ. حلقةٌ مغلقة على العميل،
 * ‏وسطحُ تعدادٍ في آنٍ واحد. ولا شيء يفشل: كلاهما نصٌّ صالح داخل صورة PNG.
 */
describe("printedVerifyUrl — ما يُطبع على وثيقةٍ تخرج للعميل", () => {
  // ٤٠ خانة سداسية عشرية — شكل `verify_token`. مبنية بالتكرار لا عشوائيةً: ماسحُ الأسرار
  // يقيس العشوائية، فرمزٌ وهميّ عشوائيّ الشكل يُوقِف البوّابة على لا شيء — وبوّابة حمراء دائمًا تُهمَل.
  const TOKEN = "abcdef0123".repeat(4);

  it("يقبل الرمز المبهم ويبني عليه رابط التحقّق", () => {
    expect(printedVerifyUrl(TOKEN)).toBe(`${SITE_URL}/verify/${TOKEN}`);
  });

  it("يرفض الرقم المتسلسل — لا يتحوّل بصمتٍ إلى رابطٍ يردّ الحمولة المختصرة", () => {
    expect(() => printedVerifyUrl("JPR-CERT-2026-00012")).toThrow(/verify_token/);
    expect(() => printedVerifyUrl("jpr-cert-2026-00012")).toThrow(); // الحرف الصغير لا يتسلّل
    expect(() => printedVerifyUrl("JPR-S-2026-00015")).toThrow();    // ولا مرجع العيّنة
  });

  it("ويرفض الفارغ والقصير — «رمزٌ» من ١٢ خانة ليس مبهمًا", () => {
    expect(() => printedVerifyUrl("")).toThrow();
    expect(() => printedVerifyUrl("   ")).toThrow();
    expect(() => printedVerifyUrl("abc123")).toThrow();
  });

  it("‏و`verifyUrl` تبقى مزدوجة الغرض عمدًا: صفحة التحقّق نفسها تقبل الرقم", () => {
    expect(verifyUrl("JPR-CERT-2026-00012")).toBe(`${SITE_URL}/verify/JPR-CERT-2026-00012`);
  });
});

describe("verifyHomeLabel", () => {
  it("‏يُسقط البروتوكول ويبقى قصيرًا كفايةً ليُكتب بيد", () => {
    const label = verifyHomeLabel();
    expect(label).not.toMatch(/^https?:/i);
    expect(label.endsWith("/verify")).toBe(true);
    // ‏سطرٌ يُطبع على ورقة رسمية: طوله محكوم، وأربعون خانةً سداسية عشرية هي ما استُبدل به.
    expect(label.length).toBeLessThan(48);
  });

  it("‏لا يحمل رمزًا مبهمًا — النطاق وحده، والرمز يبقى داخل الـQR", () => {
    expect(verifyHomeLabel()).not.toMatch(/[0-9a-f]{24,}/i);
  });
});
