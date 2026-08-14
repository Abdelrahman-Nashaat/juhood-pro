import { describe, it, expect } from "vitest";
import {
  LABEL_PRESETS,
  PAGE_WIDTH_MM,
  PAGE_HEIGHT_MM,
  findPreset,
  labelsPerSheet,
  slotAt,
  paginate,
} from "./presets";

/**
 * What these can and cannot prove.
 *
 * **Cannot:** that a printed label lines up with a die-cut. That takes one real sheet
 * through the real printer — stated in the UI, not hidden behind a green test.
 *
 * **Can:** that a slot never falls off the page and that two slots never overlap. Those
 * are the mistakes that ruin an entire sheet at once, and they are pure arithmetic, so a
 * typo in a margin is caught here rather than on paper.
 */
describe("قوالب ورق الملصقات — الهندسة", () => {
  for (const p of LABEL_PRESETS) {
    describe(p.id, () => {
      it("كل ملصق داخل حدود ورقة A4", () => {
        for (let i = 0; i < labelsPerSheet(p); i++) {
          const s = slotAt(p, i);
          expect(s.left, `${p.id}#${i} يخرج من يسار الصفحة`).toBeGreaterThanOrEqual(0);
          expect(s.top, `${p.id}#${i} يخرج من أعلى الصفحة`).toBeGreaterThanOrEqual(0);
          expect(s.left + s.width, `${p.id}#${i} يتجاوز عرض A4`).toBeLessThanOrEqual(PAGE_WIDTH_MM + 0.001);
          expect(s.top + s.height, `${p.id}#${i} يتجاوز ارتفاع A4`).toBeLessThanOrEqual(PAGE_HEIGHT_MM + 0.001);
        }
      });

      it("لا تداخل بين أي ملصقَين", () => {
        const slots = Array.from({ length: labelsPerSheet(p) }, (_, i) => slotAt(p, i));
        for (let a = 0; a < slots.length; a++) {
          for (let b = a + 1; b < slots.length; b++) {
            const A = slots[a], B = slots[b];
            const overlap =
              A.left < B.left + B.width - 0.001 &&
              B.left < A.left + A.width - 0.001 &&
              A.top < B.top + B.height - 0.001 &&
              B.top < A.top + A.height - 0.001;
            expect(overlap, `${p.id}: الملصقان ${a} و${b} متداخلان`).toBe(false);
          }
        }
      });

      it("الشبكة تملأ الصفوف والأعمدة المعلنة", () => {
        const last = slotAt(p, labelsPerSheet(p) - 1);
        expect(last.left).toBeCloseTo(p.marginLeft + (p.columns - 1) * (p.labelWidth + p.gapX), 5);
        expect(last.top).toBeCloseTo(p.marginTop + (p.rows - 1) * (p.labelHeight + p.gapY), 5);
      });
    });
  }

  it("يوجد خيار ورق عادي — أكياس التربة المبلّلة لا يثبت عليها اللاصق", () => {
    expect(LABEL_PRESETS.some((p) => p.media === "plain")).toBe(true);
    expect(LABEL_PRESETS.some((p) => p.media === "adhesive")).toBe(true);
  });

  it("قالب مجهول يسقط إلى الافتراضي بدل أن يرمي استثناءً", () => {
    expect(findPreset("لا-يوجد").id).toBe(LABEL_PRESETS[0].id);
    expect(findPreset(undefined).id).toBe(LABEL_PRESETS[0].id);
    expect(findPreset("avery-l7165").id).toBe("avery-l7165");
  });

  it("التقسيم إلى ورقات لا يفقد ملصقًا ولا يُنتج ورقة فارغة", () => {
    const p = findPreset("avery-l7160"); // ٢١ لكل ورقة
    const items = Array.from({ length: 44 }, (_, i) => i);
    const sheets = paginate(items, p);
    expect(sheets).toHaveLength(3);
    expect(sheets[0]).toHaveLength(21);
    expect(sheets[2]).toHaveLength(2);
    expect(sheets.flat()).toEqual(items);
    expect(paginate([], p)).toEqual([]);
  });
});
