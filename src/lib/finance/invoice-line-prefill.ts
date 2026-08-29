/**
 * ‏**سعرٌ لم يقُله أحد لا يُكتب صفرًا.**
 *
 * ‏زرّ «أنشئ فاتورة» في صفحة الطلب يملأ البنود من فحوص الطلب، وتعليقُه يقول
 * ‏«price left blank for the accountant (no price catalog is assumed)» — **ولم يكن
 * ‏فارغًا**: كان `unit_price: 0`. والفرق بينهما ماليّ لا تجميليّ:
 *
 *   • ‏الفراغ يوقظ حارسَ الحوار: «البند ٢: أدخل سعر الوحدة» — يسمّي البندَ بعينه.
 *   • ‏و`0` يمرّ من الحارس (فهو رقمٌ منتهٍ ونصُّه ليس فارغًا)، ويبقى الحفظُ ممنوعًا
 *     ‏بشرط `subtotal > 0` **فقط ما دامت البنود كلُّها صفرًا**. فإن سعّر المحاسبُ
 *     ‏بندًا واحدًا من ثلاثة، صار المجموع موجبًا و**مرّ البندان الآخران بصفرٍ صامت**:
 *     ‏فاتورةٌ تُنقص من مستحقّ الشركة بلا أيّ إشارة.
 *
 * ‏وهي القاعدةُ نفسُها المكتوبة في `CLAUDE.md`: **حقلٌ ناقص يُحذف ولا يُملأ بقيمة
 * ‏افتراضية؛ قيمةٌ خاطئة واثقة أسوأ من فراغ.** فصار `unit_price` **اختياريًّا**:
 * ‏من يعرف السعر يمرّره (وضعُ التعديل يقرأه من الفاتورة نفسِها)، ومن لا يعرفه
 * ‏**يحذف الحقل** فيصل الحقلُ فارغًا إلى المحاسب.
 */

/** ‏صفٌّ في محرّر البنود — نصوصٌ كما يكتبها المستخدم، لا أرقام. */
export type LineRow = {
  description: string;
  test_key?: string;
  quantity: string;
  unit_price: string;
  vat_rate: string;
};

/** ‏بندٌ مُمرَّر للتعبئة المسبقة. `unit_price` **اختياريّ**: غيابُه فراغٌ لا صفر. */
export type PrefillItem = {
  description: string;
  test_key?: string;
  quantity: number;
  /** ‏يُحذف حين لا يُعرف السعر — ولا يُمرَّر `0` نيابةً عن «لا أعرف». */
  unit_price?: number;
  vat_rate: number;
};

export const EMPTY_ROW: LineRow = { description: "", quantity: "1", unit_price: "", vat_rate: "15" };

/** ‏رقمٌ غائب ⇒ نصٌّ فارغ. وهذا كلُّ العيب وكلُّ إصلاحه. */
function numText(n: number | null | undefined): string {
  return n === null || n === undefined || !Number.isFinite(n) ? "" : String(n);
}

/** ‏صفوفُ المحرّر الأولى: من البنود المُمرَّرة، أو صفٌّ فارغ واحد. */
export function prefillRows(items: PrefillItem[] | undefined): LineRow[] {
  if (!items?.length) return [{ ...EMPTY_ROW }];
  return items.map((it) => ({
    description: it.description,
    test_key: it.test_key,
    quantity: numText(it.quantity),
    unit_price: numText(it.unit_price),
    vat_rate: numText(it.vat_rate),
  }));
}
