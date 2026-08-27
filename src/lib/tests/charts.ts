import type { EChartsOption } from "echarts";
import type { TestKey } from "@/lib/types";
import { proctorChartOption } from "./proctor/chart";
import { sieveChartOption } from "./sieve/chart";
import { plasticityChartOption, flowChartOption } from "./atterberg/chart";
import { cbrChartOption } from "./cbr/chart";
import { plateLoadChartOption, plateLoadKsChartOption, plateLoadTimeChartOption } from "./plate_load/chart";
import { fieldDensityRcChartOption, fieldDensityMoistureChartOption } from "./field_density/chart";
import { sulfateExposureChartOption } from "./chemical/chart";
import { sptProfileChartOption } from "./spt/chart";

/**
 * ‏**سجلّ مخطّطات الفحوص — مصدرٌ واحد.**
 *
 * ‏**العطب الذي أوجبه.** كان الربطُ مفتاحَ `switch` مكتوبًا بِيَدٍ في **موضعين**:
 * ‏`reports/chart-image.ts` (للمطبوع والمصدَّر) و`tests/[id]/report/report-chart.tsx` (للشاشة).
 * ‏فانحرف الموضعان عن الوحدات، وقِيس الانحراف: **أربعة مخطّطات مكتوبة لا يراها العميل قطّ** —
 * ‏مقطع SPT (لا يُستدعى من أيّ مكان إطلاقًا)، ومنحنى Ks وزمن الهبوط لقرص التحميل (يراهما
 * ‏المهندس أثناء الإدخال ثمّ يختفيان من التقرير)، وثلاث وحداتٍ بلا مخطّطٍ أصلًا — منها
 * ‏**الكثافة الحقلية**، وهي أحد تقريرَي المالك الحقيقيَّين.
 *
 * ‏وأسوأ من الغياب أنّه **صامت**: `testChartOptions` كان يعيد `[]` فتُنتِج `chartImgs` نصًّا
 * ‏فارغًا — كتلةُ «رسم بياني» تُضاف إل التقرير فلا تطبع شيئًا ولا تقول شيئًا، بجوار تعليقٍ
 * ‏في الملفّ نفسه يقول «Never blank an official document silently».
 *
 * ‏**العلاج مقياسٌ لا رقعة:** كلُّ وحدةٍ تُعلن مخطّطاتها هنا مرّةً واحدة، والراسمان يقرآن
 * ‏من هنا. ووحدةٌ بلا مخطّط تُعلن **سببها** في `NO_CHART_REASON`، ويفشل الاختبار على أيّ
 * ‏مفتاحٍ لا يفعل أحدهما. لا يمكن لمخطّطٍ جديد أن يُكتب ثمّ يُنسى.
 *
 * ‏والبانِي يُعيد `null` حين لا تُسعف البيانات — فلا يُرسم إطارٌ فارغ يبدو مخطّطًا معطوبًا.
 */
export type TestChartDef = {
  /** ‏مُعرِّفٌ ثابت — يُستعمل لاختيار مخطّطٍ بعينه في كتلة `test_chart`. */
  id: string;
  titleAr: string;
  /** ‏ارتفاع العرض على الشاشة (بكسل). */
  height: number;
  build: (summary: Record<string, unknown>) => EChartsOption | null;
};

/** ‏غلافٌ يمنع رسم إطارٍ فارغ: شرطُ بياناتٍ قبل بناء الخيار. */
function when<T>(
  ok: (s: Record<string, unknown>) => boolean,
  build: (s: T) => EChartsOption,
): (s: Record<string, unknown>) => EChartsOption | null {
  return (s) => (ok(s) ? build(s as T) : null);
}

const rows = (s: Record<string, unknown>, key: string): unknown[] =>
  Array.isArray(s[key]) ? (s[key] as unknown[]) : [];

