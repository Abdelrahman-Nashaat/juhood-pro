/**
 * ‏تدقيقُ عناوين الصفحات — منطقٌ نقيّ، **مصدرٌ واحد** تستعمله `scripts/a11y-sweep.mjs`
 * ‏(بتجريد الأنواع في Node 24) ويشدّه اختبار وحدة. لولا ذلك لعاش في السكربت بلا اختبار،
 * ‏وهو أدقُّ ما فيه: شرطُ التكرار وحده ثلاثةُ قرارات يسهل أن ينحرف أحدها بصمت.
 *
 * ‏والامتداد `.mts` مقصود: يُعلن ESM صراحةً، فلا يُطلق Node تحذير `MODULE_TYPELESS_
 * PACKAGE_JSON` في كل تشغيلٍ للكنسة — وأداةٌ لا تطبع إلا المخالفات لا تحتمل ضجيجًا ثابتًا.
 * ‏ولأجل هذا الاشتراك وحده فُعِّل `allowImportingTsExtensions` في `tsconfig.json`
 * ‏(مسموحٌ مع `noEmit`، ولا يغيّر سلوكًا قائمًا — يُتيح استيرادًا بامتدادٍ صريح فحسب).
 * ‏وJSON لا يحمل تعليقًا، فالسببُ مكتوبٌ هنا.
 *
 * ‏ثلاثُ مخالفات فقط، وكلٌّ منها عيبٌ يُرى في مجلّد المهندس لا في شريط التبويبات:
 * ‏١. **عنوانٌ فارغ** — الملفّ ينزل بلا اسم.
 * ‏٢. **وراثةُ عنوان الجذر** — الإخفاق الصامت لـ`generateMetadata`: خطأٌ مطبعيّ، أو
 *    ‏تصديرٌ من مسارٍ فوقه `layout.tsx`، وNext يسقط إلى عنوان الأب بلا رسالةٍ ولا إخفاق.
 * ‏٣. **صفحتان عن السجلّ نفسه بعنوان واحد** — وهذه تُقاس على **المسارات المتقاربة وحدها**
 *    ‏(أحدها بادئةُ الآخر: `/edit`, `/log`, `/report`, `/print`)، وهي الحالة التي بُني
 *    ‏الفحص لها أصلًا (`/boreholes/{id}` و`/boreholes/{id}/log` كانا نصًّا واحدًا حرفيًّا).
 *    ‏أمّا زوجان غير متقاربين فقد يتشابهان **بحقّ**: اختباران من النوع نفسه على العيّنة
 *    ‏نفسها عملٌ مختبريّ عاديّ (إعادة فحص، عيّنة مكرَّرة). إشارةٌ تكذب مرّةً تُطفأ للأبد،
 *    ‏فالتضييق هنا حفظٌ للإشارة لا تخفيفٌ للفحص.
 */

export type TitleStop = { path: string; title: string };

/** ‏متقاربان: أحدهما مسارٌ فرعيّ للآخر — أي صفحتان عن السجلّ نفسه. */
export function relatedPaths(a: string, b: string): boolean {
  return a.startsWith(b + "/") || b.startsWith(a + "/");
}

export function titleFaults(stops: TitleStop[], rootTitle: string): string[] {
  const faults: string[] = [];

  for (const s of stops) {
    if (!s.title) faults.push(`${s.path} — بلا عنوان إطلاقًا`);
    else if (s.title === rootTitle) faults.push(`${s.path} — يرث عنوان الجذر`);
  }

  const byTitle = new Map<string, string[]>();
  for (const s of stops) {
    if (!s.title) continue;
    const paths = byTitle.get(s.title) ?? [];
    // ‏المسار الواحد قد يُزار مرّتين (قائمةٌ وتفصيلٌ يهبطان عليه) — وليس ذلك تكرارًا.
    if (!paths.includes(s.path)) paths.push(s.path);
    byTitle.set(s.title, paths);
  }
  for (const [title, paths] of byTitle) {
    for (let i = 0; i < paths.length; i++) {
      for (let j = i + 1; j < paths.length; j++) {
        if (relatedPaths(paths[i]!, paths[j]!)) {
          faults.push(`صفحتان عن السجلّ نفسه بعنوان واحد: «${title}» ← ${paths[i]} · ${paths[j]}`);
        }
      }
    }
  }
  return [...new Set(faults)];
}
