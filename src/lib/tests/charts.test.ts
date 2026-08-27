import { describe, it, expect } from "vitest";
import { runTestCalc } from "./run";
import { TEST_CHARTS, NO_CHART_REASON, chartsFor } from "./charts";
import { FORMULA_CASES } from "./xlsx-formulas.cases";
import { TEST_KEY_AR, type TestKey } from "@/lib/types";

/**
 * ‏**ما الذي أوجب هذا الملف.**
 *
 * ‏كان ربطُ الفحص بمخطّطه مكتوبًا بِيَدٍ في **ثلاثة** مواضع (الشاشة، والمطبوع، وبذّار
 * ‏الدراسة). فانحرفت الثلاثة عن الوحدات، وكانت الحصيلة أربعةَ مخطّطاتٍ مكتوبةٍ لا يراها
 * ‏العميل قطّ، وثلاثَ وحداتٍ بلا مخطّط — والأسوأ أنّ كتلة «رسم بياني» كانت تُطبع **فارغةً
 * ‏بلا كلمة**. ولم يشتكِ شيء: ٥٢٩ اختبارًا خضراء، وتدقيقُ وصولٍ نظيف.
 *
 * ‏الحارس هنا هو `Record<TestKey, …>`: مفتاحُ فحصٍ جديد **يكسر الترجمة** حتى يُعلن
 * ‏مخطّطه أو سببَ غيابه، وحتى تُكتب له بياناتُ تحقّق.
 */

/** ‏فترتان من جسّة — رملٌ متوسّط الكثافة، بنسبة طاقةٍ معلنة فيُحسب N60. */
const SPT_FIXTURE = {
  standard: "ASTM D1586",
  hammer_type: "safety",
  energy_ratio_pct: 60,
  water_table_m: 2.5,
  intervals: [
    { depth_from_m: 1.5, depth_to_m: 1.95, inc1: { blows: 3, pen_mm: 150 }, inc2: { blows: 5, pen_mm: 150 }, inc3: { blows: 7, pen_mm: 150 }, soil_behavior: "granular" },
    { depth_from_m: 3.0, depth_to_m: 3.45, inc1: { blows: 5, pen_mm: 150 }, inc2: { blows: 9, pen_mm: 150 }, inc3: { blows: 12, pen_mm: 150 }, soil_behavior: "granular" },
    { depth_from_m: 4.5, depth_to_m: 4.95, inc1: { blows: 7, pen_mm: 150 }, inc2: { blows: 14, pen_mm: 150 }, inc3: { blows: 18, pen_mm: 150 }, soil_behavior: "granular" },
  ],
};

/**
 * ‏بياناتُ تحقّقٍ لكل فحص. الثمانيةُ الأولى مشتركةٌ مع شاهد إكسل — نفس الأرقام التي
 * ‏يُعيد حسابَها محرّكان خارجيّان، ومنها كشفُ الكحيلي الحقيقي.
 */
const FIXTURES: Record<TestKey, unknown> = (() => {
  const byKey = Object.fromEntries(FORMULA_CASES.map((c) => [c.testKey, c.raw]));
  return {
    moisture: byKey.moisture,
    proctor: byKey.proctor,
    sieve: byKey.sieve,
    atterberg: byKey.atterberg,
    field_density: byKey.field_density,
    cbr: byKey.cbr,
    plate_load: byKey.plate_load,
    chemical: byKey.chemical,
    spt: SPT_FIXTURE,
  };
})();

const ALL_KEYS = Object.keys(TEST_KEY_AR) as TestKey[];

function summaryOf(key: TestKey): Record<string, unknown> {
  const run = runTestCalc(key, FIXTURES[key]);
  if (!run.ok) throw new Error(`${key}: ${run.error}`);
  return run.result.summary as Record<string, unknown>;
}

