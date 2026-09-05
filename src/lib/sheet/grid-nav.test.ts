import { describe, it, expect } from "vitest";
import { evaluateSheet } from "./evaluate";
import { buildFormulaSheet } from "@/lib/tests/xlsx-formulas";
import { runTestCalc } from "@/lib/tests/run";
import { FORMULA_CASES } from "@/lib/tests/xlsx-formulas.cases";
import { toClipboardGrid } from "./cell-input";
import {
  addrOf, copyBox, describePaste, editableNotSavable, isWritable, moveFocus, nextInTabOrder,
  planPaste, selectionBox, sheetBounds,
} from "./grid-nav";

/**
 * ‏**اللصقُ هو الموضعُ الذي يُزيح الأرقام إلى الحقول الخطأ.**
 *
 * ‏ولذلك يُختبر على **ورقةٍ حقيقية** لا على شبكةٍ مصنوعة: كشفُ الكحيلي — بياناتٌ صدرت
 * ‏فعلًا لعميل، وأعمدتُها نقاطُ قياسٍ وصفوفُها أوزانٌ ومحسوبات. شبكةٌ اصطناعية تُثبت أنّ
 * ‏الشيفرة تعمل على ما تخيّلتُه، لا على ما يعمل عليه المستخدم.
 */
function sheetOf(key: string) {
  const c = FORMULA_CASES.find((x) => x.testKey === key)!;
  const run = runTestCalc(c.testKey, c.raw);
  if (!run.ok) throw new Error(`تعذّر حسابُ حالة ${key}: ${run.error}`);
  const xl = buildFormulaSheet(c.testKey, c.raw, run.result)!;
  return evaluateSheet(xl);
}

const fd = sheetOf("field_density");

describe("حدودُ الورقة والتحديد", () => {
  it("‏الحدودُ من الخلايا الموجودة فعلًا لا من عدد الأعمدة المعلَن", () => {
    const b = sheetBounds(fd);
    expect(b.c0).toBe(4); // D — أوّل عمود بيانات
    expect(b.r1).toBeGreaterThan(b.r0);
  });

  it("‏المستطيلُ مرتَّبٌ مهما كان اتّجاه السحب", () => {
    const a = { anchor: { row: 9, col: 6 }, focus: { row: 5, col: 4 } };
    expect(selectionBox(a)).toEqual({ r0: 5, r1: 9, c0: 4, c1: 6 });
  });
});

/*
 * ‏الحركةُ منطقية لا بصرية. الورقةُ تُكتب `rightToLeft` في الملفّ، فالعمودُ `A` يمينًا —
 * ‏و`ArrowRight` يجب أن يقرّب من `A` لا يبعّد عنه. ولو كُتب المنطقُ بمنطق LTR ثمّ قُلب
 * ‏بـCSS لَتحرّك المؤشّرُ عكسَ السهم، وهو عطبٌ لا يُرى في لقطة شاشة.
 */
describe("الملاحة في ورقةٍ من اليمين", () => {
  const start = { row: sheetBounds(fd).r0 + 1, col: 5 };

  it("‏السهمُ الأيمن يتحرّك نحو العمود A", () => {
    expect(moveFocus(fd, start, "ArrowRight").col).toBe(4);
  });

  it("‏والأيسر يبتعد عنه", () => {
    expect(moveFocus(fd, start, "ArrowLeft").col).toBe(6);
  });

  it("‏ولا يخرج عن حدود الورقة", () => {
    const b = sheetBounds(fd);
    expect(moveFocus(fd, { row: start.row, col: b.c0 }, "ArrowRight").col).toBe(b.c0);
    expect(moveFocus(fd, { row: start.row, col: b.c1 }, "ArrowLeft").col).toBe(b.c1);
  });

  /*
   * ‏التنقّلُ الرأسيّ يمشي على صفوف البيانات وحدها: صفُّ العنوان («القراءات الحقلية»)
   * ‏ليس خليّةً تُحدَّد، ولو عُدّ لَتوقّف المؤشّرُ في فراغٍ بلا سبب مفهوم.
   */
  it("‏السهمُ الرأسيّ يتخطّى صفوف العناوين", () => {
    const rows = fd.rows.filter((r) => r.kind === "data").map((r) => r.row);
    const cur = { row: rows[0], col: 4 };
    expect(moveFocus(fd, cur, "ArrowDown").row).toBe(rows[1]);
  });

  it("‏Tab يلفّ إلى الصفّ التالي عند آخر عمود", () => {
    const b = sheetBounds(fd);
    const rows = fd.rows.filter((r) => r.kind === "data").map((r) => r.row);
    const last = { row: rows[0], col: b.c1 };
    expect(nextInTabOrder(fd, last)).toEqual({ row: rows[1], col: b.c0 });
  });
});

