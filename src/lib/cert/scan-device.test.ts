import { describe, it, expect } from "vitest";
import { scanDevice, isHandheld } from "./scan-device";

/**
 * ‏الفخّان اللذان تُبنى عليهما هذه الاختبارات — وكلاهما يُنتج تصنيفًا **واثقًا وخاطئًا**
 * ‏لا خطأً ظاهرًا، وهو أسوأ اتجاهي الخطأ في شاشة يُقرأ منها «من فتح الشهادة»:
 *
 * ‏١. متصفّح iPhone يعلن `Mac OS X` داخل سلسلته، فمطابقةُ Mac قبل iPhone تحوّل كل مسحٍ
 *    ‏من جوال آيفون — وهو الأغلب في مسح رمزٍ مطبوع — إلى «حاسب Mac».
 * ‏٢. المتصفّحات المدمَجة (واتساب، فيسبوك) تحمل رمز `Chrome` أو `Safari` كاملًا، فمطابقةُ
 *    ‏Chrome أوّلًا تُخفي المعلومة الوحيدة ذات القيمة التجارية هنا: أن الوثيقة تُتداول
 *    ‏عبر واتساب.
 */
describe("scanDevice", () => {
  it("‏آيفون سفاري: لا يُقرأ Mac رغم أن السلسلة تحوي Mac OS X", () => {
    const d = scanDevice(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    );
    expect(d.os).toBe("iPhone");
    expect(d.app).toBe("Safari");
    expect(isHandheld(d.os)).toBe(true);
  });

  it("‏واتساب على أندرويد: يُنسب لواتساب لا لكروم، ولأندرويد لا للينكس", () => {
    const d = scanDevice(
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 WhatsApp/2.24.1.75 A",
    );
    expect(d.os).toBe("Android");
    expect(d.app).toBe("واتساب");
    expect(d.label).toBe("Android · واتساب");
  });

  it("‏Edge على ويندوز: لا يُقرأ Chrome رغم وجود رمزه", () => {
    const d = scanDevice(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
    );
    expect(d).toMatchObject({ os: "Windows", app: "Edge" });
    expect(isHandheld(d.os)).toBe(false);
  });

  it("‏كروم على أندرويد", () => {
    const d = scanDevice(
      "Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36",
    );
    expect(d).toMatchObject({ os: "Android", app: "Chrome" });
  });

  it("‏الفراغ والغياب: «غير معروف» ولا تخمين", () => {
    for (const ua of [null, undefined, "", "   "]) {
      expect(scanDevice(ua)).toEqual({ os: null, app: null, label: "غير معروف" });
    }
  });

  it("‏سلسلة لا تُعرف: تبقى الحقول فارغة ولا تُملأ بقيمة افتراضية", () => {
    const d = scanDevice("curl/8.4.0");
    expect(d.os).toBeNull();
    expect(d.app).toBeNull();
    expect(d.label).toBe("غير معروف");
  });

  it("‏نصّ الترويسة لا يُعاد خامًا أبدًا — المُعاد ثوابتُنا وحدها", () => {
    const d = scanDevice('Mozilla/5.0 (Windows NT 10.0) <img src=x onerror=alert(1)> Chrome/120');
    expect(d.label).toBe("Windows · Chrome");
    expect(JSON.stringify(d)).not.toContain("onerror");
  });
});
