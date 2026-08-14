import { createHash, randomBytes } from "node:crypto";

/**
 * التجميع والخنق ورمز الحادثة. وحدة عادية بلا `server-only` عمدًا: هذا هو المنطق
 * المتفرّع في مسار الإبلاغ، وخطؤه لا يرمي — بل يُغرق الصندوق أو يخنق خطأً حقيقيًّا
 * فيختفي بصمت. ما لا يرمي عند الخطأ يجب أن يُختبر.
 */

/** رمز حادثة قصير يقرؤه إنسان ويكتبه في واتساب: بلا 0/O ولا 1/I. */
const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newErrorRef(): string {
  const bytes = randomBytes(8);
  let out = "";
  for (const b of bytes) out += REF_ALPHABET[b % REF_ALPHABET.length];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

/**
 * بصمة تجميع. تُطبَّع الأرقام والمعرّفات في الرسالة، وإلا صار كل حدوث مجموعةً مستقلّة
 * لأنّه يحمل معرّف صفّ مختلفًا — فتضيع الإجابة عن «هل هذا خطأ جديد أم القديم نفسه؟».
 */
export function fingerprintOf(event: string, message: string, route?: string | null): string {
  const normalized = message
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
    .replace(/\d+/g, "<n>")
    .slice(0, 200);
  return createHash("sha256").update(`${event}|${route ?? ""}|${normalized}`).digest("hex").slice(0, 16);
}

export type ErrorThrottle = {
  /** هل يُسمح بتخزين هذه الحادثة؟ سطر السجلّ يخرج دائمًا بصرف النظر عن الجواب. */
  allow: (fingerprint: string, now: number) => boolean;
};

export const THROTTLE_WINDOW_MS = 5 * 60_000;
export const MAX_PER_FINGERPRINT = 20;
export const MAX_PER_WINDOW = 200;

/**
 * خانق داخل العملية. عاصفة أخطاء (نشر سيّئ، تبعية ساقطة) يجب ألّا تتحوّل إلى آلاف
 * الإدراجات في الجدول نفسه الذي نقرؤه لفهم العاصفة.
 */
export function createErrorThrottle(): ErrorThrottle {
  const perFingerprint = new Map<string, { n: number; until: number }>();
  let globalWindow = { n: 0, until: 0 };

  return {
    allow(fingerprint: string, now: number): boolean {
      if (now > globalWindow.until) globalWindow = { n: 0, until: now + THROTTLE_WINDOW_MS };
      if (++globalWindow.n > MAX_PER_WINDOW) return false;

      const slot = perFingerprint.get(fingerprint);
      if (!slot || now > slot.until) {
        perFingerprint.set(fingerprint, { n: 1, until: now + THROTTLE_WINDOW_MS });
        // تنظيف كسول حتى لا تنمو الخريطة بلا حدّ في نسخة طويلة العمر.
        if (perFingerprint.size > 500) {
          for (const [k, v] of perFingerprint) if (now > v.until) perFingerprint.delete(k);
        }
        return true;
      }
      slot.n += 1;
      return slot.n <= MAX_PER_FINGERPRINT;
    },
  };
}
