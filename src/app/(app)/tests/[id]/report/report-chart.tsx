"use client";

import { EChart } from "@/components/charts/echart";
import { chartsFor } from "@/lib/tests/charts";

/**
 * ‏مخطّطات الفحص على الشاشة — تُقرأ من السجلّ الواحد `lib/tests/charts.ts`.
 *
 * ‏كانت هنا سلسلةُ `if` مكتوبةٌ بِيَد، ونسخةٌ ثانيةٌ منها في `reports/chart-image.ts`
 * ‏وثالثةٌ في `reports/study.ts`. انحرفت الثلاث عن الوحدات فاختفت أربعةُ مخطّطاتٍ
 * ‏مكتوبةٍ عن العميل — التفصيل في رأس السجلّ.
 */
export function TestReportChart({ testKey, summary }: { testKey: string; summary: Record<string, unknown> }) {
  const charts = chartsFor(testKey, summary);
  if (!charts.length) return null;

  return (
    <div className={charts.length > 1 ? "grid grid-cols-1 gap-4 sm:grid-cols-2" : ""}>
      {charts.map(({ def, option }, i) => (
        /*
         * ‏عددٌ فرديّ من المخطّطات في عمودَين يترك **خانةً فارغة** في آخر صفّ — رأيتُها
         * ‏في PDF قرص التحميل: ثلاثةُ منحنيات، والثالثُ وحدَه وإلى جانبه بياضٌ بعرض
         * ‏نصف الصفحة. فالأخيرُ يمتدّ على العمودين حين يكون وحيدًا في صفّه: يملأ الورقة
         * ‏ويُقرأ أكبر، والفراغُ يصير قرارًا لا سهوًا.
         */
        <figure
          key={def.id}
          className={`min-w-0${charts.length % 2 === 1 && i === charts.length - 1 ? " sm:col-span-2" : ""}`}
        >
          <EChart option={option} height={def.height} />
          <figcaption className="mt-1 text-center text-xs text-muted-foreground">{def.titleAr}</figcaption>
        </figure>
      ))}
    </div>
  );
}
