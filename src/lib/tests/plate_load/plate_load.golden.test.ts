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

  it("2–4 dial-gauge readings average to the stage settlement (same result as pre-averaged input)", () => {
    const viaGauges = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.6, soil_type: "cohesionless",
      foundation_width_m: 3.0, design_pressure_kpa: 120, fs: 2.5,
      ultimate_method: "manual", q_ult_manual_kpa: 300, gauge_count: 3,
      stages: [
        { load_kN: 40 * A, gauge_readings_mm: [1.0, 1.25, 1.5] },   // mean 1.25
        { load_kN: 60 * A, gauge_readings_mm: [1.8, 2.0, 2.2] },    // mean 2.0
        { load_kN: 120 * A, gauge_readings_mm: [4.8, 5.0, 5.2] },   // mean 5.0
      ],
    }));
    expect(viaGauges.summary.ks).toBe(r.summary.ks);
    expect(viaGauges.summary.sf_foundation_mm).toBe(r.summary.sf_foundation_mm);
    expect(trustViolations(viaGauges)).toEqual([]);
  });

  it("proving-ring divisions × factor reproduce the direct-kN loads", () => {
    const factor = 0.5;
    const viaRing = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.6, soil_type: "cohesionless",
      foundation_width_m: 3.0, design_pressure_kpa: 120, fs: 2.5,
      ultimate_method: "manual", q_ult_manual_kpa: 300,
      ring_factor_kN_per_div: factor,
      stages: [
        { ring_div: (40 * A) / factor, settlement_mm: 1.25 },
        { ring_div: (60 * A) / factor, settlement_mm: 2.0 },
        { ring_div: (120 * A) / factor, settlement_mm: 5.0 },
      ],
    }));
    expect(viaRing.summary.ks).toBe(r.summary.ks);
    expect(viaRing.gates.some((g) => g.id === "ring" && g.severity === "info")).toBe(true);
  });

  it("unloading cycle splits elastic vs permanent settlement (peak 5.0, final 3.2 → elastic 1.8)", () => {
    const ru = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.6, soil_type: "cohesionless",
      stages: [stage(40, 1.25), stage(120, 5.0)],
      unload_stages: [stage(60, 4.6), stage(20, 3.9), { load_kN: 0, settlement_mm: 3.2 }],
    }));
    expect(ru.summary.permanent_settlement_mm).toBe(3.2);
    expect(ru.summary.elastic_settlement_mm).toBe(1.8);
    expect(ru.fields.find((f) => f.key === "elastic_settlement")?.certified).toBe(true);
    expect(trustViolations(ru)).toEqual([]);
  });

  it("warns when the unload cycle does not end at zero load", () => {
    const ru = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.6,
      stages: [stage(40, 1.25), stage(120, 5.0)],
      unload_stages: [stage(60, 4.6)],
    }));
    expect(ru.gates.some((g) => g.id === "unload_final" && g.severity === "warning")).toBe(true);
  });

  it("settlement–time readings surface as per-stage series in the summary", () => {
    const rt = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.6, procedure: "slow",
      stages: [
        { ...stage(40, 1.25), time_settlement: [{ t_min: 0, s_mm: 0.4 }, { t_min: 15, s_mm: 1.0 }, { t_min: 30, s_mm: 1.25 }] },
        stage(120, 5.0),
      ],
    }));
    const ts = rt.summary.time_series as { stage: number; readings: unknown[] }[];
    expect(ts).toHaveLength(1);
    expect(ts[0].stage).toBe(1);
    expect(ts[0].readings).toHaveLength(3);
  });
});