export const TEST_CHARTS: Record<TestKey, TestChartDef[]> = {
  proctor: [{
    id: "compaction_curve", titleAr: "منحنى الدك (الكثافة الجافة مقابل الرطوبة)", height: 320,
    build: when((s) => rows(s, "points").length > 0, proctorChartOption as (s: unknown) => EChartsOption),
  }],
  sieve: [{
    id: "grading_curve", titleAr: "منحنى التدرّج الحبيبي", height: 300,
    build: when((s) => rows(s, "table").length > 0, sieveChartOption as (s: unknown) => EChartsOption),
  }],
  cbr: [{
    id: "penetration_curve", titleAr: "منحنى الاختراق (الإجهاد مقابل الغوص)", height: 300,
    build: when((s) => rows(s, "curve").length > 0 || rows(s, "points").length > 0, cbrChartOption as (s: unknown) => EChartsOption),
  }],
  atterberg: [
    {
      id: "plasticity_chart", titleAr: "مخطّط اللدونة (Casagrande)", height: 280,
      // ‏بلا LL وPI يبقى إطارُ كازاغراندي خطَّي مرجعٍ بلا نقطةِ تربةٍ عليهما — زخرفة.
      build: when(
        (s) => typeof s.ll === "number" && typeof s.pi === "number",
        plasticityChartOption as (s: unknown) => EChartsOption,
      ),
    },
    {
      id: "flow_curve", titleAr: "منحنى السيولة", height: 280,
      build: flowChartOption as (s: Record<string, unknown>) => EChartsOption | null,
    },
  ],
  plate_load: [
    {
      id: "load_settlement", titleAr: "منحنى التحميل والهبوط", height: 300,
      build: when((s) => rows(s, "curve").length > 0, plateLoadChartOption as (s: unknown) => EChartsOption),
    },
    {
      id: "ks_distribution", titleAr: "معامل رد الفعل Ks عند كل مرحلة", height: 280,
      build: when(
        (s) => rows(s, "curve").filter((p) => typeof (p as { s?: number }).s === "number" && (p as { s: number }).s > 0).length > 1,
        plateLoadKsChartOption as (s: unknown) => EChartsOption,
      ),
    },
    {
      id: "settlement_time", titleAr: "الهبوط مقابل الزمن لكل مرحلة", height: 280,
      build: when(
        (s) => rows(s, "time_series").some((t) => rows(t as Record<string, unknown>, "readings").length > 0),
        plateLoadTimeChartOption as (s: unknown) => EChartsOption,
      ),
    },
  ],
  field_density: [
    {
      id: "rc_per_point", titleAr: "نسبة الدك لكل نقطة مقابل الحد المطلوب", height: 300,
      build: fieldDensityRcChartOption as (s: Record<string, unknown>) => EChartsOption | null,
    },
    {
      id: "moisture_window", titleAr: "الرطوبة داخل النافذة المسموحة", height: 280,
      build: fieldDensityMoistureChartOption as (s: Record<string, unknown>) => EChartsOption | null,
    },
  ],
  chemical: [{
    id: "sulfate_exposure", titleAr: "الكبريتات على سلّم فئة التعرّض (S0–S3)", height: 220,
    build: sulfateExposureChartOption as (s: Record<string, unknown>) => EChartsOption | null,
  }],
  spt: [{
    id: "spt_profile", titleAr: "مقطع عدد الضربات N مع العمق", height: 340,
    build: when(
      (s) => rows(s, "intervals").some((r) => (r as { n_value?: number | null }).n_value != null),
      sptProfileChartOption as (s: unknown) => EChartsOption,
    ),
  }],
  moisture: [],
};

/**
 * ‏وحدةٌ بلا مخطّط — والسببُ مكتوبٌ ومُختبَر. غيابٌ معلَّلٌ لا غيابٌ منسيّ.
 */
export const NO_CHART_REASON: Partial<Record<TestKey, string>> = {
  moisture: "‏مخرَجُ محتوى الرطوبة رقمٌ واحد (w٪) بمكرَّراتٍ للتحقّق من التكرارية، لا سلسلةٌ ذاتُ اتّجاه. ورسمُ ثلاثة أعمدةٍ لمكرَّراتِ العيّنة نفسها زخرفةٌ تُوهم بمعنًى غير موجود — والحكم على التكرارية يقوله الجدول أدقّ من الرسم.",
};

/** ‏كل الخيارات القابلة للرسم لهذه البيانات — مرتَّبةً، وبلا الفارغ. */
export function chartsFor(testKey: string, summary: Record<string, unknown>): { def: TestChartDef; option: EChartsOption }[] {
  const defs = TEST_CHARTS[testKey as TestKey];
  if (!defs) return [];
  const out: { def: TestChartDef; option: EChartsOption }[] = [];
  for (const def of defs) {
    const option = def.build(summary);
    if (option) out.push({ def, option });
  }
  return out;
}
