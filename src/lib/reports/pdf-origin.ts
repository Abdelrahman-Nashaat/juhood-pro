/**
 * ‏**من أين يفتح متصفّحُ الـPDF الصفحة — من إعدادِ الخادم لا من الطلب.**
 *
 * ‏كتبتُها أوّل مرّة `new URL(req.url).origin`، وهو **مشتقٌّ من ترويسة `Host`** التي
 * ‏يرسلها الطالب. والمسارُ يُمرّر مع العنوان **كعكةَ جلسة الموظّف** كي تُفتح الصفحة
 * ‏بصلاحياته — فمضيفٌ مزوَّر يعني إرسالَ الجلسة إلى خادمٍ غريب. احتمالُ الاستغلال ضيّق
 * ‏(يلزم جلسةٌ صالحة أصلًا، وVercel يردّ المضيفات غير المعروفة)، لكنّ الثمن سطران
 * ‏والخسارةُ لو وقع **اعتمادُ دخولٍ لموظّف**. فلا يُترك للاحتمال.
 *
 * ‏والقاعدة هنا اثنتان لا واحدة:
 *   ‏١) الأصلُ من بيئة الخادم حصرًا.
 *   ‏٢) ولا تُرسَل الكعكة إلّا إذا كان مضيفُ الهدف **هو هو** مضيفَ الأصل الموثوق.
 *      ‏فحتى لو تسرّب خطأٌ برمجيّ إلى بناء العنوان، لا تخرج الجلسة معه.
 */

export type PdfEnv = {
  /* ‏فهرسٌ مفتوح كي تُقبل `process.env` نفسُها: بلا هذا يعدّها TS «نوعًا ضعيفًا»
     ‏لا يشترك مع الحقول الاختيارية في شيء، فترفض التمريرَ المباشر. */
  [key: string]: string | undefined;
  PDF_ORIGIN?: string;
  VERCEL_ENV?: string;
  VERCEL_URL?: string;
  VERCEL_PROJECT_PRODUCTION_URL?: string;
  PORT?: string;
};

/** ‏أصلٌ موثوق، أو رمية. لا قيمةَ افتراضية تُخمَّن من الطلب. */
export function resolvePdfOrigin(env: PdfEnv): string {
  // ‏تجاوزٌ صريح — لبيئةٍ خلف نطاقٍ خاصّ أو وكيل.
  if (env.PDF_ORIGIN) return new URL(env.PDF_ORIGIN).origin;

  // ‏الإنتاج: نطاقُ المشروع الثابت، لا عنوانُ النشرة المتغيّر.
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  // ‏المعاينة: عنوانُ النشرة نفسِها — وإلّا طبعت المعاينةُ وثيقةَ الإنتاج بلا أن يشعر أحد.
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;

  return `http://127.0.0.1:${env.PORT ?? "3000"}`;
}

/** ‏هدفٌ داخل الأصل الموثوق، مُتحقَّقٌ منه — ورميةٌ إن خرج عنه. */
export function pdfTargetUrl(env: PdfEnv, path: string): string {
  const origin = resolvePdfOrigin(env);
  const target = new URL(path, origin);
  if (target.origin !== origin) {
    throw new Error("‏مسارُ الطباعة خرج عن أصل التطبيق الموثوق — أُلغيت العملية.");
  }
  return target.toString();
}
