import { describe, it, expect } from "vitest";
import { TEST_REFERENCES, WITHDRAWN_CODES, autoReferences, baseCode, referencesFor } from "./references";
import { TEST_REGISTRY, BUILT_TEST_KEYS } from "@/lib/tests/registry";

/**
 * ‏السجلُّ الببليوغرافيّ يُطبع على ورقةٍ تُسلَّم للعميل، فما فيه يُقاس لا يُترك للنيّة.
 * ‏وأهمُّ حالةٍ هنا هي **الانحدار**: القائمة قبل هذا السجلّ كانت تطبع «ASTM D698» ثلاث
 * ‏مرّات لأنها تُبنى من نصوص المعادلات ومن المواصفة المسجَّلة معًا.
 */
describe("سجلّ الأكواد المرجعية", () => {
  it("لكل وحدة فحصٍ مبنيّة مراجعُها، وخمسةٌ على الأقلّ (طلب المالك ~٦)", () => {
    for (const k of BUILT_TEST_KEYS) {
      const refs = referencesFor(k);
      expect(refs.length, `${k}: عدد المراجع`).toBeGreaterThanOrEqual(5);
    }
  });

  it("لا رمزَ مكرَّرًا داخل الوحدة الواحدة، ولا وصفَ فارغًا", () => {
    for (const [k, refs] of Object.entries(TEST_REFERENCES)) {
      const bases = refs.map((r) => baseCode(r.code));
      expect(new Set(bases).size, `${k}: أُسسٌ مكرَّرة ⇒ ${bases.join(" | ")}`).toBe(bases.length);
      for (const r of refs) {
        expect(r.titleAr.trim(), `${k}/${r.code}: وصفٌ فارغ`).not.toBe("");
        expect(r.roleAr.trim(), `${k}/${r.code}: دورٌ فارغ`).not.toBe("");
      }
    }
  });

  it("كل وحدة تُعلن طريقةَ فحصها، ولا تُذكر مواصفةٌ مسحوبة", () => {
    for (const [k, refs] of Object.entries(TEST_REFERENCES)) {
      expect(refs.some((r) => r.roleAr.startsWith("طريقة الفحص")), `${k}: لا مرجعَ بدور «طريقة الفحص»`).toBe(true);
      for (const r of refs) {
        for (const w of WITHDRAWN_CODES) {
          expect(r.code.includes(w), `${k}: مواصفة مسحوبة ${w}`).toBe(false);
        }
      }
    }
  });

  /**
   * ‏تكاملٌ مع سجلّ الوحدات: مواصفةُ الوحدة الافتراضية لا بدّ أن تكون **مذكورةً** في
   * ‏مراجعها. وحدةٌ تُجري «ASTM D6913» ولا يذكره سجلُّ مراجعها ⇒ ورقةٌ تُخفي مواصفتها.
   */
  it("المواصفةُ الافتراضية لكلّ وحدة مذكورةٌ في مراجعها", () => {
    for (const k of BUILT_TEST_KEYS) {
      const def = TEST_REGISTRY[k];
      if (!def) continue;
      const want = baseCode(def.defaultStandard);
      const have = referencesFor(k).map((r) => baseCode(r.code));
      const covered = have.some((h) => h === want || h.split(" / ").includes(want.replace(/^ASTM /, "ASTM ")) || want.startsWith(h));
      expect(covered, `${k}: «${def.defaultStandard}» غير مذكور — الموجود ${have.join(" | ")}`).toBe(true);
    }
  });

  it("انحدار: المواصفة المسجَّلة بلاحقة الطريقة لا تُنتج سطرًا ثانيًا للمعيار نفسه", () => {
    const list = autoReferences(["proctor"], ["ASTM D698 (A)"]);
    const d698 = list.filter((r) => baseCode(r.code) === "ASTM D698");
    expect(d698.length, `تكرّر ⇒ ${list.map((r) => r.code).join(" | ")}`).toBe(1);
    // ‏والوصفُ باقٍ: السطرُ يقول ماذا يحكم لا رمزًا عاريًا.
    expect(d698[0].titleAr).toContain("الدمك");
  });

  it("مواصفةٌ كتبها المختبر بيده ولا يعرفها السجلّ تبقى — ولا يُخترع لها وصف", () => {
    const list = autoReferences(["moisture"], ["BS 1377-2:2022"]);
    const extra = list.find((r) => r.code === "BS 1377-2:2022");
    expect(extra, "المواصفة المطبَّقة سقطت من القائمة").toBeTruthy();
    expect(extra!.titleAr).toBe("");
    expect(extra!.roleAr).toBe("المواصفة المطبَّقة");
  });

  it("تقريرٌ بعدّة فحوص يوحّد المشترك بلا تكرار", () => {
    const list = autoReferences(["proctor", "field_density", "moisture"], []);
    const bases = list.map((r) => baseCode(r.code));
    expect(new Set(bases).size).toBe(bases.length);
    // ‏ASTM D2216 مشتركٌ بين الثلاثة ⇒ سطرٌ واحد.
    expect(bases.filter((b) => b === "ASTM D2216").length).toBe(1);
  });
});