describe("سجلّ المخطّطات — لا انحراف ولا فراغ صامت", () => {
  it.each(ALL_KEYS)("%s — إمّا مخطّطٌ معلن وإمّا سببُ غيابٍ مكتوب", (key) => {
    const defs = TEST_CHARTS[key];
    const reason = NO_CHART_REASON[key];
    expect(defs, `الفحص ${key} غائبٌ عن السجلّ`).toBeDefined();
    if (defs.length === 0) {
      expect(reason, `الفحص ${key} بلا مخطّطٍ وبلا سببٍ معلن — الغياب المنسيّ هو العطب نفسه`).toBeTruthy();
      expect(reason!.length, `سببُ غياب المخطّط في ${key} أقصرُ من أن يفيد قارئًا`).toBeGreaterThan(40);
    } else {
      expect(reason, `الفحص ${key} له مخطّطات وسببُ غيابٍ معًا — تناقض`).toBeUndefined();
    }
  });

  it.each(ALL_KEYS)("%s — مُعرِّفات المخطّطات فريدة", (key) => {
    const ids = TEST_CHARTS[key].map((d) => d.id);
    expect(new Set(ids).size, `مُعرِّفٌ مكرَّر في ${key}: ${ids.join(", ")}`).toBe(ids.length);
  });

  /*
   * ‏إعلانٌ لا يُنتج شيئًا على بياناتٍ حقيقية = إعلانٌ أجوف. هذا ما يمنع «أضفتُ مخطّطًا»
   * ‏بينما حارسُ البيانات فيه لا يمرّ أبدًا.
   */
  it.each(ALL_KEYS.filter((k) => TEST_CHARTS[k].length > 0))(
    "%s — يُبنى مخطّطٌ فعليّ من بياناتٍ حقيقية",
    (key) => {
      const built = chartsFor(key, summaryOf(key));
      expect(built.length, `الفحص ${key} يعلن ${TEST_CHARTS[key].length} مخطّطًا ولا يبني أيًّا منها`).toBeGreaterThan(0);
      for (const { def, option } of built) {
        const series = (option as { series?: unknown[] }).series;
        expect(Array.isArray(series) && series.length, `المخطّط ${key}/${def.id} بلا سلاسل — إطارٌ فارغ`).toBeTruthy();
        expect(def.titleAr.length, `المخطّط ${key}/${def.id} بلا عنوان`).toBeGreaterThan(3);
      }
    },
  );

  it("‏الفحوص التي بلا بيانات لا تُنتج إطارًا فارغًا", () => {
    for (const key of ALL_KEYS) {
      expect(chartsFor(key, {}), `الفحص ${key} بنى مخطّطًا من ملخّصٍ فارغ`).toEqual([]);
    }
  });

  it("‏الفحوص الأربعة التي كانت مخفيّة صارت تُرسم", () => {
    // ‏قرص التحميل: كان يُرسم منحنى واحد من ثلاثة يراها المهندس أثناء الإدخال.
    expect(chartsFor("plate_load", summaryOf("plate_load")).map((c) => c.def.id))
      .toEqual(expect.arrayContaining(["load_settlement", "ks_distribution"]));
    // ‏الكثافة الحقلية: أحد تقريرَي المالك الحقيقيَّين، وكان بلا أيّ مخطّط.
    expect(chartsFor("field_density", summaryOf("field_density")).map((c) => c.def.id))
      .toContain("rc_per_point");
    // ‏SPT: مخطّطٌ مكتوبٌ ومُصدَّر ولا يُستدعى من أيّ موضع في التطبيق.
    expect(chartsFor("spt", summaryOf("spt")).map((c) => c.def.id)).toContain("spt_profile");
    // ‏الكيميائي: فئةُ التعرّض هي التي تُملي نوع الأسمنت، وكانت رقمًا بلا سلّم.
    expect(chartsFor("chemical", summaryOf("chemical")).map((c) => c.def.id)).toContain("sulfate_exposure");
  });
});
