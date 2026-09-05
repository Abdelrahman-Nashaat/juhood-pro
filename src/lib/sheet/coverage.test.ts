import { describe, it, expect } from "vitest";
import { FORMULA_SHEET_KEYS } from "@/lib/tests/xlsx-formulas";
import { TEST_REGISTRY } from "@/lib/tests/registry";
import type { TestKey } from "@/lib/types";

/**
 * ‏**وحدةٌ بلا ورقةِ حسابات لا يشتكي منها شيء.**
 *
 * `buildFormulaSheet` ‏تُرجع `null` لمن ليس له بنّاء، و`page.tsx` تُخفي البطاقةَ حينئذٍ —
 * ‏بلا خطأٍ ولا تحذير. فمن يفتح فحصَ اختراقٍ قياسيّ لا يرى ورقةً ولا زرَّ تنزيل، ولا
 * ‏يعرف أنّ شيئًا ناقص. وهذا **نفسُ الصنف** الذي أخفى ورقةَ قرص التحميل شهرًا (المفاتيح
 * ‏خُمِّنت فعادت الورقةُ فارغةً بصمت)، ونفسُه الذي أخفى أربعةَ مخطّطات.
 *
 * ‏فالنقصُ يُثبَّت هنا **بالاسم**: القائمةُ أدناه لا تكبر أبدًا، وتصغر حتى تفرغ. وأيُّ
 * ‏وحدةٍ جديدة تدخل السجلَّ بلا ورقةٍ تُسقط هذا الفحص في نفس الالتزام الذي أضافها.
 */

/**
 * ‏ما لا ورقةَ له اليوم — **تصغر ولا تكبر**.
 *
 * `spt` ‏وحدَها. (‏و`classification` ليست `TestKey` أصلًا، بل مُعينٌ داخل أتربرغ — فلا
 * ‏تُعدّ نقصًا؛ حسبتُها نقصًا في التخطيط وصحّحتُها بالقياس على `src/lib/types.ts`.)
 */
const KNOWN_MISSING: TestKey[] = ["spt"];

describe("تغطيةُ أوراق الحسابات", () => {
  it("‏كلُّ وحدةٍ في السجلّ لها ورقة — إلّا المعلومَ نقصُها بالاسم", () => {
    const registered = Object.keys(TEST_REGISTRY) as TestKey[];
    const withSheet = new Set<string>(FORMULA_SHEET_KEYS);
    const missing = registered.filter((k) => !withSheet.has(k)).sort();

    expect(
      missing,
      `‏وحداتٌ بلا ورقةِ حسابات: ${missing.join("، ")}\n` +
        `‏إن أضفتَ وحدةً فأضِف بنّاءَ ورقتها في lib/tests/xlsx-formulas.ts.\n` +
        `‏وإن بنيتَ ورقةَ ما ينقص فاحذفه من KNOWN_MISSING — القائمةُ تصغر ولا تكبر.`,
    ).toEqual([...KNOWN_MISSING].sort());
  });

  /*
   * ‏وحارسٌ في الاتّجاه المعاكس: بنّاءٌ لمفتاحٍ ليس في السجلّ ورقةٌ لا تُعرض أبدًا —
   * ‏عملٌ ميّت يُظنّ حيًّا، وهو ما يجعل جدولَ الحالة يكذب.
   */
  it("‏ولا بنّاءَ لمفتاحٍ خارج السجلّ", () => {
    const registered = new Set(Object.keys(TEST_REGISTRY));
    const orphans = FORMULA_SHEET_KEYS.filter((k) => !registered.has(k));
    expect(orphans, `‏بنّاءُ ورقةٍ لمفتاحٍ غير مسجَّل: ${orphans.join("، ")}`).toEqual([]);
  });
});
