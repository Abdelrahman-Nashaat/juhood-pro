import "server-only";
import { logError } from "@/lib/observability/log";

/**
 * User-facing Arabic message for a Supabase/Postgres failure. The raw English message is
 * logged server-side (Vercel logs) — it must never reach the Arabic UI verbatim.
 */

/**
 * ‏**رسائلُنا نحن، حين كُتبت بالإنجليزية.**
 *
 * ‏الفرعُ العربيّ أدناه يمرّر ما رفعناه بالعربية. أمّا ما رفعناه **بالإنجليزية** فيسقط
 * ‏إلى الرسالة العامّة «تعذّر تنفيذ العملية» — فيفقد المستخدمُ السببَ **والمخرج**.
 *
 * ‏وقد كلّف هذا شهورًا: `app_soft_delete` كانت ترفع `unknown entity payments`، فيرى
 * ‏المحاسبُ «تعذّر تنفيذ العملية» في كلّ ضغطةٍ على زرّ حذفٍ لا يعمل — لا اسمَ للعطب ولا
 * ‏أثرَ يُتتبَّع. والصنفُ أوسع: «الشهادة ليست في حالةٍ تسمح بالإلغاء» تُقرأ اليومَ
 * ‏«حاول مرّة أخرى» — ومحاولةٌ أخرى لن تُغيّر شيئًا.
 *
 * ‏والترجمةُ هنا لا في الهجرة عمدًا: إعادةُ تعريف دالّةٍ لتغيير نصٍّ هي الآليّةُ التي
 * ‏أسقطت ستّة كيانات من خريطة الحذف. ونصٌّ يُترجَم في طبقةٍ واحدة يُختبَر بلا قاعدة.
 *
 * ‏ويحرسه `db-error.test.ts`: كلُّ `raise exception '<إنجليزيّة>'` في الهجرات إمّا
 * ‏مترجَمٌ هنا وإمّا مذكورٌ بالاسم في قائمةٍ مكتوبٍ سببُها.
 */
const OWN_MESSAGES: [RegExp, string][] = [
  [/not in a revocable/i, "الشهادة غير موجودة أو ليست في حالة تسمح بالإلغاء — قد تكون أُلغيت أو حلّت محلَّها شهادةٌ أخرى."],
  [/unknown entity/i, "نوع السجلّ غير مُعرَّف في خريطة صلاحيات الحذف — أبلِغ مدير النظام بهذه الرسالة."],
  [/invoice not found/i, "الفاتورة غير موجودة أو حُذفت."],
  [/subject_type and title are required/i, "لا تُصدَر شهادة بلا نوع موضوعٍ وعنوان."],
  [/count must be >= 1/i, "عدد الأقساط يجب أن يكون واحدًا فأكثر."],
  [/zatca_already_issued/i, "الفاتورة صادرةٌ لدى الزكاة من قبل."],
  [/zatca_invoice_not_found/i, "الفاتورة غير موجودة."],
  [/zatca_chain_conflict/i, "تعارضٌ في تسلسل فواتير الزكاة — أعد المحاولة."],
  [/zatca_chain_immutable/i, "لا يُعدَّل تسلسلُ فاتورةٍ صادرةٍ لدى الزكاة."],
  /*
   * ‏وهذه الثلاثُ أخطرُ من غيرها: ترميزُها `42501` فتُقرأ «ليست لديك صلاحية لهذا
   * ‏الإجراء» — **وهي إجابةٌ خاطئة**. الصلاحيةُ موجودة، والمانعُ حالةُ السجلّ. ونصُّها
   * ‏الإنجليزيّ يسمّي المخرجَ بالضبط («ألغِ الشهادة أوّلًا» · «افصل نسخةً مسودّة»)،
   * ‏فكان الضائعُ هو الطريق لا الاسم.
   */
  [/valid certificate exists.*instruments/i, "لهذا الاختبار شهادةٌ سارية — أَلغِ الشهادة أوّلًا ثمّ عدِّل الأجهزة المرتبطة."],
  [/valid certificate exists.*performed date/i, "لهذا الاختبار شهادةٌ سارية — أَلغِ الشهادة أوّلًا ثمّ صحِّح تاريخ التنفيذ."],
  [/approved report is immutable/i, "التقرير معتمَد فلا يُعدَّل — افصل منه نسخةً مسودّة (إصدارًا جديدًا) ثمّ عدِّلها."],
];

export function arDbError(error: { code?: string; message: string }, context?: string): string {
  logError("db.error", { context: context ?? null, code: error.code ?? null, msg: error.message });
  // Our own DB triggers RAISE user-facing Arabic messages (e.g. the ZATCA immutability guards) —
  // pass those through instead of masking them with the generic code mapping.
  if (/[؀-ۿ]/.test(error.message)) return error.message;
  // ‏ثمّ رسائلُنا الإنجليزية — قبل الترميز، لأنّ `22023` وحدَه لا يميّز بينها.
  for (const [re, ar] of OWN_MESSAGES) if (re.test(error.message)) return ar;
  switch (error.code) {
    case "23505": return "القيمة مكرّرة — يوجد سجل آخر بنفس البيانات (رقم أو كود مستخدم من قبل).";
    case "23503": return "لا يمكن التنفيذ — السجل مرتبط ببيانات أخرى قائمة.";
    case "23514": return "قيمة غير مقبولة — تحقق من الحقول المُدخلة.";
    case "42501": return "ليست لديك صلاحية لهذا الإجراء.";
    case "PGRST116": return "السجل غير موجود أو ليست لديك صلاحية الاطلاع عليه.";
    default: return "تعذّر تنفيذ العملية — حاول مرة أخرى، وإن تكرر الخطأ فراجع مدير النظام.";
  }
}

/** ‏للشاهد وحده: الأنماط التي نترجمها، ليُقابَل بها ما تُطلقه الهجرات. */
export const OWN_MESSAGE_PATTERNS: readonly RegExp[] = OWN_MESSAGES.map(([re]) => re);
