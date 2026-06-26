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
});
