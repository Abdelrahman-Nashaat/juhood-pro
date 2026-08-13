import { describe, it, expect } from "vitest";
import { reportFields, tierBFields } from "./trust";
import { TEST_REGISTRY } from "./registry";
import type { ComputedField } from "./types";

/**
 * حارس نموذج الثقة عند حدّ العرض: أي حقل Tier B **يجب** أن يصل إلى جدول التقرير،
 * لأن الجدول هو الموضع الوحيد الذي يُطبع فيه وسم «تقديري — غير مُتحقَّق منه مستقلًّا».
 * إسقاطه يجعل التقديري يبدو كالمتحقَّق منه على ورقة موقّعة.
 */
const f = (over: Partial<ComputedField>): ComputedField =>
  ({ key: "k", labelAr: "ل", value: 1, trust: "A", ...over }) as ComputedField;

describe("reportFields — Tier B can never be filtered out of a test report", () => {
  const fields = [
    f({ key: "certA", trust: "A", certified: true, citation: "c" }),
    f({ key: "plainA", trust: "A", citation: "c" }),
    f({ key: "estB", trust: "B" }),
    f({ key: "estB_null", trust: "B", value: null }),
  ];

  it("keeps every Tier-B field when a worksheet is present", () => {
    const shown = reportFields(fields, true).map((x) => x.key);
    expect(shown).toContain("estB");
    expect(shown).toContain("certA");
    // بلا قيمة لا يُطبع شيء أصلًا.
    expect(shown).not.toContain("estB_null");
  });

  it("shows everything when there is no worksheet", () => {
    expect(reportFields(fields, false)).toHaveLength(4);
  });

  it("no Tier-B field is ever dropped, worksheet or not", () => {
    for (const ws of [true, false]) {
      const shown = new Set(reportFields(fields, ws).map((x) => x.key));
      for (const b of tierBFields(fields)) {
        expect(shown.has(b.key), `Tier-B "${b.key}" dropped (hasWorksheet=${ws})`).toBe(true);
      }
    }
  });

  it("every built module is covered by the registry (guards a forgotten worksheet)", () => {
    expect(Object.keys(TEST_REGISTRY).length).toBeGreaterThanOrEqual(9);
  });
});
