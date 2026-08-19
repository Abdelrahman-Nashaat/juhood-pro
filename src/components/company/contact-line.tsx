import { contactParts, CONTACT_SEP } from "@/lib/company/contact-line";

/**
 * ‏سطر «هاتف · موقع · عنوان» على الوثائق المطبوعة، بعزل اتجاهيّ لكل مقطع.
 *
 * ‏السبب كاملًا في [`contact-line.ts`](../../lib/company/contact-line.ts): بلا `<bdi dir="ltr">`
 * ‏يُطبع رقم المختبر مقلوبًا على الشهادة والتقرير والفاتورة وصفحة التحقّق العامة.
 *
 * ‏و`<bdi>` عنصر سطريّ لا يغيّر محاذاة الفقرة الحاوية ولا اتجاهها — لذلك اختِير على `<span
 * ‏dir="ltr">` المستقلّ: يصلح الترتيب بلا أن يزحزح شيئًا في التخطيط.
 */
export function ContactLine({
  parts, className, as: Tag = "p",
}: {
  parts: readonly (string | null | undefined)[];
  className?: string;
  as?: "p" | "div" | "span";
}) {
  const kept = contactParts(parts);
  if (kept.length === 0) return null;
  return (
    <Tag className={className}>
      {kept.map((p, i) => (
        <span key={`${i}-${p.text}`}>
          {i > 0 && CONTACT_SEP}
          <bdi dir={p.dir}>{p.text}</bdi>
        </span>
      ))}
    </Tag>
  );
}
