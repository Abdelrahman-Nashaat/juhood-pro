import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Letterhead } from "./letterhead-line";

export { letterheadLine, type Letterhead } from "./letterhead-line";

/**
 * بيانات التواصل المطبوعة في ذيل بوّابة التحقّق العامة.
 *
 * لماذا مصدر واحد بدل نصّ مكتوب في الصفحة: ذيل `/verify` كان يحمل الهاتف
 * `+966 55 929 9897` **حرفيًّا**، وهو الرقم القديم؛ ورقم المختبر في
 * `company_settings` هو `00966 0511451505`. فالصفحة الوحيدة التي يراها طرفٌ خارجي —
 * عميل أو بلدية أو مقاول يتحقّق من شهادة — كانت تدلّه على رقم ليس رقم المختبر. ولا
 * يكشفه بناء ولا اختبار: النصّ صحيح لغويًّا وسليم الصياغة، وخطؤه في الواقع لا في الشيفرة.
 *
 * ولماذا عميل الخدمة: `company_settings` محميّ بـRLS لـ`authenticated` وحدهم
 * (`company_settings_select` → `is_active_employee()`)، وزائر بوّابة التحقّق مجهول.
 * القراءة هنا **صفٌّ واحد ثابت بلا أيّ مُدخَل من المستخدم**، وحقولها هي بعينها ما يُطبع
 * على كل شهادة تُسلَّم باليد — أي ترويسة لا سرّ. نفس النمط الذي يستعمله `/api/health`.
 */
const EMPTY: Letterhead = { nameAr: null, phone: null, website: null, address: null };

export async function getLetterhead(): Promise<Letterhead> {
  try {
    const { data, error } = await createAdminClient()
      .from("company_settings")
      .select("name_ar, phone, website, address")
      .eq("id", true)
      .single();

    if (error || !data) return EMPTY;
    return {
      nameAr: data.name_ar ?? null,
      phone: data.phone ?? null,
      website: data.website ?? null,
      address: data.address ?? null,
    };
  } catch {
    // ‏تعذّر الوصول إلى القاعدة لا يجوز أن يُسقط صفحة التحقّق نفسها — الحكم على الشهادة
    // ‏يأتي من `verify_certificate`، والذيل زينة. تُعرض الصفحة بلا ذيل.
    return EMPTY;
  }
}
