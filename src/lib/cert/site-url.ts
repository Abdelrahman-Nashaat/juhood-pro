/**
 * The host printed on paper — resolved once, testable in isolation.
 *
 * Kept free of the `server-only` import (mirrors the `zatca/crypto` split) for one
 * reason: **a URL inside a printed QR cannot be read back out of the PNG**, so the only
 * place its correctness is checkable at all is a unit test on these pure functions. An
 * end-to-end test that the barcode image renders proves the image renders; it says
 * nothing about where the ink points.
 *
 * ⚠️ **Server-side only, despite the missing `server-only` guard.** `VERCEL_PROJECT_
 * PRODUCTION_URL` is not a `NEXT_PUBLIC_*` variable, so inside a client bundle it is
 * `undefined` and `SITE_URL` silently collapses to `FALLBACK_SITE_URL`. Today the two
 * agree, so a client import would look fine — and would start printing a different host
 * than the server the day a custom domain is assigned. That is precisely the
 * silent-wrong-host failure this file exists to prevent. Every importer was server-side
 * as of 2026-08-14; keep it that way.
 *
 * ⚠️ Why this file exists at all. The host used to be hard-defaulted to
 * `https://jpro.sa`, which is the company's WordPress marketing site — not this system.
 * Verified 2026-08-14: `GET https://jpro.sa/verify/JPR-CERT-2026-00001` → **404
 * «الصفحة غير موجودة»**. Every certificate issued until then carried a QR that scanned
 * to a dead page, i.e. the one feature whose whole job is proving a document is real.
 */

export type SiteUrlEnv = {
  NEXT_PUBLIC_SITE_URL?: string;
  VERCEL_PROJECT_PRODUCTION_URL?: string;
};

/** أيّ مصدر حسم النطاق فعلًا. يُعرَض في الإعدادات لأن «لماذا هذا النطاق؟» سؤال تشغيليّ. */
export type SiteUrlSource = "explicit" | "vercel" | "fallback";

export type ResolvedSiteUrl = { url: string; source: SiteUrlSource };

/** Last resort for local runs: the host that actually serves this app today. */
/**
 * ⛔ **رابطٌ دائم — لا يُحذف ولا يُبدَّل، وأمرُ المالك عليه صريح (2026-09-05).**
 *
 * ‏هذا المضيفُ **مطبوعٌ على ورقٍ في أيدي عملاء**: كلُّ رمز QR على كلّ شهادةٍ وملصقٍ صدر
 * ‏حتى اليوم يشفّر `https://juhood-pro.vercel.app/verify/<token>`. والورقُ لا يُحدَّث.
 *
 * ‏فتغييرُ هذه القيمة — أو نقلُ المشروع إلى نطاقٍ آخر وترك هذا يموت — **يُبطل كلَّ شهادةٍ
 * ‏مطبوعة**: يمسح العميلُ الرمزَ فلا يجد شيئًا، وقراءةُ ذلك «شهادةٌ مزوَّرة» لا «رابطٌ
 * ‏تغيّر». وهو أسوأُ اتّجاهات الخطأ في هذا المنتج كلِّه.
 *
 * ‏ولا شراءَ نطاقٍ ولا ربطَه إلّا **بإذن م. حمزة** (ولا يوجد `jpro.sa` لهذا التطبيق —
 * ‏هو موقعُ الشركة على ووردبريس). ومتى أُذن بنطاقٍ جديد فشرطُه: **يبقى هذا الرابط عاملًا**
 * ‏(تحويلٌ دائم إلى الجديد)، ولا يُلمس الرمزُ المطبوع قديمًا.
 */
export const FALLBACK_SITE_URL = "https://juhood-pro.vercel.app";

/**
 * Resolution order, most-explicit first:
 *
 * 1. `NEXT_PUBLIC_SITE_URL` — the knob to turn the day a permanent domain (say
 *    `app.jpro.sa`) is pointed at this deployment. Explicit beats inferred, but note it
 *    is also the setting that shipped the dead host: an override is only as good as the
 *    value in it, which is why `verifyHostHealth()` re-proves it at runtime.
 * 2. `VERCEL_PROJECT_PRODUCTION_URL` — Vercel injects the project's *production* host
 *    into every environment, previews included. That is the desired behaviour here: a
 *    stamp printed from a preview deployment must still point at production, never at
 *    the preview URL that dies with the branch.
 *
 *    **Verified on production 2026-08-14:** the settings card reports `source: "vercel"`,
 *    so this variable is populated at runtime and is what actually resolves the host —
 *    not the fallback happening to be the same string. Vercel documents it as the
 *    project's production domain (the one chosen in domain settings when several are
 *    assigned), so it should follow a custom domain once one is added; that part is the
 *    documented contract and has not been observed here, because no custom domain exists
 *    yet. The card will say so either way, which is the point of reporting `source`.
 * 3. `FALLBACK_SITE_URL`.
 */
export function resolveSiteUrl(env: SiteUrlEnv): ResolvedSiteUrl {
  const explicit = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return { url: stripTrailingSlashes(explicit), source: "explicit" };

  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  // Vercel supplies a bare host with no scheme.
  if (vercel) {
    return {
      url: `https://${stripTrailingSlashes(vercel.replace(/^https?:\/\//, ""))}`,
      source: "vercel",
    };
  }

  return { url: FALLBACK_SITE_URL, source: "fallback" };
}

function stripTrailingSlashes(s: string): string {
  return s.replace(/\/+$/, "");
}

/*
 * Read as static literals so Next can substitute them at build time — `env.X` off a
 * passed-in object would defeat that.
 */
const RESOLVED = resolveSiteUrl({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
});

export const SITE_URL = RESOLVED.url;
export const SITE_URL_SOURCE: SiteUrlSource = RESOLVED.source;

