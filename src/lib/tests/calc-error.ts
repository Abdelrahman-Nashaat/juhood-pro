import "@/lib/zod-ar";
import type { ZodError, core } from "zod";

/**
 * ‏**رسالةُ فشل التحقّق كما يقرؤها الفنّي — بالعربية، وباسم الخانة.**
 *
 * ‏رأيتُ في كشف بروكتور المطبوع على الإنتاج:
 * «Invalid input: expected number, received undefined»
 * ‏مطبوعةً في وثيقةٍ عربية تخرج لعميل. وثلاثةُ دروسٍ في سطرٍ واحد:
 *
 * ‏**١) أثرٌ جانبيّ في وحدةِ أنواعٍ أثرٌ لا يقع.** `lib/zod-ar` يستدعي `z.config(ar())`،
 * ‏و`lib/tests/types.ts` يستورده لأثره الجانبي — لكنّ كلّ من يستورد `types.ts` يستورده
 * ‏بـ`import type`، والمُحزِّم **يمحو استيراد الأنواع**، فالملفّ لا يُنفَّذ.
 *
 * ‏**٢) وإصلاحُ الاستيراد وحدَه لم يكفِ.** نُقل إلى هذه الوحدة (تُستورَد لقيمتها)،
 * ‏فمرّت الاختبارات محلّيًّا — **وبقيت الرسالة إنجليزية على الإنتاج**. `z.config` حالةٌ
 * ‏عامّة في نسخةِ الوحدة، وحزمُ الخادم قد يُحمّل المخطّطات في نسخةٍ أخرى. أي أنّ
 * ‏الاعتماد على إعدادٍ عامٍّ **رهانٌ على ترتيب التحميل**.
 *
 * ‏**٣) فالترجمةُ صارت من `issue.code` نفسِه** — لا تعتمد على إعدادٍ ولا على ترتيب.
 * ‏ورسالةُ المخطّط المخصّصة (وهي عربيةٌ أصلًا عندنا) تُقدَّم على الترجمة العامّة: من
 * ‏كتب رسالةً بعينها يعرف حالته أكثر من جدولٍ عامّ.
 *
 * ‏وتُجمع ثلاثُ مشكلاتٍ على الأكثر: قائمةٌ من عشرين سطرًا في وثيقةٍ مطبوعة ضجيجٌ
 * ‏يُعلِّم القارئ تخطّيه.
 */

const MAX_ISSUES = 3;

/** ‏هل الرسالة عربيةٌ أصلًا؟ أي: كتبها المخطّط بنفسه، فتُقدَّم على أيّ ترجمة عامّة. */
function isArabic(text: string): boolean {
  return /[؀-ۿ]/.test(text);
}

const TYPE_AR: Record<string, string> = {
  number: "رقمًا",
  string: "نصًّا",
  boolean: "نعم/لا",
  array: "قائمة",
  object: "كائنًا",
  date: "تاريخًا",
};

/** ‏وصفٌ عربيّ مبنيٌّ على رمز المشكلة — مستقلٌّ عن أيّ إعدادٍ عامّ. */
function issueAr(issue: core.$ZodIssue): string {
  if (isArabic(issue.message)) return issue.message;

  const i = issue as core.$ZodIssue & {
    expected?: string; received?: string; minimum?: unknown; maximum?: unknown; origin?: string;
  };
  switch (issue.code) {
    case "invalid_type":
      return i.received === "undefined" || i.received === "null"
        ? "قيمة مطلوبة ولم تُدخَل"
        : `يُتوقَّع ${TYPE_AR[i.expected ?? ""] ?? i.expected ?? "قيمة أخرى"}`;
    case "too_small":
      return `القيمة أصغر من الحد الأدنى${i.minimum != null ? ` (${String(i.minimum)})` : ""}`;
    case "too_big":
      return `القيمة أكبر من الحد الأعلى${i.maximum != null ? ` (${String(i.maximum)})` : ""}`;
    case "invalid_value":
      return "قيمة غير مقبولة في هذه الخانة";
    case "invalid_format":
      return "صيغة غير صحيحة";
    case "not_multiple_of":
      return "القيمة لا توافق الخطوة المطلوبة";
    case "unrecognized_keys":
      return "خانات غير معروفة في المدخلات";
    default:
      return "قيمة غير صالحة";
  }
}

/** ‏مسارُ الخانة كما يُقرأ: `points ← 2 ← wet_density`. الجذرُ يُسمّى «المدخلات». */
function pathLabel(path: readonly PropertyKey[]): string {
  if (!path.length) return "المدخلات";
  return path.map((p) => (typeof p === "number" ? String(p + 1) : String(p))).join(" ← ");
}

/** ‏رسالةٌ عربية واحدة تصف أوّل ثلاث مشكلات، كلٌّ باسم خانتها. */
export function describeCalcIssues(error: ZodError): string {
  const issues = error.issues.slice(0, MAX_ISSUES).map((i) => `«${pathLabel(i.path)}»: ${issueAr(i)}`);
  const more = error.issues.length - issues.length;
  return issues.join(" · ") + (more > 0 ? ` · وأخرى (${more})` : "");
}
