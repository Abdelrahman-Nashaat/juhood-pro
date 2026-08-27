import { describe, it, expect } from "vitest";
import { optionToSvg } from "./chart-image";
import { calcSieve } from "@/lib/tests/sieve/calc";
import { SieveRawSchema } from "@/lib/tests/sieve/schema";
import { sieveChartOption } from "@/lib/tests/sieve/chart";

/**
 * ‏**وسيلةُ الإيضاح لا تقف على منطقة الرسم.**
 *
 * ‏كان `grid.top` يُحسب من تقديرٍ ثابت (١٩٠ بكسل للبند)، ووصفَه التعليقُ بأنه «متحفّظ».
 * ‏فلمّا صار لكشف التدرّج أربعةُ مغلَّفات — تسعةُ بنود — رُصَّ البندان في مكان الأربعة،
 * ‏فنزلَ سطران من الإيضاح **داخل** اللوحة فوق المنحنى والخطوط المرجعية. وقد رأيتُ ذلك
 * ‏في صورةٍ لا في اختبار: كلُّ اختبارات المخطّطات تقرأ أسماء سلاسل، ولا شيء فيها يقيس
 * ‏موضعًا. فهذا الاختبار يقيسه — من الـSVG الناتج نفسه.
 */

const MEMPHIS = {
  mode: "soil" as const,
  total_mass_g: 617,
  sieves: [
    { label: "No.4", opening_mm: 4.75, mass_retained_g: 28 },
    { label: "No.10", opening_mm: 2.0, mass_retained_g: 42 },
    { label: "No.20", opening_mm: 0.85, mass_retained_g: 48 },
    { label: "No.40", opening_mm: 0.425, mass_retained_g: 128 },
    { label: "No.60", opening_mm: 0.25, mass_retained_g: 221 },
    { label: "No.100", opening_mm: 0.15, mass_retained_g: 86 },
    { label: "No.200", opening_mm: 0.075, mass_retained_g: 40 },
    { label: "Pan", opening_mm: 0, mass_retained_g: 24 },
  ],
};
const ENV = [
  { opening_mm: 4.75, min_passing: 90, max_passing: 100 },
  { opening_mm: 0.425, min_passing: 40, max_passing: 70 },
  { opening_mm: 0.075, min_passing: 0, max_passing: 10 },
];

/** ‏أدنى نصٍّ في النصف العلويّ — عمليًّا آخرُ سطرٍ من الإيضاح. */
function lowestTopText(svg: string): number {
  const re = /<text[^>]*y="([\d.]+)"[^>]*transform="translate\(([-\d.]+)[ ,]+([-\d.]+)\)"/g;
  let m: RegExpExecArray | null;
  let low = 0;
  while ((m = re.exec(svg)) !== null) {
    const y = Number(m[1]) + Number(m[3]);
    if (Number.isFinite(y) && y < 200 && y > low) low = y;
  }
  return low;
}

/** ‏أعلى خطٍّ أفقيّ في اللوحة = حافّةُ منطقة الرسم العليا. */
function gridTopY(svg: string): number {
  const re = /<path[^>]*d="M([\-\d.]+) ([\-\d.]+)L([\-\d.]+) ([\-\d.]+)"/g;
  let m: RegExpExecArray | null;
  let top = Infinity;
  while ((m = re.exec(svg)) !== null) {
    const y1 = Number(m[2]), y2 = Number(m[4]);
    const x1 = Number(m[1]), x2 = Number(m[3]);
    // ‏خطٌّ أفقيّ طويل — لا رمزُ بندٍ في الإيضاح (عرضه ١٨).
    if (Math.abs(y1 - y2) < 0.01 && Math.abs(x2 - x1) > 200 && y1 > 20 && y1 < top) top = y1;
  }
  return top;
}

describe("‏وسيلة الإيضاح والرسم لا يتراكبان في التصدير", () => {
  it.each([1, 2, 3, 4])("‏%i مغلَّف مواصفة", (n) => {
    const raw = {
      ...SieveRawSchema.parse(MEMPHIS),
      spec_name: "MOT Base Course Class A",
      spec_envelope: ENV,
      specs: Array.from({ length: n - 1 }, (_, i) => ({ name: `مواصفة الاستشاري ${i + 1}`, envelope: ENV })),
    };
    const r = calcSieve(raw);
    const svg = optionToSvg(sieveChartOption(r.summary as Parameters<typeof sieveChartOption>[0]), 900, 400);
    const legend = lowestTopText(svg);
    const grid = gridTopY(svg);
    expect(legend, "‏لم يُعثر على نصّ الإيضاح — القياس لا يقيس شيئًا").toBeGreaterThan(0);
    expect(Number.isFinite(grid), "‏لم يُعثر على حافّة اللوحة").toBe(true);
    expect(legend, `‏آخرُ سطرِ إيضاح عند ${legend} وحافّةُ اللوحة عند ${grid}`).toBeLessThan(grid);
  });
});
