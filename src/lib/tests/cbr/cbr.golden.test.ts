import { describe, it, expect } from "vitest";
import { calcCbr } from "./calc";
import { CbrRawSchema } from "./schema";
import { trustViolations } from "../trust";

// Standard constants: piston 1935 mm²; 1000 psi @0.1in, 1500 psi @0.2in.
// 450 psi @0.1in → 45.0%; 600 psi @0.2in → 40.0% (worked example).
// load_kN = stress_MPa × area / 1000;  450 psi=3.10264 MPa → 6.00361 kN;  600 psi=4.13686 MPa → 8.00482 kN.
describe("CBR (ASTM D1883 / AASHTO T193) — known answers", () => {
  const r = calcCbr(CbrRawSchema.parse({
    piston_area_mm2: 1935, zero_offset_mm: 0,
    points: [
      { penetration_mm: 0, load_kN: 0 },
      { penetration_mm: 2.54, load_kN: 6.00361 },
      { penetration_mm: 5.08, load_kN: 8.00482 },
    ],
    soaked: true, swell_change_mm: 2.33, specimen_height_mm: 116.43,
  }));

  it("CBR at 0.1 in = 45.0%, at 0.2 in = 40.0%", () => {
    expect(r.summary.cbr_0_1).toBeCloseTo(45.0, 1);
    expect(r.summary.cbr_0_2).toBeCloseTo(40.0, 1);
  });
  it("reported CBR = 45.0% (0.1 in governs since 0.2 ≤ 0.1)", () => {
    expect(r.summary.cbr).toBeCloseTo(45.0, 1);
  });
  /*
   * ‏ASTM D1883 يوجب ذكر حالة العيّنة في التقرير. وكانت في المدخلات الخام وحدها فلا
   * ‏يبلغها الكشف المطبوع — و«CBR = 45%» بلا حالتها تُقرأ قراءتين متناقضتين.
   */
  it("‏حالة العيّنة تصل إلى الملخّص فيطبعها الكشف — لا تبقى في المدخلات الخام", () => {
    expect(r.summary.soaked).toBe(true);
    const dry = calcCbr(CbrRawSchema.parse({
      piston_area_mm2: 1935,
      points: [
        { penetration_mm: 0, load_kN: 0 },
        { penetration_mm: 2.54, load_kN: 6.00361 },
        { penetration_mm: 5.08, load_kN: 8.00482 },
      ],
      soaked: false,
    }));
    // ‏`false` لا `undefined`: «غير مغمورة» واقعة تُذكر، لا حقلٌ يسقط بالصمت.
    expect(dry.summary.soaked).toBe(false);
  });

  it("swell = 2.00% (ΔL=2.33 mm / H₀=116.43 mm)", () => {
    expect(r.summary.swell).toBe(2.0);
  });
  it("flags rerun when CBR(0.2) > CBR(0.1)", () => {
    const rr = calcCbr(CbrRawSchema.parse({
      piston_area_mm2: 1935,
      points: [
        { penetration_mm: 0, load_kN: 0 },
        { penetration_mm: 2.54, load_kN: 6.00361 }, // CBR 45
        { penetration_mm: 5.08, load_kN: 10.674 },  // ~53% > 45 → rerun
      ],
    }));
    expect(rr.gates.some((g) => g.id === "rerun")).toBe(true);
  });
  it("certified outputs satisfy the trust invariant", () => {
    expect(trustViolations(r)).toEqual([]);
  });

  /*
   * ‏الحقلُ الفارغ يُحذف من الكشف — قاعدةٌ تمنع اختراع قيمة. لكنّها هنا تُخرج ورقةً تقول
   * «SOAKED / مغمورة» ‏ثمّ لا تذكر انتفاخًا، فتُقرأ «مغمورةٌ ولم تنتفخ» لا «لم يُقَس».
   */
  it("‏مغمورةٌ بلا تغيّر ارتفاع ⇒ إنذارٌ يراه المعتمِد — ولا إنذار حين سُجِّل", () => {
    const base = {
      piston_area_mm2: 1935,
      points: [
        { penetration_mm: 0, load_kN: 0 },
        { penetration_mm: 2.54, load_kN: 6.00361 },
        { penetration_mm: 5.08, load_kN: 8.00482 },
      ],
    };
    const missing = calcCbr(CbrRawSchema.parse({ ...base, soaked: true }));
    const g = missing.gates.find((x) => x.id === "swell_missing");
    expect(g?.severity).toBe("warning");
    expect(g?.passed).toBe(false);
    // ‏وسُجِّل ⇒ لا إنذار. وغيرُ مغمورةٍ ⇒ لا إنذار: لا انتفاخ يُنتظر أصلًا.
    expect(calcCbr(CbrRawSchema.parse({ ...base, soaked: true, swell_change_mm: 2.33 }))
      .gates.some((x) => x.id === "swell_missing")).toBe(false);
    expect(calcCbr(CbrRawSchema.parse({ ...base, soaked: false }))
      .gates.some((x) => x.id === "swell_missing")).toBe(false);
  });

  // INDEPENDENT published cross-check (Class-I anchor): Testbook worked example —
  // load 64.6 kg at 2.5 mm, standard load 1370 kg → CBR = 64.6/1370×100 = 4.71%.
  // The engine uses ASTM's exact 1000 psi reference (= 1360.8 kgf, not the rounded 1370),
  // so it returns 4.7% — matching the published 4.71% within the standard-load rounding.
  // Source: testbook.com/question-answer/find-the-cbr-value-at-2-5-mm-penetration.
  it("reproduces an independent published CBR example (64.6 kg → 4.7% ≈ published 4.71%)", () => {
    const kN = (64.6 * 9.80665) / 1000; // kgf → kN
    const ind = calcCbr(CbrRawSchema.parse({
      piston_area_mm2: 1935, zero_offset_mm: 0,
      points: [{ penetration_mm: 0, load_kN: 0 }, { penetration_mm: 2.54, load_kN: kN }],
    }));
    expect(ind.summary.cbr_0_1).toBeCloseTo(4.7, 1);
    expect(trustViolations(ind)).toEqual([]);
  });

  it("proving-ring divisions × factor reproduce the direct-kN result exactly", () => {
    const direct = calcCbr(CbrRawSchema.parse({
      points: [
        { penetration_mm: 0, load_kN: 0 },
        { penetration_mm: 2.54, load_kN: 6.0 },
        { penetration_mm: 5.08, load_kN: 9.0 },
      ],
    }));
    const viaRing = calcCbr(CbrRawSchema.parse({
      ring_factor_kN_per_div: 0.05,
      points: [
        { penetration_mm: 0, ring_div: 0 },
        { penetration_mm: 2.54, ring_div: 120 }, // 120 × 0.05 = 6.0 kN
        { penetration_mm: 5.08, ring_div: 180 }, // 180 × 0.05 = 9.0 kN
      ],
    }));
    expect(viaRing.summary.cbr).toBe(direct.summary.cbr);
    expect(viaRing.summary.cbr_0_2).toBe(direct.summary.cbr_0_2);
    expect(viaRing.gates.some((g) => g.id === "ring" && g.severity === "info")).toBe(true);
    expect(trustViolations(viaRing)).toEqual([]);
  });

  it("ring readings without a ring factor block with an error gate", () => {
    const rr = calcCbr(CbrRawSchema.parse({
      points: [
        { penetration_mm: 0, ring_div: 0 },
        { penetration_mm: 2.54, ring_div: 120 },
      ],
    }));
    expect(rr.gates.some((g) => g.id.endsWith("_load") && g.severity === "error")).toBe(true);
    expect(rr.summary.cbr).toBeNull();
  });
});
