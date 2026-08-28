import { describe, it, expect } from "vitest";
import { classifyUSCS, classifyAASHTO, aLine } from "./index";

describe("AASHTO classification (M145) — known answers", () => {
  it("A-7-6(20): F=65, LL=60, PI=32 → GI=20", () => {
    const r = classifyAASHTO({ fines: 65, gravel: 0, sand: 35, ll: 60, pi: 32 });
    expect(r?.groupIndex).toBe(20);
    expect(r?.group).toBe("A-7-6(20)");
  });

  it("A-2-6(0): granular F=20, LL=30, PI=15 → partial-PI GI rounds to 0", () => {
    const r = classifyAASHTO({ fines: 20, gravel: 30, sand: 50, ll: 30, pi: 15, p10: 80, p40: 60 });
    expect(r?.group).toBe("A-2-6(0)");
    expect(r?.groupIndex).toBe(0);
  });

  it("A-7-5 when PI ≤ LL−30", () => {
    const r = classifyAASHTO({ fines: 70, gravel: 0, sand: 30, ll: 60, pi: 25 }); // 25 ≤ 30
    expect(r?.group.startsWith("A-7-5")).toBe(true);
  });
});

describe("USCS classification (ASTM D2487) — known answers", () => {
  it("GW 'with sand': gravel=70, sand=27, fines=3, Cu=15, Cc=2.0", () => {
    const r = classifyUSCS({ fines: 3, gravel: 70, sand: 27, cu: 15, cc: 2.0 });
    expect(r?.symbol).toBe("GW");
    expect(r?.nameAr).toContain("رمل"); // "with sand"
  });

  it("GP when clean gravel is poorly graded", () => {
    const r = classifyUSCS({ fines: 2, gravel: 80, sand: 18, cu: 3, cc: 0.8 });
    expect(r?.symbol).toBe("GP");
  });

  it("SC: sandy soil with clayey fines (F=30, LL=30, PI=15)", () => {
    const r = classifyUSCS({ fines: 30, gravel: 10, sand: 60, cu: 8, cc: 1.5, ll: 30, pi: 15 });
    expect(r?.symbol).toBe("SC");
  });

  it("SP-SM dual symbol (5–12% fines, poorly graded sand, non-plastic fines)", () => {
    const r = classifyUSCS({ fines: 10, gravel: 5, sand: 85, cu: 4, cc: 1.5, ll: 0, pi: 0 });
    expect(r?.symbol).toBe("SP-SM");
  });

  it("CL: fine-grained, LL=35, PI=13 plots above A-line", () => {
    expect(13).toBeGreaterThan(aLine(35)); // 10.95
    const r = classifyUSCS({ fines: 80, gravel: 0, sand: 20, ll: 35, pi: 13 });
    expect(r?.symbol).toBe("CL");
  });

  it("ML: fine-grained, PI < 4", () => {
    const r = classifyUSCS({ fines: 70, gravel: 0, sand: 30, ll: 30, pi: 3 });
    expect(r?.symbol).toBe("ML");
  });

  it("CH: fine-grained, LL=55, PI=30 above A-line", () => {
    const r = classifyUSCS({ fines: 75, gravel: 0, sand: 25, ll: 55, pi: 30 });
    expect(r?.symbol).toBe("CH");
  });

  it("clean coarse soil WITHOUT Cu/Cc is indeterminate (null), never a guessed 'P'", () => {
    expect(classifyUSCS({ fines: 4, gravel: 6, sand: 90 })).toBeNull();
    expect(classifyUSCS({ fines: 3, gravel: 70, sand: 27 })).toBeNull();
  });

  it("5–12% fines dual symbol WITHOUT Cu/Cc is indeterminate (null)", () => {
    expect(classifyUSCS({ fines: 10, gravel: 5, sand: 85, ll: 0, pi: 0 })).toBeNull();
  });

  it("coarse soil with >12% fines classifies without Cu/Cc (SC path unaffected)", () => {
    const r = classifyUSCS({ fines: 30, gravel: 10, sand: 60, ll: 30, pi: 15 });
    expect(r?.symbol).toBe("SC");
  });
});

/*
 * ‏**الاسمُ يُطبَع على ورقةِ العميل — فترتيبُ كلماته نتيجةٌ لا زينة.**
 *
 * ‏كان يُبنى بإلصاق «رملي » أمام الاسم، فيخرج «رملي طين منخفض اللدونة» —
 * ‏ترجمةٌ حرفيّة لـ`Sandy lean clay` بترتيبِ الإنجليزيّة، تُقرَأ ركيكةً على من
 * ‏يقرأ التقرير. والعربيّة تؤخّر النعت: «طين رملي منخفض اللدونة».
 */
describe("اسمُ التربة العربيّ — النعت بعد منعوته", () => {
  it("CL + رمل ≥ ٭٣٠: «طين رملي منخفض اللدونة»", () => {
    const r = classifyUSCS({ fines: 65, gravel: 5, sand: 30, ll: 35, pi: 13 });
    expect(r?.symbol).toBe("CL");
    expect(r?.nameAr).toBe("طين رملي منخفض اللدونة");
  });

  it("CH + حصى ≥ ٭٣٠: «طين حصوي عالي اللدونة»", () => {
    const r = classifyUSCS({ fines: 60, gravel: 30, sand: 10, ll: 55, pi: 30 });
    expect(r?.symbol).toBe("CH");
    expect(r?.nameAr).toBe("طين حصوي عالي اللدونة");
  });

  it("ML بلا وصفة يبقى كلمةً واحدة، ومع الرمل يصير «طَمي رملي»", () => {
    expect(classifyUSCS({ fines: 90, gravel: 0, sand: 10, ll: 30, pi: 3 })?.nameAr).toBe("طَمي");
    expect(classifyUSCS({ fines: 65, gravel: 5, sand: 30, ll: 30, pi: 3 })?.nameAr).toBe("طَمي رملي");
  });

  it("بين ٭١٥ و٭٣٠ تبقى صيغةُ «مع رمل» في آخره — وهي عربيّةٌ سليمة", () => {
    const r = classifyUSCS({ fines: 80, gravel: 0, sand: 20, ll: 35, pi: 13 });
    expect(r?.nameAr).toBe("طين منخفض اللدونة مع رمل");
  });

  it("لا يبدأ اسمٌ بـ«رملي» أو «حصوي» أبدًا", () => {
    for (const g of [[65, 5, 30], [60, 30, 10], [55, 20, 25], [51, 0, 49]]) {
      for (const [ll, pi] of [[35, 13], [55, 30], [30, 3], [45, 6]]) {
        const nameAr = classifyUSCS({ fines: g[0], gravel: g[1], sand: g[2], ll, pi })?.nameAr;
        if (!nameAr) continue;
        expect(nameAr.startsWith("رملي ") || nameAr.startsWith("حصوي "), nameAr).toBe(false);
      }
    }
  });
});
