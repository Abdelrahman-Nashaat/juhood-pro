import { describe, it, expect } from "vitest";
import { normalizeIp, resolveClientIp } from "./client-ip";

/**
 * ‏**الحدُّ الذي لا يعدّ شيئًا ليس حدًّا.**
 *
 * ‏دلوُ تحديد المعدّل كان `x-forwarded-for` كما وصل، بلا تطبيع. وأثرُ ذلك صامت: عنوانٌ
 * ‏سادسٌ يُكتب بصورٍ مختلفة (مختصرًا · بأصفارٍ بادئة · بمنفذ) يصير **دلوًا جديدًا في كلّ
 * ‏طلب** — فالسقفُ قائمٌ في الكود ولا يُبلَغ أبدًا. وهذا أسوأ من غياب السقف: يُظنّ موجودًا.
 */

const h = (m: Record<string, string>) => ({ get: (k: string) => m[k] ?? null });

describe("تطبيع العنوان", () => {
  it("‏الرابعُ يمرّ كما هو، ومنفذُه يُزال", () => {
    expect(normalizeIp("31.166.0.7")).toBe("31.166.0.7");
    expect(normalizeIp(" 31.166.0.7:51514 ")).toBe("31.166.0.7");
  });

  it("‏ما ليس عنوانًا لا يصير دلوًا", () => {
    expect(normalizeIp("999.1.1.1")).toBeNull();
    expect(normalizeIp("unknown")).toBeNull();
    expect(normalizeIp("")).toBeNull();
  });

  /*
   * ‏هذه هي الحالة التي تُفرِغ السقف: المشغّل يمنح المشترك `/64` كاملة، فلو عُدّ العنوان
   * ‏الكامل لَكان لكلّ طلبٍ دلوٌ خاصّ. الصورُ الثلاث أدناه **عنوانٌ واحد** ويجب أن تعطي
   * ‏دلوًا واحدًا.
   */
  it("‏السادسُ يُطوى إلى /64 — والصورُ المختلفة دلوٌ واحد", () => {
    const want = "2001:db8:ac10:fe01::/64";
    expect(normalizeIp("2001:db8:ac10:fe01:0:0:0:1")).toBe(want);
    expect(normalizeIp("2001:0db8:ac10:fe01::1")).toBe(want);
    expect(normalizeIp("[2001:db8:ac10:fe01::abcd]:443")).toBe(want);
    expect(normalizeIp("2001:db8:ac10:fe01:ffff:ffff:ffff:ffff")).toBe(want);
  });

  it("‏وعنوانان في /64 مختلفتين دلوان مختلفان", () => {
    expect(normalizeIp("2001:db8:ac10:fe01::1")).not.toBe(normalizeIp("2001:db8:ac10:fe02::1"));
  });

  it("‏سادسٌ مشوَّه يُرفض ولا يُخمَّن", () => {
    expect(normalizeIp("2001::db8::1")).toBeNull();
    expect(normalizeIp("2001:db8:ac10:fe01:0:0:0")).toBeNull();
    expect(normalizeIp("2001:zzzz::1")).toBeNull();
  });
});

describe("اختيار الرأس", () => {
  it("‏رأسُ المنصّة يُقدَّم على غيره", () => {
    const r = resolveClientIp(h({
      "x-vercel-forwarded-for": "31.166.0.7",
      "x-real-ip": "10.0.0.1",
      "x-forwarded-for": "1.2.3.4",
    }));
    expect(r).toEqual({ bucket: "31.166.0.7", source: "x-vercel-forwarded-for" });
  });

  it("‏وينزل إلى البدائل بالترتيب", () => {
    expect(resolveClientIp(h({ "x-real-ip": "10.0.0.1" })).source).toBe("x-real-ip");
    expect(resolveClientIp(h({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" })).bucket).toBe("1.2.3.4");
  });

  /*
   * ‏قيمةٌ افتراضية عند الغياب كانت ستجمع كلَّ من لا عنوان له في دلوٍ واحد **بلا أن
   * ‏يقول أحدٌ ذلك**. تُرجَع `null` صراحةً ويقرّر المستدعي.
   */
  it("‏لا عنوان ⇒ null صريحة لا نصٌّ افتراضيّ", () => {
    expect(resolveClientIp(h({})).bucket).toBeNull();
    expect(resolveClientIp(h({ "x-forwarded-for": "unknown, garbage" })).bucket).toBeNull();
  });

  it("‏رأسٌ فيه مدخلٌ تالفٌ ثمّ صحيح يأخذ الصحيح ولا يسقط", () => {
    expect(resolveClientIp(h({ "x-forwarded-for": "unknown, 31.166.0.7" })).bucket).toBe("31.166.0.7");
  });
});
