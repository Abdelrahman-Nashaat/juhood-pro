import { printedStamp, STAMP_ALT_AR, type StampSource } from "@/lib/company/stamp";

/**
 * ‏الختم الرسمي على وثيقة مطبوعة. لا يرسم شيئًا ما لم يكن هناك ختمٌ مرفوع **و**
 * ‏اعتمادٌ على الوثيقة — انظر `@/lib/company/stamp` لسبب كل شرط.
 *
 * ‏الخاصّيتان مطلوبتان بلا `?`: أردتُ أن يعدّ المترجمُ الأسطحَ عنّي. سطحٌ جديد يُضاف
 * ‏غدًا لن يمرّ صامتًا بلا ختم — لن يُترجَم أصلًا حتى يقرّر كاتبُه متى تُختم وثيقته.
 */
export function CompanyStamp({
  stampUrl,
  endorsed,
  // ‏ختم المالك في ملفّه 118×104pt (≈157×139px) — أكبر من رمز QR بجواره. 112px تقرّبه بلا أن تزاحم التذييل.
  className = "h-28 w-28 object-contain",
}: StampSource & { className?: string }) {
  const src = printedStamp({ stampUrl, endorsed });
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={STAMP_ALT_AR} className={className} />;
}