describe("Plate load — Juhood Pro real report JHDPRO-26-7-004 (علي العمري، 13/7/2026، ASTM D-1196)", () => {
  // Known-answer anchor = the lab's own issued PLT worksheet: 30 cm plate, two dial gauges read
  // at 0:30/1:00/2:00/3:00/6:00 per stage, jack pressure 5→25 MPa (loads from the jack
  // calibration chart), jack correction factor 0.05 kN, full unload cycle, and the printed
  // conclusion «Settlement = 8.90 mm @ 41.7 kN، Sub Grade Modulus K=P/S = 66318 kN/m³».
  const iv = (t_label: string, t_min: number, g1: number, g2: number) => ({ t_label, t_min, gauges: [g1, g2] });
  const full = (g1: number, g2: number) =>
    ["0:30", "1:00", "2:00", "3:00", "6:00"].map((t, i) => iv(t, [0.5, 1, 2, 3, 6][i], g1, g2));
  type StageDetail = { pressure_mpa: number | null; load_kN: number; corrected_kN: number; q: number; s: number };

  const raw = {
    plate_shape: "circular", plate_size_m: 0.3, gauge_count: 2,
    jack_correction_kn: 0.05,
    point_no: "1", soil_desc: "soil", weather: "clear",
    stages: [
      { pressure_mpa: 5.0, load_kN: 8.334, intervals: full(3.03, 2.74) },
      // shuffled interval order — the STABILIZED (largest-time) reading must win:
      { pressure_mpa: 10.0, load_kN: 16.71, intervals: [iv("1:00", 1, 3.7, 4.4), iv("6:00", 6, 3.8, 4.5), iv("3:00", 3, 3.75, 4.45)] },
      { pressure_mpa: 15.0, load_kN: 25.016, intervals: full(5.32, 6.05) },
      { pressure_mpa: 20.0, load_kN: 33.316, intervals: full(7.6, 7.97) },
      { pressure_mpa: 25.0, load_kN: 41.721, intervals: full(8.5, 9.3) },
    ],
    unload_stages: [
      { pressure_mpa: 15.0, load_kN: 25.016, intervals: full(5.66, 6.44) },
      { pressure_mpa: 10.0, load_kN: 16.71, intervals: full(4.0, 4.8) },
      { pressure_mpa: 5.0, load_kN: 8.334, intervals: full(3.0, 3.66) },
      { pressure_mpa: 0, load_kN: 0, intervals: full(0.55, 1.0) },
    ],
    footing_checks: [
      { footing_type: "isolated", bearing_kg_cm2: 1.5, footing_dim_m: 3.0 },
      { footing_type: "raft", bearing_kg_cm2: 1.5, footing_dim_m: 3.0 },
      { footing_type: "isolated", bearing_kg_cm2: 1.5, footing_dim_m: 3.0, s1_manual_mm: 3.4 },
    ],
  };
  const r = calcPlateLoad(PlateLoadRawSchema.parse(raw));
  const detail = r.summary.stage_detail as StageDetail[];
  const udetail = r.summary.unload_detail as StageDetail[];

  it("stage settlements = mean of the two gauges at the LAST time interval (2.89/4.15/5.69/7.79/8.90)", () => {
    expect(detail.map((d) => d.s)).toEqual([2.89, 4.15, 5.69, 7.79, 8.9]);
  });

  it("stresses match the issued sheet column (117.9/236.4/353.9/471.3/590.2 kN/m²)", () => {
    expect(detail.map((d) => d.q)).toEqual([117.9, 236.4, 353.9, 471.3, 590.2]);
  });

  it("corrected force on plate = load − 0.05 kN (8.28 … 41.67 as printed)", () => {
    expect(detail.map((d) => d.corrected_kN)).toEqual([8.28, 16.66, 24.97, 33.27, 41.67]);
  });

  it("Sub Grade Modulus K = P/S at maximum load = 66318 kN/m³ (the report's conclusion figure)", () => {
    expect(Math.round(r.summary.ks_max as number)).toBe(66318);
    expect(r.summary.max_stress_kpa).toBe(590.2);
    expect(r.summary.max_settlement_mm).toBe(8.9);
    expect(r.summary.max_load_kN).toBe(41.7);
    const f = r.fields.find((x) => x.key === "ks_max");
    expect(f?.certified).toBe(true);
    expect(trustViolations(r)).toEqual([]);
  });

  it("unload cycle matches the sheet (6.05/4.40/3.33/0.78) → permanent 0.78, elastic 8.13 mm", () => {
    expect(udetail.map((d) => d.s)).toEqual([6.05, 4.4, 3.33, 0.78]);
    expect(r.summary.permanent_settlement_mm).toBe(0.78);
    expect(r.summary.elastic_settlement_mm).toBe(8.13);
  });

  it("footing settlement page: S = 4S₁/(1+D₁/D)², S₁ from the curve at 1.5 kg/cm² (≈3.20 mm → 10.57 mm, Safe)", () => {
    const fr = (r.summary.footing_results as { s1_mm: number; settlement_mm: number; allowable_mm: number; safe: boolean; bearing_kpa: number; s1_source: string }[]);
    expect(fr[0].bearing_kpa).toBe(147.1); // 1.5 kg/cm² × 98.0665
    expect(fr[0].s1_mm).toBeCloseTo(3.2, 1);
    expect(fr[0].settlement_mm).toBeCloseTo(10.57, 2);
    expect(fr[0].safe).toBe(true);         // ≤ 25 mm (isolated default)
    expect(fr[0].allowable_mm).toBe(25);
    expect(fr[1].allowable_mm).toBe(50);   // raft default
    // manual S₁ override (the sheet's own worked figure 3.4 mm → 4×3.4/1.21 = 11.24 mm):
    expect(fr[2].s1_source).toBe("manual");
    expect(fr[2].settlement_mm).toBe(11.24);
    const footingField = r.fields.find((x) => x.key === "footing_1");
    expect(footingField?.certified).toBe(true);
  });

  it("interval readings feed the settlement–time series (5 readings for stage 1)", () => {
    const ts = r.summary.time_series as { stage: number; readings: { t_min: number; s_mm: number }[] }[];
    expect(ts[0].stage).toBe(1);
    expect(ts[0].readings).toHaveLength(5);
    expect(ts[0].readings[0]).toEqual({ t_min: 0.5, s_mm: 2.89 });
  });

  it("jack pressure × factor converts to load when no manual load; a manual load overrides the linear fit", () => {
    const rj = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.3, jack_factor_kn_per_mpa: 1.6668,
      stages: [
        { pressure_mpa: 5.0, settlement_mm: 2.89 },                  // 5 × 1.6668 = 8.334 kN
        { pressure_mpa: 10.0, load_kN: 16.71, settlement_mm: 4.15 }, // manual (calibration chart) wins
      ],
    }));
    const dj = rj.summary.stage_detail as StageDetail[];
    expect(dj[0].load_kN).toBe(8.33);
    expect(dj[0].q).toBe(117.9);
    expect(dj[1].load_kN).toBe(16.71);
    expect(dj[1].q).toBe(236.4);
    expect(rj.gates.some((g) => g.id === "jack" && g.severity === "info")).toBe(true);
  });

  it("default standard is the lab's cited ASTM D1196", () => {
    const parsed = PlateLoadRawSchema.parse({ stages: [{ load_kN: 10, settlement_mm: 1 }, { load_kN: 20, settlement_mm: 2 }] });
    expect(parsed.standard).toBe("ASTM D1196");
  });

  it("a non-30cm plate with footing checks warns that the sheet formula is Bp=0.3-specific", () => {
    const rw = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.6,
      stages: [{ load_kN: 10, settlement_mm: 1 }, { load_kN: 20, settlement_mm: 2 }],
      footing_checks: [{ footing_type: "isolated", bearing_kg_cm2: 1.0, footing_dim_m: 3.0, s1_manual_mm: 2 }],
    }));
    expect(rw.gates.some((g) => g.id === "footing_bp" && g.severity === "warning")).toBe(true);
  });
});