export const SITE_URL_SOURCE_AR: Record<SiteUrlSource, string> = {
  explicit: "مضبوط يدويًّا في متغيّر NEXT_PUBLIC_SITE_URL",
  vercel: "نطاق الإنتاج الذي تحقنه Vercel — يتبع أي نطاق مخصّص تُسنده",
  fallback: "القيمة الاحتياطية المكتوبة في الشيفرة — لا متغيّر بيئة مضبوط",
};

/** Public verification URL for a certificate code (cert number or token). */
export function verifyUrl(code: string): string {
  return `${SITE_URL}/verify/${encodeURIComponent(code)}`;
}

/** ‏شكل الرقم المتسلسل المطبوع على الوثيقة — قابل للتخمين بحكم تسلسله. */
const GUESSABLE_CODE = /^JPR-(?:CERT|RPT|S)-/i;
/** `verify_token` = ٤٠ خانة سداسية عشرية. أي أقصر من ذلك ليس رمزًا مبهمًا. */
const MIN_TOKEN_LEN = 24;

/**
 * ‏الرابط الذي **يُطبع على وثيقة تخرج للعميل** — ولا يقبل إلا الرمز المبهم.
 *
 * ‏`verify_certificate` تُجيب بحمولتين: الرمز المبهم يفتح السجلّ كاملًا، أمّا الرقم
 * ‏المتسلسل (أو مرجع العيّنة) فيردّ **الحمولة المختصرة** — «الرقم صحيح وهذه حالة اعتماده»
 * ‏مع سطرٍ يطلب من القارئ أن يمسح رمز QR المطبوع على الوثيقة. فإذا كان الـQR نفسه يحمل
 * ‏الرقم المتسلسل، انغلقت الحلقة على العميل: يمسح فيُطلب منه أن يمسح.
 *
 * ‏وهذا ما كان يحدث فعلًا: صفحة الشهادة وحدها كانت تستعمل الرمز المبهم، بينما **كل**
 * ‏وثيقة يُصدرها المختبر — كشف الاختبار المطبوع، وصفحة التقرير، وتصديرا DOCX وHTML —
 * ‏كانت تشفّر الرقم المتسلسل. راجعتُ الموضع الصحيح وحده فبدا الأمر مغطّى.
 *
 * ‏ويرمي عند تمرير رقمٍ متسلسل بدل الرمز: لا صمت هنا. البديل الصامت هو بالضبط ما شحن
 * ‏شهورًا، وموضع الاستدعاء الوحيد لهذه الدالة هو وثيقةٌ تُطبع مرّة وتُسلَّم.
 */
export function printedVerifyUrl(token: string): string {
  const value = (token ?? "").trim();
  if (!value || GUESSABLE_CODE.test(value) || value.length < MIN_TOKEN_LEN) {
    throw new Error(
      "printedVerifyUrl: expected certificates.verify_token (opaque), received a guessable code — a printed QR must not encode the sequential number",
    );
  }
  return verifyUrl(value);
}

/**
 * Scan URL printed on a sample label. Deliberately short — it is encoded into a QR the
 * size of a fingernail on a 63×38mm sticker, and every character costs modules.
 *
 * Unlike `/verify`, this lands on an **authenticated** route. Sample codes come out of
 * `gen_serial_year('JPR-S', …)` and are therefore sequential, so a public sample
 * endpoint would be the same enumeration hole as the certificate numbers — walk
 * `JPR-S-2026-00001..N` and harvest client names, sites and depths. The login redirect
 * carries the scanned destination through instead.
 */
export function sampleScanUrl(code: string): string {
  return scanUrl(code);
}

/**
 * ‏رابط المسح الداخليّ لأي رقمٍ تسلسليّ يُصدره النظام — طلبٌ أو عيّنة أو تقرير أو مشروع.
 *
 * ‏نفس المسار `/s/` الذي كانت تستعمله ملصقات العيّنات وحدها، لأن المسار صار يقرأ البادئة
 * ‏ويوجّه بنفسه (`classifyScanCode`). وإبقاؤه بالحرف مقصود: ملصقات مطبوعة سلفًا في
 * ‏المختبر تحمل `/s/JPR-S-…`، وتغييرُ المسار كان سيقتلها — والورق المطبوع لا يُحدَّث.
 *
 * ‏و`sampleScanUrl` تبقى اسمًا مرادفًا لمواضع الاستدعاء القائمة.
 */
export function scanUrl(code: string): string {
  return `${SITE_URL}/s/${encodeURIComponent(code)}`;
}

/**
 * ‏النطاق كما **يُطبع نصًّا** للقارئ الذي لا يستطيع المسح — بلا بروتوكول وبلا رمز.
 *
 * ‏كانت الوثائق تطبع `printedVerifyUrl(token)` كاملًا: أربعون خانةً سداسية عشرية في سطر
 * ‏`font-mono` أسفل ورقةٍ رسمية. لا أحد يكتبها بيده، وهي تزاحم سطر الترويسة على عرضٍ
 * ‏مقيس. والرمز المبهم مكانه داخل الـQR — هناك يُقرأ بالكاميرا لا بالعين.
 *
 * ‏والمكتوب يدويًّا هو **رقم الشهادة** المطبوع بجوار الرمز، ويردّ الحمولة المختصرة:
 * ‏«الرقم صحيح وهذه حالة اعتماده» — وهو الجواب الصحيح لمن وصله رقمٌ في جدول، والحدّ
 * ‏الذي لا يُتجاوز عمدًا حمايةً من حصاد بيانات العملاء بتجريب أرقام متتابعة.
 */
export function verifyHomeLabel(): string {
  return `${SITE_URL.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}/verify`;
}
