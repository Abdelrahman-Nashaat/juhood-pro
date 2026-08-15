import { describe, it, expect } from "vitest";
import { safeNextPath } from "./next-path";

/**
 * `next` takes a value straight out of a URL an outsider can compose and hands it to a
 * redirect. Everything below is a real bypass shape, not a hypothetical — the backslash
 * and control-character cases in particular pass a naive `startsWith("/")` check and
 * still leave the origin once a browser normalises them.
 */
describe("safeNextPath — البوّابة بين رابط الوارد وإعادة التوجيه", () => {
  it("يمرّر المسارات الداخلية كما هي، بمعاملاتها", () => {
    expect(safeNextPath("/samples/9490b4aa")).toBe("/samples/9490b4aa");
    expect(safeNextPath("/samples?q=JPR-S-2026-00003")).toBe("/samples?q=JPR-S-2026-00003");
    expect(safeNextPath("/tests/abc#results")).toBe("/tests/abc#results");
  });

  it("يرفض أي رابط مطلق — هذا هو أصل الثغرة", () => {
    expect(safeNextPath("https://evil.tld")).toBeNull();
    expect(safeNextPath("http://evil.tld/x")).toBeNull();
    expect(safeNextPath("javascript:alert(1)")).toBeNull();
    expect(safeNextPath("data:text/html,x")).toBeNull();
  });

  it("يرفض المسار عديم المخطَّط //host — يقرؤه المتصفّح مضيفًا آخر لا مسارًا", () => {
    expect(safeNextPath("//evil.tld")).toBeNull();
    expect(safeNextPath("///evil.tld")).toBeNull();
  });

  it("يرفض الشرطة العكسية — كروم وسفاري يحوّلانها إلى / بعد الفحص", () => {
    // ‏«‎/\evil.tld» يجتاز أي فحص يكتفي بـstartsWith("/") ثم يصل مضيفًا خارجيًّا.
    expect(safeNextPath("/\\evil.tld")).toBeNull();
    expect(safeNextPath("/\\/evil.tld")).toBeNull();
    expect(safeNextPath("/samples\\..\\x")).toBeNull();
  });

  it("يرفض محارف التحكّم — تُحذف داخل الرابط فيصير مسارًا لم يُفحَص قط", () => {
    expect(safeNextPath("/\t/evil.tld")).toBeNull();
    expect(safeNextPath("/\n/evil.tld")).toBeNull();
    expect(safeNextPath("/\r\n/evil.tld")).toBeNull();
    expect(safeNextPath("/x\u0000y")).toBeNull();
  });

  it("يرفض حلقات الدخول والمسارات التي لا وجهة فيها", () => {
    expect(safeNextPath("/login")).toBeNull();
    expect(safeNextPath("/login?next=/login")).toBeNull();
    expect(safeNextPath("/preview?k=x")).toBeNull();
    expect(safeNextPath("/auth/callback")).toBeNull();
    // ‏لكن مسارًا يبدأ بالحروف نفسها دون أن يكون منها ليس حلقة.
    expect(safeNextPath("/loginless")).toBe("/loginless");
  });

  /**
   * انحدار مُقاس على الإنتاج لا افتراض: كتابة اسم الموقع المجرّد تُنتج `/login?next=%2F`،
   * فتُعيد نقرةُ الدخول السريع التوجيهَ إلى `/` — وهي صفحة كلّ جسدها `redirect("/dashboard")`.
   * إعادةُ توجيهٍ إلى إعادة توجيه من داخل إجراء خادم يردّها موجّه العميل خطأً ظاهرًا للمستخدم
   * («An unexpected response was received from the server.» — سجلّ الأخطاء 26NP-FHFN).
   * الجذر ليس وجهة: إسقاطه هنا يُعيد الهبوط المقصود إلى /start.
   */
  it("يرفض الجذر — ليس وجهةً بل جسر إعادة توجيه", () => {
    expect(safeNextPath("/")).toBeNull();
    expect(safeNextPath("/?x=1")).toBeNull();
    expect(safeNextPath("/#top")).toBeNull();
    // ‏ولا يجرف معه ما يبدأ بشرطة مائلة ثم شيء.
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
  });

  it("يتعامل مع الفارغ والمعدوم بلا استثناء", () => {
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath(undefined)).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath("   ")).toBeNull();
    expect(safeNextPath("samples")).toBeNull();
  });
});
