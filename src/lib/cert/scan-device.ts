/**
 * ‏يلخّص `user_agent` المسجَّل مع كل عملية مسح إلى وصفٍ خشنٍ يفهمه موظّف المختبر.
 *
 * ‏**لماذا خشن بقصد:** الغرض أن يعرف المختبر «فُتحت من جوال أندرويد عبر واتساب»، لا أن
 * ‏يُبصم الجهاز. فلا نستخرج نسخةً ولا طرازًا، ولا نخزّن ولا نعرض عنوان IP — وهو العمود
 * ‏الوحيد الذي يحوّل شاشة تدقيقٍ إلى مسألة بيانات شخصية بلا فائدة تشغيلية تقابلها.
 *
 * ‏و`user_agent` نصٌّ يرسله الزائر، أي **مدخل غير موثوق**: لا يُعرَض خامًا أبدًا، بل
 * ‏تُطابَق منه رموزٌ معروفة وتُعاد ثوابتُنا نحن. فلا يُحقن نصٌّ في الصفحة عبر ترويسة.
 *
 * ‏وحين لا يُعرف شيء تُعاد `null` ولا يُخمَّن — حقلٌ ناقص يُحذف ولا يُملأ بقيمة افتراضية.
 */

export type ScanDevice = {
  /** ‏نظام التشغيل الخشن (iPhone · Android · Windows …) أو `null` إن لم يُعرف. */
  os: string | null;
  /** ‏المتصفّح أو التطبيق الذي فُتح منه (واتساب · Chrome …) أو `null`. */
  app: string | null;
  /** ‏سطرٌ جاهز للعرض؛ «غير معروف» حين لا يُعرف أيٌّ منهما. */
  label: string;
};

/** ‏الترتيب مقصود: المتصفّحات المدمَجة تحمل رموز Chrome/Safari داخلها، فتُطابَق أوّلًا. */
const APPS: [RegExp, string][] = [
  [/WhatsApp/i, "واتساب"],
  [/Instagram/i, "إنستغرام"],
  [/\b(FBAV|FBAN|FB_IAB)\b/i, "فيسبوك"],
  [/\bTelegram/i, "تيليجرام"],
  [/\bEdg[eA]?\//i, "Edge"],
  [/SamsungBrowser/i, "Samsung Internet"],
  [/\bOPR\/|\bOpera/i, "Opera"],
  [/\bFirefox\/|\bFxiOS\//i, "Firefox"],
  [/\bCriOS\/|\bChrome\//i, "Chrome"],
  [/\bSafari\//i, "Safari"],
];

const SYSTEMS: [RegExp, string][] = [
  [/iPhone/i, "iPhone"],
  [/iPad/i, "iPad"],
  [/Android/i, "Android"],
  [/Windows NT/i, "Windows"],
  [/Mac OS X|Macintosh/i, "Mac"],
  [/CrOS/i, "ChromeOS"],
  [/Linux/i, "Linux"],
];

function first(pairs: [RegExp, string][], ua: string): string | null {
  for (const [re, name] of pairs) if (re.test(ua)) return name;
  return null;
}

export function scanDevice(ua: string | null | undefined): ScanDevice {
  const s = (ua ?? "").trim();
  if (!s) return { os: null, app: null, label: "غير معروف" };
  const os = first(SYSTEMS, s);
  const app = first(APPS, s);
  const label = [os, app].filter(Boolean).join(" · ");
  return { os, app, label: label || "غير معروف" };
}

/** `true` ‏للأجهزة المحمولة — وهي الغالبة في مسح رمزٍ مطبوع، فتُعرَض بأيقونة مختلفة. */
export function isHandheld(os: string | null): boolean {
  return os === "iPhone" || os === "iPad" || os === "Android";
}
