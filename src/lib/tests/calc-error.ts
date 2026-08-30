import "@/lib/zod-ar";
import type { ZodError } from "zod";

/**
 * ‏**رسالةُ فشل التحقّق كما يقرؤها الفنّي — بالعربية، وباسم الخانة.**
 *
 * ‏رأيتُ في كشف بروكتور المطبوع على الإنتاج:
 * «Invalid input: expected number, received undefined»
 * ‏مطبوعةً في وثيقةٍ عربية تخرج لعميل. وعيبان في سطرٍ واحد:
 *
 * ‏**١) اللغةُ العربية كانت مضبوطةً ولا تُطبَّق.** `lib/zod-ar` يستدعي `z.config(ar())`،
 * ‏و`lib/tests/types.ts` يستورده لأثره الجانبي — لكنّ كلّ من يستورد `types.ts` يستورده
 * ‏بـ`import type`، والمُحزِّم **يمحو استيراد الأنواع**، فالملفُّ لا يُنفَّذ ولا تُضبط
 * ‏اللغة. **أثرٌ جانبيّ في وحدةِ أنواعٍ أثرٌ لا يقع.** فالاستيراد هنا، في وحدةٍ تُستورَد
 * ‏لقيمتها لا لنوعها، ويقيسه اختبارٌ يمرّ من `runTestCalc` نفسِها.
 *
 * ‏**٢) والمسارُ كان يُرمى.** `issues[0].message` وحدها تقول «قيمة مطلوبة» ولا تقول
 * ‏**أين** — والفنّيُّ أمام نموذجٍ فيه عشراتُ الخانات. فالمسارُ يُطبع معها.
 *
 * ‏وتُجمع ثلاثُ مشكلاتٍ على الأكثر: قائمةٌ من عشرين سطرًا في وثيقةٍ مطبوعة ضجيجٌ
 * ‏يُعلِّم القارئ تخطّيه.
 */

const MAX_ISSUES = 3;

/** ‏مسارُ الخانة كما يُقرأ: `points → 2 → wet_density`. الجذرُ يُسمّى «المدخلات». */
function pathLabel(path: readonly PropertyKey[]): string {
  if (!path.length) return "المدخلات";
  return path.map((p) => (typeof p === "number" ? String(p + 1) : String(p))).join(" ← ");
}

/** ‏رسالةٌ عربية واحدة تصف أوّل ثلاث مشكلات، كلٌّ باسم خانتها. */
export function describeCalcIssues(error: ZodError): string {
  const issues = error.issues.slice(0, MAX_ISSUES).map((i) => `«${pathLabel(i.path)}»: ${i.message}`);
  const more = error.issues.length - issues.length;
  return issues.join(" · ") + (more > 0 ? ` · وأخرى (${more})` : "");
}
