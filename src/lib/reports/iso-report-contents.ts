/**
 * ‏المحتويات الإلزامية لتقرير الاختبار — `ISO/IEC 17025:2017 §7.8.2.1` بندًا بندًا.
 *
 * ‏**لماذا ملفٌّ لهذا:** البند يعدّ ستة عشر عنصرًا `a)` إلى `p)` «يجب أن يحملها كل
 * ‏تقرير ما لم يكن للمختبر سببٌ وجيه لغير ذلك». وهي أوّل قائمةٍ يفتحها المدقّق، وأوّل
 * ‏ما يُقارَن به تقريرٌ يُقدَّم لأرامكو أو لاستشاريّ. وكانت وثائقنا **تحمل عشرة منها
 * ‏وتُسقط ستّة** — بعضها سطرٌ واحد لا يكلّف شيئًا وغيابُه يُقرأ فورًا.
 *
 * ‏والنصوص هنا ثوابت مشتركة لا نسخٌ في كل وثيقة: عبارةٌ قانونية مكرَّرة في ثلاثة
 * ‏ملفّات تنحرف في واحدٍ منها بصمت، والانحراف في هذه العبارات بالذات يغيّر معناها.
 *
 * ‏**المصدر:** نصّ البند كما تعرضه مادّةُ تدريب جهة اعتماد (PJLA, 2024-10-09) —
 * ‏وهي `Tier B` بقواعد هذا المشروع: تكفي لصياغة سطرٍ على وثيقة، ولا يُبنى عليها حسابٌ
 * ‏ولا يُدَّعى بها امتثال. والادّعاء الوحيد المسموح: «يدعم الجاهزية»، لا «حاصل على».
 */

/**
 * §7.8.2.1(l) — «a statement to the effect that the results relate only to the items
 * tested, calibrated or sampled».
 *
 * ‏وهو أكثر سطرٍ ظهورًا على تقارير المختبرات المعتمدة في العالم، ولم يكن على ورقتنا.
 * ‏ومعناه عمليّ لا شكليّ: يمنع أن تُقرأ نتيجةُ ثلاث نقاطٍ حكمًا على الموقع كلّه.
 */
export const ITEMS_ONLY_AR =
  "تنطبق النتائج الواردة في هذا التقرير على العيّنات ومواضع الفحص المذكورة فيه وحدها، ولا تُعمَّم على غيرها.";
export const ITEMS_ONLY_EN =
  "The results relate only to the items tested and the test locations identified in this report.";

/**
 * ‏ملاحظة §7.8.2.1 الختامية — «Including a statement specifying that the report shall
 * ‏not be reproduced except in full without approval of the laboratory can provide
 * ‏assurance that parts of a report are not taken out of context».
 *
 * ‏ليست إلزامًا بنصّ البند، وهي الحماية العملية الوحيدة ضدّ اقتطاع صفٍّ واحد من جدولٍ
 * ‏فيه صفٌّ راسب. وذلك تحديدًا ما يقع في مشاريع الدكّ.
 */
export const NO_PARTIAL_COPY_AR =
  "لا يُستنسخ هذا التقرير إلا كاملًا، وأي اقتباس جزئي منه دون موافقة المختبر لا يمثّله.";
export const NO_PARTIAL_COPY_EN =
  "This report shall not be reproduced except in full, without the written approval of the laboratory.";

export const ISO_CONTENTS_CITATION = "ISO/IEC 17025:2017 §7.8.2.1";

/**
 * §7.8.2.1(c) — «the location of performance of the laboratory activities, including
 * when performed at a customer facility or at sites away from the laboratory's
 * permanent facilities».
 *
 * ‏وهذا ليس تفصيلًا عندنا: قرصُ التحميل والكثافة الحقلية **يُجريان في الموقع**، وبقيّة
 * ‏الفحوص في المختبر. وورقةٌ لا تقول أين أُجري الفحص تترك المدقّق يخمّن — وقد يخمّن
 * ‏«المختبر» لفحصٍ ميدانيّ فيسأل عن ظروفٍ بيئية لا معنى لها هناك.
 */
const ON_SITE_TESTS = new Set(["field_density", "plate_load", "spt"]);

export function performanceLocationAr(testKey: string, siteLocation: string | null): string {
  const at = ON_SITE_TESTS.has(testKey) ? "موقع المشروع" : "مقرّ المختبر";
  const where = ON_SITE_TESTS.has(testKey) && siteLocation?.trim() ? `${at} — ${siteLocation.trim()}` : at;
  return where;
}

/** `true` ‏إن كان الفحص يُجرى ميدانيًّا — يُستعمل أيضًا لتفسير غياب الظروف البيئية. */
export function isFieldTest(testKey: string): boolean {
  return ON_SITE_TESTS.has(testKey);
}
