import { describe, it, expect } from "vitest";
import { calcFieldDensity } from "./calc";
import { FieldDensityRawSchema } from "./schema";
import { certifiedFields, trustViolations } from "../trust";

describe("Field density (ASTM D1556 sand cone) — known answer", () => {
  // Construct V=1000 cm³ (1500 g sand in hole at ρ_sand=1.5), wet soil 2118 g, w=9.1%
  // → ρt=2.118, ρd=1.941; with MDD=1.978 → RC=98.1% (matches worked example)
  const r = calcFieldDensity(FieldDensityRawSchema.parse({
    method: "sand_cone",
    sand_density_g_cm3: 1.5,
    cone_sand_mass_g: 500,
    sand_before_g: 2500,
    sand_after_g: 500, // used = 2000; in-hole = 2000 − 500 = 1500 g → V = 1000 cm³
    wet_soil_mass_g: 2118,
    w_percent: 9.1,
    mdd_ref: 1.978,
    required_rc_percent: 95,
  }));

  it("hole volume = 1000 cm³", () => {
    expect(r.summary.volume_cm3).toBe(1000);
  });
  it("wet density 2.118, dry density 1.941 g/cm³", () => {
    expect(r.summary.wet_density).toBe(2.118);
    expect(r.summary.dry_density).toBe(1.941);
  });
  it("relative compaction = 98.1% and passes the 95% requirement", () => {
    expect(r.summary.rc).toBe(98.1);
    expect(r.passed).toBe(true);
  });
  it("certified outputs satisfy the trust invariant", () => {
    expect(trustViolations(r)).toEqual([]);
  });
  it("flags an invalid sand-cone reading", () => {
    const bad = calcFieldDensity(FieldDensityRawSchema.parse({
      method: "sand_cone", sand_density_g_cm3: 1.5, cone_sand_mass_g: 500,
      sand_before_g: 700, sand_after_g: 500, wet_soil_mass_g: 2118, w_percent: 9.1, // in-hole = -300
    }));
    expect(bad.gates.some((g) => g.severity === "error")).toBe(true);
  });

  it("missing excavated wet-soil mass → blocking error gate; a null density is never certified", () => {
    const r2 = calcFieldDensity(FieldDensityRawSchema.parse({
      method: "sand_cone", sand_density_g_cm3: 1.5, cone_sand_mass_g: 500,
      sand_before_g: 2500, sand_after_g: 500, w_percent: 9.1, // wet_soil_mass_g omitted
    }));
    expect(r2.gates.some((g) => g.id === "wet_mass" && g.severity === "error")).toBe(true);
    expect(r2.summary.dry_density).toBeNull();
    // certifiedFields drops null values — an official certificate can never show ρd as a dash
    expect(certifiedFields(r2).some((f) => f.key === "dry_density")).toBe(false);
  });

  it("missing w_percent is rejected by the schema with an Arabic message (no silent 0)", () => {
    const p = FieldDensityRawSchema.safeParse({ method: "nuclear", wet_density_g_cm3: 2.1 });
    expect(p.success).toBe(false);
    if (!p.success) expect(p.error.issues[0].message).toContain("نسبة الرطوبة");
  });

  it("w=0 fires the false-PASS guard (dry would equal wet)", () => {
    const r0 = calcFieldDensity(FieldDensityRawSchema.parse({
      method: "nuclear", wet_density_g_cm3: 2.1, w_percent: 0, mdd_ref: 1.95, required_rc_percent: 95,
    }));
    expect(r0.gates.some((g) => g.id === "w_zero" && g.severity === "warning")).toBe(true);
  });

  it("decimal-slip moisture (91 instead of 9.1) fires the plausibility warning", () => {
    const r91 = calcFieldDensity(FieldDensityRawSchema.parse({
      method: "nuclear", wet_density_g_cm3: 2.1, w_percent: 91,
    }));
    expect(r91.gates.some((g) => g.id === "w_high")).toBe(true);
  });

  it("RC above the ~110% physical ceiling and an implausible manual MDD both warn", () => {
    const rHigh = calcFieldDensity(FieldDensityRawSchema.parse({
      method: "nuclear", wet_density_g_cm3: 2.5, w_percent: 5, mdd_ref: 2.0, // RC = 119%
    }));
    expect(rHigh.gates.some((g) => g.id === "rc_high")).toBe(true);
    const rUnit = calcFieldDensity(FieldDensityRawSchema.parse({
      method: "nuclear", wet_density_g_cm3: 2.1, w_percent: 9.1, mdd_ref: 19.78, // kg-unit slip
    }));
    expect(rUnit.gates.some((g) => g.id === "mdd_range")).toBe(true);
  });
});
