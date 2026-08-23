/**
 * ‏ملفّ رمز الاعتماد — شرطُ قبوله، نقيًّا وقابلًا للاختبار.
 *
 * ‏مستقلٌّ عن `actions/accreditation.ts` لأن ملفّات `"use server"` لا تُصدِّر إلا دوالَّ
 * ‏غير متزامنة؛ وهو أيضًا الموضع الصحيح: نفس نمط `stampUploadError` في `stamp.ts`،
 * ‏فيُختبر الشرطُ نفسه لا نسخةٌ منه.
 */

/** ‏نفس حدّ الختم والشعار: الصورة تُضمَّن data URI في كل صفحة تُطبع. */
export const SYMBOL_MAX_BYTES = 300 * 1024;
export const SYMBOL_MIME = ["image/png", "image/webp", "image/jpeg"] as const;

/**
 * ⚠️ ‏قاعدةٌ لا يفرضها كود: `GAC TN 6.0 §4.2` يوجب أن يكون المرفوع هو **الملفّ الذي
 * ‏زوّدت به الجهة نفسها**. ولا يستطيع النظام تمييز رمزٍ أصليّ من رسمٍ مطابق له، فالنصّ
 * ‏في الواجهة يقولها صراحةً لمن يرفع — وهو أقصى ما يملكه الكود في هذا الموضع.
 */
export function symbolUploadError(file: { type: string; size: number } | null): string | null {
  if (!file || file.size === 0) return "اختر ملفّ رمز الاعتماد كما أرسلته الجهة.";
  if (!(SYMBOL_MIME as readonly string[]).includes(file.type)) {
    return "صيغة الرمز PNG أو WebP أو JPG فقط — ويُفضَّل PNG بخلفية شفافة.";
  }
  if (file.size > SYMBOL_MAX_BYTES) {
    return "الحد الأقصى 300KB — صغّر الصورة ثم أعد الرفع.";
  }
  return null;
}
