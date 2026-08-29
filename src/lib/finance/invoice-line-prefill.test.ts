import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { prefillRows, EMPTY_ROW } from "./invoice-line-prefill";

describe("تعبئةُ بنود الفاتورة — الفراغ لا الصفر", () => {
  it("‏بلا بنود: صفٌّ فارغ واحد، وسعرُه فراغ", () => {
    expect(prefillRows(undefined)).toEqual([{ ...EMPTY_ROW }]);
    expect(prefillRows([])).toEqual([{ ...EMPTY_ROW }]);
    expect(EMPTY_ROW.unit_price).toBe("");
  });

  it("‏سعرٌ غائب يصل فراغًا — لا «0»", () => {
    const [row] = prefillRows([{ description: "كثافة حقلية", quantity: 1, vat_rate: 15 }]);
    expect(row.unit_price).toBe("");
    expect(row.quantity).toBe("1");
    expect(row.vat_rate).toBe("15");
  });

  /*
   * ‏صفرٌ **مقصود** يبقى صفرًا: خدمةٌ مجّانية أو بندٌ صفريّ الضريبة قرارٌ يقوله
   * ‏المحاسب. الممنوعُ أن يقوله النظامُ نيابةً عنه.
   */
  it("‏صفرٌ مُمرَّرٌ صراحةً يبقى صفرًا — القرارُ للمحاسب لا للنظام", () => {
    const [row] = prefillRows([{ description: "بند", quantity: 1, unit_price: 0, vat_rate: 0 }]);
    expect(row.unit_price).toBe("0");
    expect(row.vat_rate).toBe("0");
  });

  it("‏سعرٌ معروف يُنقل كما هو — وضعُ التعديل يعتمد عليه", () => {
    const [row] = prefillRows([{ description: "بند", quantity: 2, unit_price: 350.5, vat_rate: 15 }]);
    expect(row).toEqual({ description: "بند", test_key: undefined, quantity: "2", unit_price: "350.5", vat_rate: "15" });
  });

  /*
   * ‏والحارسُ على المصدر: صفحةُ الطلب لا تعرف أسعارًا (لا كتالوج أسعار في النظام)،
   * ‏فأيُّ سعرٍ تكتبه هناك قيمةٌ مختلَقة. مُنعت الصيغةُ نفسُها من العودة.
   *
   * ‏والتعليقاتُ تُنزَع أوّلًا: شرحُ العيب ليس العيب، والتعليقُ هناك يسمّي الحقلَ
   * ‏نفسَه — وإنذارٌ كاذبٌ يُطفئ الفحص.
   */
  it("‏صفحةُ الطلب لا تُمرّر سعرًا إطلاقًا", () => {
    const src = readFileSync("src/app/(app)/requests/[id]/page.tsx", "utf8");
    const block = stripComments(
      src.slice(src.indexOf("const billItems"), src.indexOf("const alreadyInvoiced"))
    );
    expect(block.length).toBeGreaterThan(50);
    expect(block).not.toMatch(/unit_price/);
  });
});

/** ‏نزعُ تعليقات TS — بلا محرِّك تعبير نمطيّ، فالمسحُ حرفٌ حرفًا لا يُخطئ في الهروب. */
function stripComments(src: string): string {
  let out = "";
  for (let i = 0; i < src.length; i += 1) {
    if (src.startsWith("/*", i)) {
      const end = src.indexOf("*/", i + 2);
      i = end === -1 ? src.length : end + 1;
      out += " ";
    } else if (src.startsWith("//", i)) {
      const end = src.indexOf("\n", i + 2);
      i = end === -1 ? src.length : end;
      out += " ";
    } else {
      out += src[i];
    }
  }
  return out;
}
