import "server-only";
import QRCode from "qrcode";
import { toBuffer as bwipToBuffer } from "bwip-js/node";
import { SITE_URL, verifyUrl, printedVerifyUrl, sampleScanUrl, scanUrl, verifyHomeLabel } from "./site-url";

/**
 * QR / barcode image generation (server-only).
 *
 * The *host* these encode is resolved and documented in `./site-url`, which stays free
 * of `server-only` so the permanent, un-readable-back-out-of-a-PNG URL can be unit
 * tested. Re-exported here so existing `@/lib/cert/qr` imports keep working.
 */
export { SITE_URL, verifyUrl, printedVerifyUrl, sampleScanUrl, scanUrl, verifyHomeLabel };

const BRAND_NAVY = "#01122C";

/**
 * PNG data URL of a QR encoding the public verify URL (navy on white, brand-styled).
 *
 * ‏يأخذ `certificates.verify_token` — **لا** رقم الشهادة. الرقم المتسلسل يفتح الحمولة
 * ‏المختصرة وحدها، فيصير الـQR بابًا يردّ القارئ إلى الـQR نفسه. انظر `printedVerifyUrl`.
 *
 * `certQrPayload` ‏تُعيد **الرابط والصورة معًا من نداءٍ واحد**. والسبب أن الوثيقة لم
 * ‏تعد تطبع الرابط نصًّا (أربعون خانةً سداسية لا يقرؤها إنسان)، فبقي سؤال «ماذا يشفّر
 * ‏هذا المربّع؟» بلا جواب يمكن لفحصٍ أن يقرأه. فلمّا صارت الوثيقة تُصرّح به في
 * `data-verify-url`، ‏كان لا بدّ أن يكون **نفس السلسلة** لا سلسلةً مشتقّةً بموازاته —
 * ‏وإلّا انحرف التصريح عن الصورة بلا أن يكسر شيء.
 */
export async function certQrPayload(verifyToken: string, size = 240): Promise<{ url: string; qr: string }> {
  const url = printedVerifyUrl(verifyToken);
  return {
    url,
    qr: await QRCode.toDataURL(url, {
      width: size,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: BRAND_NAVY, light: "#FFFFFF" },
    }),
  };
}

export async function qrDataUrl(verifyToken: string, size = 240): Promise<string> {
  return (await certQrPayload(verifyToken, size)).qr;
}

/**
 * PNG data URL of a QR for an arbitrary absolute URL.
 *
 * `errorCorrectionLevel: "Q"` (25% recoverable) rather than the certificate's "M" (15%):
 * a sample label rides a dusty bag around a site and gets scanned through a smudge or a
 * torn corner, while a certificate is scanned off clean office paper.
 */
export async function urlQrDataUrl(url: string, size = 240): Promise<string> {
  return QRCode.toDataURL(url, {
    width: size,
    margin: 1,
    errorCorrectionLevel: "Q",
    color: { dark: BRAND_NAVY, light: "#FFFFFF" },
  });
}

/** PNG data URL of a Code-128 barcode of the certificate number (for legacy scanners). */
export async function barcodeDataUrl(text: string): Promise<string> {
  const png = await bwipToBuffer({
    bcid: "code128",
    text,
    scale: 3,
    height: 12,
    includetext: true,
    textxalign: "center",
    textsize: 9,
    paddingwidth: 4,
    paddingheight: 2,
  });
  return `data:image/png;base64,${png.toString("base64")}`;
}

/**
 * Code-128 sized for a label rather than a document: shorter bars, no padding, no
 * built-in text (the label prints the code itself, larger and in a readable face), so
 * the strip under the code does not steal room from the QR.
 */
export async function labelBarcodeDataUrl(text: string): Promise<string> {
  const png = await bwipToBuffer({
    bcid: "code128",
    text,
    scale: 2,
    height: 7,
    includetext: false,
    paddingwidth: 0,
    paddingheight: 0,
  });
  return `data:image/png;base64,${png.toString("base64")}`;
}

export type VerifyHostHealth = {
  url: string;
  /** true only when the configured host answered as *this* application. */
  ok: boolean;
  reason: string;
};

let cached: { at: number; value: VerifyHostHealth } | null = null;
const TTL_MS = 5 * 60_000;

/**
 * Proves — rather than assumes — that the host we print serves this app.
 *
 * It asks the configured host for `/api/health`, which is public precisely so an outside
 * monitor can reach it, and requires the `status: "ok"` shape only this app returns. A
 * marketing site answers 404 there; a parked domain answers an HTML page; a typo answers
 * nothing.
 *
 * This is the check whose absence let `jpro.sa` ship for months. Nothing in the build,
 * the types, or a unit test can know where a domain points — only asking it can. Cheap
 * enough to render inside a page (5-minute cache, 4-second cap) and it resolves to
 * `ok: false` instead of throwing, because a warning that crashes the page it warns on
 * is worse than no warning at all.
 */
export async function verifyHostHealth(): Promise<VerifyHostHealth> {
  const now = Date.now();
  if (cached && now - cached.at < TTL_MS) return cached.value;

  let value: VerifyHostHealth;
  try {
    const res = await fetch(`${SITE_URL}/api/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      value = { url: SITE_URL, ok: false, reason: `النطاق ردّ بالحالة ${res.status} — لا يخدم هذا النظام.` };
    } else {
      const body: unknown = await res.json().catch(() => null);
      const healthy =
        typeof body === "object" && body !== null && (body as { status?: unknown }).status === "ok";
      value = healthy
        ? { url: SITE_URL, ok: true, reason: "النطاق يفتح هذا النظام." }
        : { url: SITE_URL, ok: false, reason: "النطاق ردّ بمحتوًى ليس لهذا النظام." };
    }
  } catch {
    value = { url: SITE_URL, ok: false, reason: "تعذّر الوصول إلى النطاق." };
  }

  cached = { at: now, value };
  return value;
}
