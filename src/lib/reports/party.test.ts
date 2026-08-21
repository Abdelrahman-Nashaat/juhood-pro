import { describe, expect, it } from "vitest";
import { pickReportParty } from "./party";

describe("pickReportParty — طرف التقرير يُشتقّ من اختباراته لا من عمودٍ قديم", () => {
  it("لا اختبار مربوطًا بعميل ⇒ لا طرف، ولا يُختلق واحد", () => {
    const r = pickReportParty([{ client_id: null, project_id: null }]);
    expect(r).toEqual({ ok: true, clientId: null, projectId: null });
  });

  it("عميلٌ واحد عبر عدّة اختبارات ⇒ هو الطرف", () => {
    const r = pickReportParty([
      { client_id: "c1", project_id: "p1" },
      { client_id: "c1", project_id: "p1" },
      { client_id: null, project_id: null },
    ]);
    expect(r).toEqual({ ok: true, clientId: "c1", projectId: "p1" });
  });

  /*
   * ‏تقريرٌ يجمع اختبارات عميلين ثم يَشهد لأحدهما وثيقةٌ تكذب — والاختيار الصامت أسوأ من
   * ‏الرفض، لأنه يُنتج شهادةً تبدو تامّة وتنسب عمل عميلٍ إلى آخر.
   */
  it("عميلان ⇒ رفضٌ صريح لا اختيارُ أوّلهما", () => {
    const r = pickReportParty([
      { client_id: "c1", project_id: "p1" },
      { client_id: "c2", project_id: "p2" },
    ]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.clients.sort()).toEqual(["c1", "c2"]);
  });

  it("مشروعان لعميلٍ واحد: دراسةٌ قد تمتدّ عبر مشروعين بحقّ ⇒ العميل يبقى والمشروع يُترك", () => {
    const r = pickReportParty([
      { client_id: "c1", project_id: "p1" },
      { client_id: "c1", project_id: "p2" },
    ]);
    expect(r).toEqual({ ok: true, clientId: "c1", projectId: null });
  });

  it("قائمة فارغة لا تُسقط الدالّة", () => {
    expect(pickReportParty([])).toEqual({ ok: true, clientId: null, projectId: null });
  });
});
