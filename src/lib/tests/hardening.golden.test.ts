import { describe, it, expect } from "vitest";
import { calcProctor } from "./proctor/calc";
import { ProctorRawSchema } from "./proctor/schema";
import { calcAtterberg } from "./atterberg/calc";
import { AtterbergRawSchema } from "./atterberg/schema";
import { calcChemical } from "./chemical/calc";
import { ChemicalRawSchema } from "./chemical/schema";
import { calcCbr } from "./cbr/calc";
import { CbrRawSchema } from "./cbr/schema";
import { calcPlateLoad } from "./plate_load/calc";
import { PlateLoadRawSchema } from "./plate_load/schema";
import { calcSieve } from "./sieve/calc";
import { SieveRawSchema, type SieveRaw } from "./sieve/schema";
import { classifySoil } from "./classification";
import { certifiedFields, trustViolations } from "./trust";

// ─── R1 hardening (2026-07-10): physics gates, standard-compliance escalations, and
// verdict-vs-reported-value consistency added across the calc modules. Known answers below
// pin each new behavior. ───

/* ‏انظر تعليق `MOLD` في `proctor/proctor.golden.test.ts`: صفرُ كتلةِ القالب صار مرفوضًا. */
const MOLD = 4250;
const proctorPt = (w: number, rd: number) => ({ mold_soil_mass_g: MOLD + rd * (1 + w / 100), m_c: 0, m_cs: 100, m_cws: 100 + w });
const proctorBase = {
  method: "ASTM D698 (A)", mold_volume_cm3: 1, mold_mass_g: MOLD, gs: 2.7,
  layers: 3, blows: 25, hammer_mass_kg: 2.495, drop_m: 0.3048, saturation_lines: [1.0],
};
const para = (w: number) => 1.88 - 0.005 * (w - 13.2) ** 2;
const fivePoints = [9, 11, 13.2, 15, 17].map((w) => proctorPt(w, para(w)));

describe("Proctor hardening — impossible mass relations & minimum dataset", () => {
  it("a negative-water-mass point (m_cws < m_cs) errors and is excluded from the fit", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...proctorBase,
      points: [...fivePoints, { mold_soil_mass_g: MOLD + 1.9, m_c: 0, m_cs: 100, m_cws: 95 }],
    }));
    expect(r.gates.some((g) => g.id === "pt_5_negw" && g.severity === "error")).toBe(true);
    expect((r.summary.points as unknown[]).length).toBe(5); // bad point excluded
    expect(r.summary.mdd).toBe(1.88); // fit unchanged by the excluded point
  });

  it("a non-positive wet-density point (mold+soil ≤ mold) errors and is excluded", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...proctorBase, mold_mass_g: MOLD,
      points: [
        ...([9, 11, 13.2, 15, 17].map((w) => ({ mold_soil_mass_g: MOLD + para(w) * (1 + w / 100), m_c: 0, m_cs: 100, m_cws: 100 + w }))),
        { mold_soil_mass_g: MOLD - 1, m_c: 0, m_cs: 100, m_cws: 110 }, // ‏أقلّ من كتلة القالب ⇒ كثافة غير موجبة
      ],
    }));
    expect(r.gates.some((g) => g.id === "pt_5_rt" && g.severity === "error")).toBe(true);
    expect((r.summary.points as unknown[]).length).toBe(5);
  });

  it("a 3-point curve stays Tier B (D698 needs ≥4): not certified, not referenceable", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...proctorBase, points: [11, 13.2, 15].map((w) => proctorPt(w, para(w))),
    }));
    expect(r.summary.curveValid).toBe(false); // provenance guard reads this
    const mdd = r.fields.find((f) => f.key === "mdd")!;
    expect(mdd.trust).toBe("B");
    expect(mdd.certified).not.toBe(true);
    expect(certifiedFields(r).some((f) => f.key === "mdd")).toBe(false);
    expect(trustViolations(r)).toEqual([]);
  });
});

const atTrial = (w: number, blows?: number) => ({ ...(blows != null ? { blows } : {}), m_c: 10, m_cs: 60, m_cws: 60 + (w / 100) * 50 });

