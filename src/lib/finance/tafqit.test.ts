import { describe, it, expect } from "vitest";
import { tafqitSAR } from "./tafqit";

describe("tafqitSAR (Arabic amount in words, with tamyiz agreement)", () => {
  it("singular / dual riyals", () => {
    expect(tafqitSAR(0)).toBe("فقط صفر ريال سعودي لا غير");
    expect(tafqitSAR(1)).toBe("فقط ريال سعودي واحد لا غير");
    expect(tafqitSAR(2)).toBe("فقط ريالان سعوديان لا غير");
    expect(tafqitSAR(101)).toBe("فقط مئة وريال سعودي واحد لا غير");
    expect(tafqitSAR(102)).toBe("فقط مئة وريالان سعوديان لا غير");
  });

  it("3–10 → plural, 11–99 → accusative singular", () => {
    expect(tafqitSAR(3)).toBe("فقط ثلاثة ريالات سعودية لا غير");
    expect(tafqitSAR(10)).toBe("فقط عشرة ريالات سعودية لا غير");
    expect(tafqitSAR(15)).toBe("فقط خمسة عشر ريالًا سعوديًّا لا غير");
    expect(tafqitSAR(99)).toBe("فقط تسعة وتسعون ريالًا سعوديًّا لا غير");
    expect(tafqitSAR(105)).toBe("فقط مئة وخمسة ريالات سعودية لا غير");
  });

  it("exact hundreds/thousands → singular مضاف; trailing dual drops its ن", () => {
    expect(tafqitSAR(100)).toBe("فقط مئة ريال سعودي لا غير");
    expect(tafqitSAR(200)).toBe("فقط مئتا ريال سعودي لا غير");
    expect(tafqitSAR(1500)).toBe("فقط ألف وخمسمئة ريال سعودي لا غير");
    expect(tafqitSAR(2000)).toBe("فقط ألفا ريال سعودي لا غير");
    expect(tafqitSAR(3000)).toBe("فقط ثلاثة آلاف ريال سعودي لا غير");
    expect(tafqitSAR(9200)).toBe("فقط تسعة آلاف ومئتا ريال سعودي لا غير");
    expect(tafqitSAR(1_000_000)).toBe("فقط مليون ريال سعودي لا غير");
    expect(tafqitSAR(2_000_000)).toBe("فقط مليونا ريال سعودي لا غير");
  });

  it("halalas are feminine", () => {
    expect(tafqitSAR(1495.5)).toBe("فقط ألف وأربعمئة وخمسة وتسعون ريالًا سعوديًّا وخمسون هللة لا غير");
    expect(tafqitSAR(0.01)).toBe("فقط صفر ريال سعودي وهللة واحدة لا غير");
    expect(tafqitSAR(0.02)).toBe("فقط صفر ريال سعودي وهللتان لا غير");
    expect(tafqitSAR(0.03)).toBe("فقط صفر ريال سعودي وثلاث هللات لا غير");
    expect(tafqitSAR(0.21)).toBe("فقط صفر ريال سعودي وإحدى وعشرون هللة لا غير");
    expect(tafqitSAR(0.22)).toBe("فقط صفر ريال سعودي واثنتان وعشرون هللة لا غير");
  });

  it("rounds halalas to 2 dp and is sign-agnostic", () => {
    expect(tafqitSAR(10.005)).toContain("هللة"); // 10.005 → 1 halala after rounding
    expect(tafqitSAR(-50)).toBe("فقط خمسون ريالًا سعوديًّا لا غير");
  });

  it("carries a fraction that rounds up to 100 halalas into the riyal count", () => {
    // 2.999 → 2 riyals + round(99.9) = 100 halalas ⇒ 3.00 riyals, NOT «…وundefined هللة».
    expect(tafqitSAR(2.999)).toBe("فقط ثلاثة ريالات سعودية لا غير");
    expect(tafqitSAR(2.999)).not.toContain("undefined");
    expect(tafqitSAR(49.999)).toBe("فقط خمسون ريالًا سعوديًّا لا غير");
    expect(tafqitSAR(99.999)).toBe("فقط مئة ريال سعودي لا غير"); // full carry chain 99→100
  });
});
