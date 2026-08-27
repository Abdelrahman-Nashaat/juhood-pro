import "server-only";
import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * ‏**الخطّ العربيّ لمخطّطات المطبوع والمصدَّر.**
 *
 * ‏**العطب الذي أوجب هذا الملفّ، مقيسًا لا مُستنتَجًا.** صدّرتُ مخطّطات الفحوص التسعة صورًا
 * ‏ونظرتُ إليها. المطبوعُ يخرج بعربيّةٍ **مربّعاتٍ سوداء** (منحنى الدك: اسمُ محور الكثافة
 * ‏كلُّه ▮▮▮) أو **حروفٍ مقلوبةٍ مفكَّكة** («الحد المطلوب» ← «بولطملا دحلا»). ولا اختبارَ
 * ‏واحدٌ من ٥٢٩ اشتكى: كلُّها تقيس الأرقام، ولا شيءَ فيها ينظر إل الصورة.
 *
 * ‏**والسبب:** راسمُ SVG في echarts يكتب في وضع الخادم `font-family: Microsoft YaHei` —
 * ‏خطٌّ **صينيّ** مثبَّتٌ في المكتبة. على ويندوز يملك بعض المحارف العربية بلا جداول تشكيل،
 * ‏فتخرج الحروف مفكَّكة؛ **وعلى Linux في Vercel غير موجودٍ إطلاقًا** فيسقط الرسم إل خطٍّ
 * ‏لا عربيةَ فيه ⇒ مربّعات. أي أنّ ما رآه العميل في الإنتاج أسوأ ممّا رأيتُه محليًّا.
 *
 * ‏**ولماذا يُحزَم الخطّ في المستودع:** `resvg` لا يقبل إلّا **مسارات ملفّات**، ولا يوجد
 * ‏خطٌّ عربيٌّ مضمونٌ في تشغيل Vercel. فالاعتماد على خطوط النظام هو الرهان الذي خسرناه
 * ‏أصلًا. Cairo برخصة OFL 1.1 (نفس خطّ واجهة التطبيق) ⇒ التصدير يشبه الشاشة.
 *
 * ‏**وهذا يخصّ تحويل التقرير إل Word تحديدًا** — وهو ما طلبه م. حمزة بالاسم:
 * ‏«واقدر احول التقرير لوحدة او اطبعة لوحدة».
 */

/** ‏عائلةُ الخطّ المعلَنة في الـSVG وفي `resvg` معًا — لا بدّ أن تتطابقا. */
export const CHART_FONT_FAMILY = "Cairo";

const FONT_PATH = join(process.cwd(), "src", "assets", "fonts", "Cairo.ttf");
/*
 * ‏Cairo لا يحوي الحرف اليوناني `ρ` — ويظهر في اسم محور بروكتور «الكثافة الجافة ρd».
 * ‏فيُضاف خطُّ رجوعٍ مقتطَع (٥٫٦ كيلوبايت، ٢٥ محرفًا: يونانية ورموز قياس) مبنيّ من
 * ‏Noto Sans برخصة OFL. و`resvg` يرجع إليه لكلّ محرفٍ يعجز عنه الخطّ الأوّل.
 */
const GREEK_PATH = join(process.cwd(), "src", "assets", "fonts", "JuhoodChartGreek.ttf");
export const GREEK_FALLBACK_PATH = GREEK_PATH;

/**
 * ‏خيارات خطوط `resvg`.
 *
 * ‏`loadSystemFonts: false` مقصود: أيُّ اعتمادٍ على خطوط المضيف يجعل مخرَجَ الإنتاج
 * ‏مختلفًا عن مخرَج جهاز المطوّر — وهو تمامًا كيف بقي هذا العطب مستورًا.
 *
 * ‏وإن غاب الملفّ (نشرٌ لم يحزمه) فالرجوعُ إل خطوط النظام أقلُّ سوءًا من نصٍّ لا يُرسم
 * ‏إطلاقًا؛ ويُرفَع سببُ الرجوع ليُرى في `/audit/errors` لا ليُبتلع.
 */
export function chartFontOptions(): { font: Record<string, unknown>; missing: boolean } {
  const present = existsSync(FONT_PATH);
  const files = [FONT_PATH, ...(existsSync(GREEK_PATH) ? [GREEK_PATH] : [])];
  return {
    missing: !present,
    font: present
      ? {
          fontFiles: files,
          loadSystemFonts: false,
          defaultFontFamily: CHART_FONT_FAMILY,
          sansSerifFamily: CHART_FONT_FAMILY,
        }
      : { loadSystemFonts: true },
  };
}

export const CHART_FONT_PATH = FONT_PATH;
