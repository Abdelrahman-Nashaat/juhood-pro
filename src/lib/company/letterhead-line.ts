/**
 * تركيب سطر ترويسة الشركة — منطق نصّيّ خالص.
 *
 * بلا `server-only` عمدًا، تمامًا كـ`next-path.ts`: القراءة من القاعدة تعيش في
 * [`letterhead.ts`](./letterhead.ts) وحدها، وتبقى القاعدة هنا قابلةً للاختبار وحدةً بدل أن
 * تُتفحَّص بالعين. والقاعدة هي بيت القصيد في هذا الملف كلّه.
 */
export type Letterhead = {
  nameAr: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
};

/**
 * يجمع سطر الذيل من الحقول الموجودة فقط.
 *
 * ⚠️ **حقلٌ غائب يُحذف ولا يُستبدل بقيمة افتراضية.** رقمٌ قديم مكتوب في الشيفرة يبدو
 * صحيحًا للقارئ ويرسل المتصل إلى الجهة الخطأ؛ أما غيابه فيدفعه إلى الموقع أو الشهادة
 * نفسها. الصمت أأمن من الخطأ الواثق على صفحةٍ غرضها كلّه إثبات الأصالة.
 */
export function letterheadLine(l: Letterhead): string {
  return [l.nameAr, l.address, l.phone, l.website].filter(Boolean).join(" · ");
}
