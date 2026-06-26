import { describe, it, expect } from "vitest";
import { calcPlateLoad } from "./calc";
import { PlateLoadRawSchema } from "./schema";
import { trustViolations } from "../trust";

// Circular plate Bp=0.6 m → area = π(0.3)² = 0.282743 m².
// Stages give q at s: (40 kPa @1.25mm), (60 @2.0), (120 @5.0). loads = q·area.
const A = Math.PI * 0.3 ** 2;
const stage = (q: number, s: number) => ({ load_kN: q * A, settlement_mm: s });

describe("Plate Load Test (IS 1888 / Terzaghi-Peck) — known answers", () => {
  const r = calcPlateLoad(PlateLoadRawSchema.parse({
    plate_shape: "circular", plate_size_m: 0.6, soil_type: "cohesionless",
    foundation_width_m: 3.0, design_pressure_kpa: 120, fs: 2.5,
    ultimate_method: "manual", q_ult_manual_kpa: 300,
    stages: [stage(40, 1.25), stage(60, 2.0), stage(120, 5.0)],
  }));

  it("Ks at 1.25 mm reference = 32000 kN/m³ (40 kPa / 0.00125 m)", () => {
    expect(r.summary.ks).toBe(32000);
  });

  it("settlement scale correction (general form) Sf = 9.3 mm (Sp=5 mm, 0.6→3.0 m)", () => {
    // factor = [3.0·(0.6+0.3)/(0.6·(3.0+0.3))]² = (2.7/1.98)² = 1.8595 → 5×1.8595 = 9.30
    expect(r.summary.sf_foundation_mm).toBe(9.3);
  });

  it("safe bearing = q_ult/FS = 300/2.5 = 120 kN/m²", () => {
    expect(r.summary.q_allow).toBe(120);
  });

  it("cohesive settlement scale Sf = Sp·(Bf/Bp) = 25 mm", () => {
    const rc = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.6, soil_type: "cohesive",
      foundation_width_m: 3.0, design_pressure_kpa: 120,
      stages: [stage(40, 1.25), stage(120, 5.0)],
    }));
    expect(rc.summary.sf_foundation_mm).toBe(25);
  });

  it("certified outputs satisfy the trust invariant", () => {
    expect(trustViolations(r)).toEqual([]);
  });
});
