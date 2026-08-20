import { test } from "@playwright/test";

/**
 * حارس الكتابة في E2E.
 *
 * الرحلات التي تُنشئ سجلات (مشروع، جسّة، اختبار) تكتب في قاعدة حقيقية. تشغيلها على
 * قاعدة الإنتاج يعني ملء سجلات العميل بمشاريع وهمية وأرقام تسلسلية محروقة لا تُستعاد.
 *
 * لذلك: **قائمة سماح صريحة، بلا متغيّر تجاوز**. مرجع Supabase المستهدَف يجب أن يكون
 * مذكورًا بالاسم في `E2E_ALLOWED_SUPABASE_REFS` (مفصولة بفواصل). متغيّر «تجاوز» تستطيع
 * أي أتمتة ضبطه ليس حارسًا — وهذا الفرق كامل بين الحماية والادعاء بها.
 *
 * القراءة فقط تعمل في كل مكان: `smokeTest` بلا شروط.
 */

/** مرجع المشروع من عنوان Supabase (الجزء قبل `.supabase.co`). */
export function supabaseRef(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const m = /^https?:\/\/([a-z0-9-]+)\.supabase\./i.exec(url);
  return m ? m[1] : null;
}

export function writesAllowed(): { ok: boolean; reason: string } {
  const ref = supabaseRef();
  if (!ref) return { ok: false, reason: "NEXT_PUBLIC_SUPABASE_URL غير مضبوط أو غير مفهوم" };

  const allowed = (process.env.E2E_ALLOWED_SUPABASE_REFS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!allowed.length) {
    return { ok: false, reason: "E2E_ALLOWED_SUPABASE_REFS فارغة — لا مرجع مسموح بالكتابة فيه" };
  }
  if (!allowed.includes(ref)) {
    // المرجع نفسه لا يُطبع: عام بحكم NEXT_PUBLIC_ لكن لا داعي لتكراره في سجلّات CI.
    return { ok: false, reason: "المرجع المستهدَف ليس ضمن E2E_ALLOWED_SUPABASE_REFS" };
  }
  return { ok: true, reason: "" };
}

/** رحلة قراءة فقط — آمنة على أي بيئة، بما فيها الإنتاج. */
export const smokeTest = test;

/**
 * رحلة تكتب في القاعدة — تُتخطّى ما لم يُسمح بالمرجع صراحةً.
 * التخطّي مُعلَن بسببه في التقرير حتى لا يُقرأ «أخضر» على أنه تغطية.
 */
export function describeWrites(title: string, fn: () => void) {
  const { ok, reason } = writesAllowed();
  if (!ok) {
    test.describe.skip(`${title} — متخطّاة: ${reason}`, fn);
    return;
  }
  test.describe(title, fn);
}

/**
 * ‏غيابُ بيانةٍ يعتمد عليها الفحص: **تخطٍّ حيث لا نكتب، وإخفاقٌ حيث نكتب.**
 *
 * ‏على الإنتاج قد لا توجد شهادة أو تقرير بعد، وليس ذلك عيبًا — فيُتخطّى بسببه معلنًا.
 * ‏أمّا على بيئة الكتابة فالبيانات **مضمونة**: `approval-chain.spec.ts` يُنشئ الاختبار
 * ‏المعتمد والشهادة والتقرير قبل هذه الرحلات. فغيابها هناك يعني أن السلسلة لم تعمل —
 * ‏وهذا انحدارٌ يجب أن يُرى **أحمر**.
 *
 * ‏ولولا هذا لعادت أربع رحلات إلى التخطّي الصامت في اللحظة التي تتوقّف فيها السلسلة عن
 * ‏العمل (ملفٌّ جديد يسبقها أبجديًّا، أو `--grep` يستثنيها، أو تعطُّلها هي نفسها) —
 * ‏وتُقرأ المجموعة خضراء وقد ضاعت التغطية. وهو بعينه العطب الذي أُنشئت السلسلة لإزالته.
 */
export function skipUnlessWritable(missing: boolean, reason: string) {
  if (!missing) return;
  if (writesAllowed().ok) {
    throw new Error(
      `${reason} — وسلسلة الاعتماد (approval-chain.spec.ts) كان يجب أن تُنشئها قبل هذه الرحلة. ` +
        "تحقّق أنها عملت ولم تُتخطَّ.",
    );
  }
  test.skip(true, reason);
}

/**
 * ‏بيئةٌ يُسمَح بالكتابة فيها = بيئةٌ **يُعاد بناؤها من الهجرات + بذرة صناعية**، فلا تحمل
 * ‏سجلّات الإنتاج بمعرّفاتها.
 *
 * ‏وصفحة «ابدأ من هنا» مبنيّة على سجلَّين إنتاجيَّين بعينهما (`SHOWCASE_CASES` تحمل معرّفَي
 * ‏الاختبارين) — وهذا تصميم مقصود: بطاقةٌ برابط ميّت على أوّل صفحة يراها المالك أسوأ من
 * ‏غياب البطاقة. فلا تُنسخ تلك السجلّات إلى بيئة أخرى (بيانات عميل حقيقي لا تُضاعَف)، ولا
 * ‏تُترك الرحلة تفشل حمراء هناك فتُقرأ عطلًا في المنتج.
 *
 * ‏والشرط معكوسٌ عمدًا: التخطّي **لا يقع إلا حيث الكتابة مسموحة**. على الإنتاج تبقى الرحلة
 * ‏عاملة وملزِمة، فلو اختفى سجلّا المقارنة يومًا ظهر ذلك أحمر لا أخضر — وهذا هو الفرق بين
 * ‏استثناءٍ محدود وحارسٍ يبتلع الانحدار.
 */
export function describeShowcase(title: string, fn: () => void) {
  if (writesAllowed().ok) {
    test.describe.skip(`${title} — متخطّاة: بيئة قابلة لإعادة البناء لا تحوي سجلَّي المقارنة الإنتاجيَّين`, fn);
    return;
  }
  test.describe(title, fn);
}
