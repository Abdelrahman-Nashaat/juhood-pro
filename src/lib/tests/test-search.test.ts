import { describe, expect, it } from "vitest";
import { buildSearchFilter, SEARCH_ID_CAP } from "./test-search";

const ids = (n: number, prefix = "a") =>
  Array.from({ length: n }, (_, i) => `${prefix}-${String(i).padStart(6, "0")}`);

describe("buildSearchFilter — سقفٌ مقيس ويُقال حين يُبلَغ", () => {
  it("لا مُعرِّفات ⇒ صفر نتائج، لا القائمة كاملة", () => {
    const r = buildSearchFilter({ samples: [], boreholes: [], requests: [] });
    expect(r.matchless).toBe(true);
    expect(r.filter).toBeNull();
  });

  it("كل تعليقٍ له شرطه، والتعليقات الفارغة لا تُضيف شرطًا فارغًا", () => {
    const r = buildSearchFilter({ samples: ["s1"], boreholes: [], requests: ["r1", "r2"] });
    expect(r.filter).toBe("sample_id.in.(s1),request_id.in.(r1,r2)");
    expect(r.matchless).toBe(false);
    expect(r.truncated).toBe(false);
  });

  it("المُعرَّف المكرَّر لا يُكرَّر — الجسّة تصل من مسارين (رمزها ومشروعها)", () => {
    const r = buildSearchFilter({ samples: [], boreholes: ["b1", "b1", "b2"], requests: [] });
    expect(r.filter).toBe("borehole_id.in.(b1,b2)");
  });

  it("عند السقف بالضبط لا يُقتطع ولا يُنذَر", () => {
    const r = buildSearchFilter({ samples: [], boreholes: ids(SEARCH_ID_CAP), requests: [] });
    expect(r.truncated).toBe(false);
    expect(r.filter?.split(",").length).toBe(SEARCH_ID_CAP);
  });

  /*
   * ‏قِيس على القاعدة أنّ ١٤٠ مُعرِّفًا لكل شرط تُفشل الطلب (١٥٫٦ ك حرفًا) وأن ٣٠٠ تردّ
   * ‏`Bad Request` و١٢٠٠ تردّ `414`. فالاقتطاع ضرورة لا اختيار — لكنّه يُقال.
   */
  it("فوق السقف يُقتطع **ويُعلَن** — لا نتيجة ناقصة تُقرأ كاملة", () => {
    const r = buildSearchFilter({ samples: [], boreholes: ids(SEARCH_ID_CAP + 1), requests: [] });
    expect(r.truncated).toBe(true);
    expect(r.filter?.split(",").length).toBe(SEARCH_ID_CAP);
  });

  it("الاقتطاع في أيّ تعليقٍ كان يُعلن عن نفسه", () => {
    const r = buildSearchFilter({
      samples: ids(1, "s"),
      boreholes: ids(2, "b"),
      requests: ids(SEARCH_ID_CAP + 5, "r"),
    });
    expect(r.truncated).toBe(true);
  });

  it("السقف يبقى دون الحدّ المقيس للفشل (١٤٠ لكل شرط)", () => {
    expect(SEARCH_ID_CAP).toBeLessThan(140);
  });
});
