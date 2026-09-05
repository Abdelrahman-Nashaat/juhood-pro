import { describe, it, expect } from "vitest";
import { evaluateSheet } from "./evaluate";
import { buildFormulaSheet } from "@/lib/tests/xlsx-formulas";
import { runTestCalc } from "@/lib/tests/run";
import { FORMULA_CASES } from "@/lib/tests/xlsx-formulas.cases";

/**
 * ‏**المسارُ المصرَّح يُقاس، لا يُصدَّق.**
 *
 * `src` ‏يُكتب بيد الإنسان في بنّاء الورقة، وخطؤُه **لا يُرى**: اسمُ حقلٍ مجاور، أو
 * ‏مصفوفةٌ خطأ، أو فهرسٌ مُزاح — وكلُّها تمرّ من المُصرِّف ومن كلّ فحصٍ آخر، ثمّ تُكتب
 * ‏قراءةُ النقطة الثانية في النقطة الأولى **بصمت** يوم يُوصَل الحفظ.
 *
 * ‏فالفحصُ هنا يمشي في الاتّجاه المعاكس: يأخذ كلَّ خليّةٍ مصرَّحٍ لها مصدر، ويقرأ
 * `raw` ‏من ذلك المسار، **ويشترط أن يكون الرقمُ هو نفسَه المعروض في الخليّة**. فإن كان
 * ‏المسارُ خطأً اختلف الرقم — أو غاب أصلًا — واحمرّ الفحص.
 *
 * ‏وهو الشرطُ الذي وضعته الخطةُ قبل وصل الحفظ: **لا حفظ قبل خريطةٍ عكسيةٍ مقيسة.**
 */

function readPath(
  raw: Record<string, unknown>,
  save: { array?: string; field: string; index: number },
): unknown {
  if (!save.array) return raw[save.field];
  const arr = raw[save.array];
  if (!Array.isArray(arr)) return undefined;
  const el = arr[save.index] as Record<string, unknown> | undefined;
  return el?.[save.field];
}

const keys = [...new Set(FORMULA_CASES.map((c) => c.testKey))];

describe("الخريطةُ العكسية — كلُّ مسارٍ مصرَّح يُصيب حقلَه", () => {
  it.each(keys)("%s", (key) => {
    const c = FORMULA_CASES.find((x) => x.testKey === key)!;
    const run = runTestCalc(c.testKey, c.raw);
    if (!run.ok) throw new Error(`تعذّر الحساب: ${run.error}`);
    const sheet = evaluateSheet(buildFormulaSheet(c.testKey, c.raw, run.result)!);
    const raw = c.raw as Record<string, unknown>;

    let checked = 0;
    for (const [addr, cell] of sheet.byAddr) {
      if (!cell.save || cell.value == null) continue;
      const at = readPath(raw, cell.save);
      const where = `${key} ${addr} ← ${cell.save.array ? `${cell.save.array}[${cell.save.index}].` : ""}${cell.save.field}`;
      expect(typeof at, `${where}: المسارُ لا يشير إلى رقم`).toBe("number");
      expect(at, where).toBeCloseTo(cell.value, 9);
      checked++;
    }

    /*
     * ‏وورقةٌ بلا خليّةٍ مصرَّحةٍ واحدة تمرّ من الحلقة أعلاه **بلا أن تفحص شيئًا** —
     * ‏وهو صمتٌ يُقرأ نجاحًا. فيُشترط عددٌ أدنى، إلّا للأوراق التي لا مصدرَ لها بقصد.
     */
    const NO_SOURCE_BY_DESIGN = new Set([
      // `p`/`s` ‏من `result.summary.curve` — مخرجاتٌ محسوبة لا قراءات مراحل.
      "plate_load",
      /*
       * ‏وCBR **بلا خليّةٍ واحدة قابلةٍ للحفظ**، وهي حقيقةٌ أظهرها هذا الفحص لا افتراضٌ:
       * ‏الثابتان معياريّان، والمساحةُ والصفرُ لهما افتراض (‏`?? 1935` · `?? 0`) فحفظُهما
       * ‏يُجمّد افتراضًا واقعةً، و`pen`/`load` مصفوفتُهما **مُرشَّحة** من `points` فرقمُ
       * ‏العمود لا يساوي فهرسَ العنصر. ⇒ ورقتُه للقراءة حتى تُبنى خريطةُ فهارس.
       */
      "cbr",
    ]);
    if (!NO_SOURCE_BY_DESIGN.has(key)) {
      expect(checked, `${key}: لم تُفحص خليّةٌ واحدة — المسارات غائبة لا صحيحة`).toBeGreaterThan(0);
    }
  });
});
