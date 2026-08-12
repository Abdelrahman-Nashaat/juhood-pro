import { describe, it, expect } from "vitest";
import { newBlock, type Block } from "./blocks";
import { evaluateGeotechChecklist, checklistScore, GEOTECH_CHECKLIST } from "./geotech-checklist";

const byId = (rs: ReturnType<typeof evaluateGeotechChecklist>, id: string) => rs.find((r) => r.id === id)!;

/** مستند Tiptap بسيط بفقرة نصّية. */
function para(text: string) {
  return { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] };
}

describe("قائمة اكتمال التقرير الجيوتقني (SBC 303-AR-2024 §2.6)", () => {
  it("تقرير فارغ ⇒ لا عنصر مرصود، والعدد الكلي ١٦ بندًا", () => {
    const rs = evaluateGeotechChecklist([]);
    expect(rs).toHaveLength(GEOTECH_CHECKLIST.length);
    expect(checklistScore(rs)).toEqual({ present: 0, total: 16 });
    expect(rs.every((r) => r.evidenceAr === null)).toBe(true);
  });

  it("سجلّ الجسّة يُثبت سجل العينات ومنسوب المياه — كلٌّ بشرطه", () => {
    const noWater = newBlock("borehole_log", { strata: [{ fromM: 0, toM: 2, descriptionAr: "رمل" }], waterTableM: null }) as Block;
    let rs = evaluateGeotechChecklist([noWater]);
    expect(byId(rs, "sample_log").present).toBe(true);
    expect(byId(rs, "sample_log").evidenceAr).toBe("سجلّ الجسّة");
    // منسوب المياه لم يُدخل ⇒ لا يُعدّ مرصودًا لمجرّد وجود كتلة الجسّة
    expect(byId(rs, "water_table").present).toBe(false);

    const withWater = newBlock("borehole_log", { strata: [{ fromM: 0, toM: 2, descriptionAr: "رمل" }], waterTableM: 3.2 }) as Block;
    rs = evaluateGeotechChecklist([withWater]);
    expect(byId(rs, "water_table").present).toBe(true);
  });

  it("الهبوط لا يُعدّ مرصودًا بمجرّد وجود كتلة التوصيات — يلزم قيمته أو ذكره", () => {
    const empty = newBlock("bearing_foundation", { presumptive: { bearingKpa: 120 } }) as Block;
    const rs = evaluateGeotechChecklist([empty]);
    expect(byId(rs, "foundation_reco").present).toBe(true); // قدرة التحمّل مُدخلة
    expect(byId(rs, "settlement").present).toBe(false);     // الهبوط لا

    const withS = newBlock("bearing_foundation", { presumptive: { bearingKpa: 120, settlementMm: 25 } }) as Block;
    expect(byId(evaluateGeotechChecklist([withS]), "settlement").present).toBe(true);
  });

  it("النصّ الحر يُرصد به ما لا تقابله كتلة (المناخ، التضاريس، الجيولوجيا، الردم، النفايات)", () => {
    const rich = newBlock("richtext", {
      doc: para("يقع الموقع في الدمام. الظروف المناخية حارّة جافة، والتضاريس شبه مستوية، والجيولوجيا رواسب بحرية. مواد الحفر صالحة لإعادة الردم، ويوصى بمواقع الطمر البلدية لرمي النفايات."),
    }) as Block;
    const rs = evaluateGeotechChecklist([rich]);
    for (const id of ["climate", "topography", "geology", "excavation_fill", "disposal"]) {
      expect(byId(rs, id).present, id).toBe(true);
      expect(byId(rs, id).evidenceAr).toBe("نصّ التقرير");
    }
  });

  it("يقرأ النصّ داخل الاستنتاج وكتلة التوصيات وأوصاف الطبقات أيضًا", () => {
    const concl = newBlock("conclusion", { doc: para("يوصى بالأساسات العميقة (الخوازيق) لهذا الموقع.") }) as Block;
    expect(byId(evaluateGeotechChecklist([concl]), "deep_foundations").present).toBe(true);

    const strata = newBlock("borehole_log", {
      strata: [{ fromM: 0, toM: 1.5, descriptionAr: "قشرة سبخة سطحية" }],
    }) as Block;
    expect(byId(evaluateGeotechChecklist([strata]), "problem_soils").present).toBe(true);
  });

  it("كتلة الاختبارات تُثبت سجلات الاختبارات، والصورة تُثبت الخرائط", () => {
    const rs = evaluateGeotechChecklist([
      newBlock("test_results", { test_id: "0f9c1d2e-3a4b-4c5d-8e6f-7a8b9c0d1e2f" }) as Block,
      newBlock("image", { path: "x.png" }) as Block,
    ]);
    expect(byId(rs, "test_records").present).toBe(true);
    expect(byId(rs, "site_map").present).toBe(true);
    expect(byId(rs, "borehole_map").present).toBe(true);
  });

  it("«مرصود» يعني وجود ما يقابله فقط — لا حكم على كفايته", () => {
    // فقرة تذكر «الهبوط» بلا أي رقم: تُرصد، لأن الأداة تحريرية لا رقابية.
    const rs = evaluateGeotechChecklist([newBlock("richtext", { doc: para("سيُدرس الهبوط لاحقًا.") }) as Block]);
    expect(byId(rs, "settlement").present).toBe(true);
    expect(byId(rs, "settlement").evidenceAr).toBe("نصّ التقرير");
  });
});