describe("Atterberg hardening — physics gates & D4318 method requirements", () => {
  it("a negative-water LL trial errors and is excluded from the flow line", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "A",
      ll_trials: [atTrial(52, 18), atTrial(48, 24), atTrial(44, 31), { blows: 27, m_c: 10, m_cs: 60, m_cws: 58 }],
      pl_trials: [atTrial(22), atTrial(23)],
    }));
    expect(r.gates.some((g) => g.id === "ll_3_negw" && g.severity === "error")).toBe(true);
    expect((r.summary.ll_trials as unknown[]).length).toBe(3);
  });

  it("method A with fewer than 3 valid trials is a blocking error", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "A", ll_trials: [atTrial(52, 18), atTrial(44, 31)], pl_trials: [atTrial(22)],
    }));
    expect(r.gates.some((g) => g.id === "ll_trials" && g.severity === "error")).toBe(true);
  });

  it("method B outside N=20–30 or with a single trial is a blocking error", () => {
    const out = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "B", ll_trials: [atTrial(48, 35), atTrial(48, 25)], pl_trials: [atTrial(22)],
    }));
    expect(out.gates.some((g) => g.id === "ll_n_35" && g.severity === "error")).toBe(true);
    const single = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "B", ll_trials: [atTrial(48, 25)], pl_trials: [atTrial(22)],
    }));
    expect(single.gates.some((g) => g.id === "ll_onepoint_trials" && g.severity === "error")).toBe(true);
  });

  it("flow index is Tier B (textbook-sourced) and never certified", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "A", ll_trials: [atTrial(52, 18), atTrial(48, 24), atTrial(44, 31)], pl_trials: [atTrial(22)],
    }));
    const fi = r.fields.find((f) => f.key === "flow_index")!;
    expect(fi.trust).toBe("B");
    expect(certifiedFields(r).some((f) => f.key === "flow_index")).toBe(false);
    expect(trustViolations(r)).toEqual([]);
  });

  it("gradation fractions must sum to ~100% (schema refine)", () => {
    const p = AtterbergRawSchema.safeParse({
      ll_trials: [atTrial(48, 24)], pl_trials: [atTrial(22)],
      classify: true, gradation: { fines: 30, gravel: 0, sand: 0 },
    });
    expect(p.success).toBe(false);
  });

  it("classification requested without gradation is a blocking error, not a silent omission", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "A", ll_trials: [atTrial(52, 18), atTrial(48, 24), atTrial(44, 31)], pl_trials: [atTrial(22)],
      classify: true, gradation: null,
    }));
    expect(r.gates.some((g) => g.id === "cls_gradation" && g.severity === "error")).toBe(true);
    expect(r.fields.some((f) => f.key === "uscs")).toBe(false);
  });
});

describe("Chemical hardening — LOI physics & unit-slip guard", () => {
  it("ash mass > oven-dry mass errors and withholds the organic field", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ organic_oven_dry_g: 50, organic_ash_g: 60 }));
    expect(r.gates.some((g) => g.id === "organic_mass" && g.severity === "error")).toBe(true);
    expect(r.fields.some((f) => f.key === "organic")).toBe(false);
    expect(r.summary.organic_pct).toBeNull();
  });

  it("so4 > 5% warns about a probable mg/kg slip; mg/kg derives from the unrounded %", () => {
    const slip = calcChemical(ChemicalRawSchema.parse({ sulfate_pct: 8 }));
    expect(slip.gates.some((g) => g.id === "so4_units")).toBe(true);
    const precise = calcChemical(ChemicalRawSchema.parse({ sulfate_pct: 0.157 }));
    expect(precise.fields.find((f) => f.key === "so4")!.value).toBe(0.16);
    expect(precise.fields.find((f) => f.key === "so4_mgkg")!.value).toBe(1570); // not 1600
  });

  it("sulfate/chloride % fields reject values over 100% at the schema", () => {
    expect(ChemicalRawSchema.safeParse({ sulfate_pct: 2000 }).success).toBe(false);
    expect(ChemicalRawSchema.safeParse({ chloride_pct: 350 }).success).toBe(false);
  });
});

describe("CBR hardening — D1883 §9 governing-value rules", () => {
  const cbrPts = [
    { penetration_mm: 2.54, load_kN: (6.894757 * 0.5 * 1935) / 1000 },  // CBR@0.1 = 50
    { penetration_mm: 5.08, load_kN: (10.342136 * 0.6 * 1935) / 1000 }, // CBR@0.2 = 60
  ];
  it("0.2in > 0.1in without a confirmed rerun blocks (error) and keeps 0.1in governing", () => {
    const r = calcCbr(CbrRawSchema.parse({ points: cbrPts }));
    expect(r.summary.cbr_0_1).toBe(50);
    expect(r.summary.cbr_0_2).toBe(60);
    expect(r.gates.some((g) => g.id === "rerun" && g.severity === "error")).toBe(true);
    expect(r.summary.cbr).toBe(50);
    expect(r.summary.governing_at_in).toBe("0.1");
  });
  it("with rerun_confirmed the 0.2in value governs (info gate, no error)", () => {
    const r = calcCbr(CbrRawSchema.parse({ points: cbrPts, rerun_confirmed: true }));
    expect(r.summary.cbr).toBe(60);
    expect(r.summary.governing_at_in).toBe("0.2");
    expect(r.gates.some((g) => g.id === "rerun" && g.severity === "info")).toBe(true);
    expect(r.gates.some((g) => g.severity === "error")).toBe(false);
    expect(trustViolations(r)).toEqual([]);
  });
});

