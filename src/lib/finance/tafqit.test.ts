import { describe, it, expect } from "vitest";
import { tafqitSAR } from "./tafqit";

describe("tafqitSAR (Arabic amount in words)", () => {
  it("whole riyals", () => {
    expect(tafqitSAR(0)).toBe("فقط صفر ريال سعودي لا غير");
    expect(tafqitSAR(1)).toBe("فقط واحد ريال سعودي لا غير");
    expect(tafqitSAR(15)).toBe("فقط خمسة عشر ريال سعودي لا غير");
    expect(tafqitSAR(100)).toBe("فقط مئة ريال سعودي لا غير");
    expect(tafqitSAR(1500)).toBe("فقط ألف وخمسمئة ريال سعودي لا غير");
  });

  it("riyals + halalas", () => {
    expect(tafqitSAR(1495.5)).toBe("فقط ألف وأربعمئة وخمسة وتسعون ريال سعودي وخمسون هللة لا غير");
    expect(tafqitSAR(9200.0)).toBe("فقط تسعة آلاف ومئتان ريال سعودي لا غير");
  });

  it("thousands + millions grammar", () => {
    expect(tafqitSAR(2000)).toBe("فقط ألفان ريال سعودي لا غير");
    expect(tafqitSAR(3000)).toBe("فقط ثلاثة آلاف ريال سعودي لا غير");
    expect(tafqitSAR(1_000_000)).toBe("فقط مليون ريال سعودي لا غير");
  });

  it("rounds halalas to 2 dp and is sign-agnostic", () => {
    expect(tafqitSAR(10.005)).toContain("هللة"); // 10.005 → 1 halala after rounding
    expect(tafqitSAR(-50)).toBe("فقط خمسون ريال سعودي لا غير");
  });
});