describe("اللصق", () => {
  /** ‏أوّلُ خليّةِ قياسٍ في الورقة — عليها يقع اللصق. */
  const firstInput = (() => {
    for (const r of fd.rows) {
      if (r.kind !== "data") continue;
      for (const c of r.cells) if (c?.kind === "input") return { row: r.row, col: c.col };
    }
    throw new Error("لا خليّة قياس");
  })();

  it("‏كتلةٌ من عمودٍ واحد تُكتب في خلايا القياس", () => {
    const p = planPaste(fd, firstInput, "2105\n2131\n2180");
    expect(p.writes.length).toBeGreaterThan(0);
    expect(p.writes[0]).toEqual({ addr: addrOf(firstInput), value: 2105 });
    expect(p.rejectedNotNumber).toEqual([]);
  });

  /*
   * ‏هذه هي الحالة التي **لا يجوز** أن تمرّ صامتة: كتلةٌ تصل عمودًا محسوبًا. لو أُسقطت
   * ‏بلا بلاغ لَظنّ الفنّيُّ أنّ الأرقام دخلت — وهو أسوأ من رفضٍ صريح.
   */
  it("‏ما يقع على خليّةٍ محسوبة يُرفَض ويُسمّى بعنوانه", () => {
    const computed = (() => {
      for (const r of fd.rows) {
        if (r.kind !== "data") continue;
        for (const c of r.cells) if (c?.kind === "formula") return { row: r.row, col: c.col };
      }
      throw new Error("لا خليّة محسوبة");
    })();
    const p = planPaste(fd, computed, "99");
    expect(p.writes).toEqual([]);
    expect(p.rejectedComputed).toEqual([addrOf(computed)]);
    expect(describePaste(p)).toMatch(addrOf(computed));
  });

  it("‏والأرقامُ العربية والفاصلة العشرية العربية تُقبل", () => {
    const p = planPaste(fd, firstInput, "١٫٦٧");
    expect(p.writes[0].value).toBe(1.67);
  });

  /*
   * ‏نصٌّ ليس رقمًا لا يصير صفرًا — الصفرُ الصامت هو عينُ العطب الذي رفع نسبةَ دكٍّ راسبة.
   */
  it("‏ونصٌّ ليس رقمًا يُرفَض ولا يصير صفرًا", () => {
    const p = planPaste(fd, firstInput, "BASECOURSE");
    expect(p.writes).toEqual([]);
    expect(p.rejectedNotNumber).toEqual([addrOf(firstInput)]);
  });

  it("‏وخليّةٌ فارغة تمسح القيمة ولا تُتخطّى", () => {
    const p = planPaste(fd, firstInput, "   ");
    expect(p.writes).toEqual([{ addr: addrOf(firstInput), value: null }]);
  });

  it("‏وكتلةٌ أطول من الورقة تُعدّ خارجَها ولا تُلقي", () => {
    const p = planPaste(fd, firstInput, Array(500).fill("1").join("\n"));
    expect(p.rejectedOutside).toBeGreaterThan(0);
    expect(describePaste(p)).toMatch(/خارج الورقة/);
  });

  it("‏ولا رسالةَ حين لُصق كلُّ شيء", () => {
    expect(describePaste(planPaste(fd, firstInput, "2105"))).toBeNull();
  });
});

describe("النسخ", () => {
  it("‏المدى يعود TSV يفهمه إكسل، وقيمُه هي المعروضة", () => {
    const b = sheetBounds(fd);
    const box = { r0: b.r0, r1: b.r0, c0: b.c0, c1: b.c1 };
    const rows = copyBox(fd, box);
    expect(rows).toHaveLength(1);
    expect(toClipboardGrid(rows).split("\t").length).toBe(b.c1 - b.c0 + 1);
  });
});