describe("Plate load hardening — origin interpolation, manual q_ult gate, scale factors, rounded verdicts", () => {
  it("Ks resolves when the first stage already exceeds the 1.25 mm reference (origin included)", () => {
    const r = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.3,
      stages: [{ load_kN: 10, settlement_mm: 2.0 }, { load_kN: 20, settlement_mm: 5.0 }],
    }));
    const q1 = 10 / (Math.PI * 0.15 ** 2);
    const expected = Math.round((q1 * (1.25 / 2.0)) / 0.00125);
    expect(r.summary.ks).toBe(expected);
    expect(r.gates.some((g) => g.id === "ks")).toBe(false);
  });

  it("manual ultimate method without q_ult is a blocking error", () => {
    const r = calcPlateLoad(PlateLoadRawSchema.parse({
      ultimate_method: "manual",
      stages: [{ load_kN: 10, settlement_mm: 1.0 }, { load_kN: 20, settlement_mm: 3.0 }],
    }));
    expect(r.gates.some((g) => g.id === "qult_manual" && g.severity === "error")).toBe(true);
  });

  it("ks_foundation known answers: cohesionless ((Bf+Bp)/2Bf)² and cohesive Bp/Bf", () => {
    const base = {
      plate_shape: "square" as const, plate_size_m: 0.6, foundation_width_m: 3.0,
      stages: [{ load_kN: 14.4, settlement_mm: 1.25 }, { load_kN: 28.8, settlement_mm: 4.0 }],
    };
    const cohesionless = calcPlateLoad(PlateLoadRawSchema.parse({ ...base, soil_type: "cohesionless" }));
    expect(cohesionless.summary.ks).toBe(32000);
    expect(cohesionless.summary.ks_foundation).toBe(11520); // 0.36 × 32000
    const cohesive = calcPlateLoad(PlateLoadRawSchema.parse({ ...base, soil_type: "cohesive" }));
    expect(cohesive.summary.ks_foundation).toBe(6400);      // 0.2 × 32000
  });

  it("compliance verdict matches the REPORTED (1-dp) q_allow", () => {
    // q_ult = 299.9 kPa at s = 30 mm (0.1·B) → q_allow = 119.96 → reported 120.0 ≥ design 120
    const area = Math.PI * 0.15 ** 2;
    const r = calcPlateLoad(PlateLoadRawSchema.parse({
      plate_shape: "circular", plate_size_m: 0.3, fs: 2.5, design_pressure_kpa: 120,
      stages: [{ load_kN: 100 * area, settlement_mm: 5 }, { load_kN: 299.9 * area, settlement_mm: 30 }],
    }));
    expect(r.summary.q_allow).toBe(120);
    expect(r.passed).toBe(true);
  });
});

describe("Sieve hardening — spec envelope integrity & reported-value verdicts", () => {
  const nest = [
    { label: "25", opening_mm: 25, mass_retained_g: 0 },
    { label: "9.5", opening_mm: 9.5, mass_retained_g: 400 },
    { label: "No.4", opening_mm: 4.75, mass_retained_g: 250.4 },
    { label: "No.10", opening_mm: 2.0, mass_retained_g: 200 },
    { label: "Pan", opening_mm: 0, mass_retained_g: 149.6 },
  ];

  it("inverted spec bounds are rejected by the schema and refused by the calc gate", () => {
    expect(SieveRawSchema.safeParse({
      sieves: nest, total_mass_g: 1000,
      spec_envelope: [{ opening_mm: 4.75, min_passing: 80, max_passing: 30 }],
    }).success).toBe(false);
    // legacy stored data (pre-refine) still must not evaluate to a false «غير مطابق»
    const r = calcSieve({
      mode: "soil", standard: "ASTM D6913", total_mass_g: 1000, sieves: nest,
      spec_name: null, spec_envelope: [{ opening_mm: 4.75, min_passing: 80, max_passing: 30 }],
    } as SieveRaw);
    expect(r.gates.some((g) => g.id === "spec_inv_4.75" && g.severity === "error")).toBe(true);
    expect(r.passed).toBeNull(); // never evaluated against inverted bounds
  });

  it("spec compliance is judged on the reported 1-dp passing (34.96 → 35.0 ≥ min 35)", () => {
    const r = calcSieve(SieveRawSchema.parse({
      sieves: nest, total_mass_g: 1000,
      spec_envelope: [{ opening_mm: 4.75, min_passing: 35, max_passing: 60 }],
    }));
    expect(r.passed).toBe(true); // unrounded 34.96 would have failed
  });

  it("cobbles (> 75 mm material) trigger the minus-75 mm basis warning", () => {
    const r = calcSieve(SieveRawSchema.parse({
      sieves: [
        { label: "100", opening_mm: 100, mass_retained_g: 0 },
        { label: "75", opening_mm: 75, mass_retained_g: 100 },
        { label: "No.4", opening_mm: 4.75, mass_retained_g: 500 },
        { label: "Pan", opening_mm: 0, mass_retained_g: 400 },
      ],
      total_mass_g: 1000,
    }));
    expect(r.gates.some((g) => g.id === "cobbles" && g.severity === "warning")).toBe(true);
  });
});

describe("USCS tie-break — equal gravel and sand fractions classify as SAND (D2487)", () => {
  it("fines 20 / gravel 40 / sand 40 with clayey fines → SC (not GC)", () => {
    const c = classifySoil({ fines: 20, gravel: 40, sand: 40, ll: 30, pi: 10 });
    expect(c.uscs?.symbol).toBe("SC");
  });
});