/*
 * ‏وحارسٌ يمشي على **كلّ** الأوراق لا على واحدة: قاعدةُ «المحسوبةُ لا تُكتب» تُختبر عادةً
 * ‏على الورقة التي بُنيت عليها، فتمرّ. والخطرُ في الأخرى — وقرصُ التحميل شاهد: خانتا
 * `p` ‏و`s` فيه مبنيّتان من `result.summary.curve` أي **مخرجاتٌ محسوبة**، ولو كُتبتا
 * ‏لَصار ناتجٌ مشتقٌّ «قياسًا» في سجلٍّ معتمَد.
 */
describe("كلُّ الأوراق — لصقةٌ تغطّي الورقة كلَّها لا تكتب خليّةً محسوبة", () => {
  const keys = [...new Set(FORMULA_CASES.map((c) => c.testKey))];

  it.each(keys)("%s", (key) => {
    const s = sheetOf(key);
    const b = sheetBounds(s);
    const rows = s.rows.filter((r) => r.kind === "data").map((r) => r.row);
    if (!rows.length) return;

    // ‏كتلةٌ بحجم الورقة كلِّها تُلصق من أعلى يمينها — أعنفُ لصقةٍ ممكنة.
    const wide = Array.from({ length: rows.length }, () =>
      Array.from({ length: b.c1 - b.c0 + 1 }, () => "1").join("\t"),
    ).join("\n");
    const p = planPaste(s, { row: rows[0], col: b.c0 }, wide);

    for (const w of p.writes) {
      expect(isWritable(s, parseAddr(w.addr)), `${key} — كُتب في ${w.addr}`).toBe(true);
    }
    // ‏وما رُفض يُقال: لصقةٌ بهذا الحجم تصيب محسوباتٍ حتمًا، فصمتٌ هنا يعني ابتلاعًا.
    if (p.rejectedComputed.length) expect(describePaste(p)).toMatch(/محسوبة/);
  });
});

/*
 * ‏**جردُ ما يُحرَّر ولا يُحفَظ — مثبَّتٌ بالاسم لا مُخمَّن.**
 *
 * ‏هذه هي الخانات التي تبدو قابلةً للتحرير وليست قياسًا: مشتقّاتٌ أو ثوابتُ معيارٍ أو
 * ‏قيمٌ لها افتراض. وكانت **غير مرئيّة** حتى صار لكلّ صفٍّ `src` مصرَّح. وتثبيتُ الجرد
 * ‏يجعل أيَّ صفٍّ جديدٍ بلا مصدر **يُسقط الفحص** بدل أن يمرّ صامتًا إلى مسار الحفظ.
 */
describe("ما يُحرَّر ولا يُحفَظ — جردٌ مثبَّت", () => {
  const EXPECTED: Record<string, string[]> = {
    // ‏`p` و`s` من `result.summary.curve` — مخرجاتٌ محسوبة ومقرَّبة لا قراءات مراحل.
    plate_load: ["p", "s"],
    // ‏ثابتا المعيار (‏6.894757 · 10.342136 MPa)، والمساحةُ والصفرُ لهما افتراض،
    // ‏و`pen`/`load` مصفوفتُهما مُرشَّحة فرقمُ العمود ≠ فهرسُ العنصر في الخام.
    cbr: ["area", "load", "pen", "std01", "std02", "zero"],
  };

  const keys = [...new Set(FORMULA_CASES.map((c) => c.testKey))];
  it.each(keys)("%s", (key) => {
    const s = sheetOf(key);
    const rowOf = new Map<string, string>();
    for (const r of s.rows) {
      if (r.kind !== "data") continue;
      for (const c of r.cells) if (c) rowOf.set(c.addr, r.name);
    }
    const names = [...new Set(editableNotSavable(s).map((a) => rowOf.get(a)!))].sort();
    expect(names, `${key}: خانات تُحرَّر ولا تُحفَظ`).toEqual(EXPECTED[key] ?? []);
  });
});

function parseAddr(addr: string) {
  const m = /^([A-Z]+)(\d+)$/.exec(addr)!;
  return {
    row: Number(m[2]),
    col: m[1].split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0),
  };
}
