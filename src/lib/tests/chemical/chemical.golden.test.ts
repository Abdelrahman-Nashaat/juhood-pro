import { describe, it, expect } from "vitest";
import { calcChemical } from "./calc";
import { ChemicalRawSchema } from "./schema";
import { trustViolations } from "../trust";

describe("Chemical aggressivity (ASTM C1580 / ACI 318) — known answers", () => {
  it("C1580 sulfate: M=24, A=10, W=30 → 0.20% → exposure class S2", () => {
    const r = calcChemical(ChemicalRawSchema.parse({
      sulfate_mode: "c1580", c1580_M: 24, c1580_A: 10, c1580_W: 30,
    }));
    expect(r.summary.so4_pct).toBe(0.2);
    expect(r.summary.exposure_class).toBe("S2");
    const cement = r.fields.find((f) => f.key === "cement");
    expect(cement?.value).toContain("0.45");
  });

  it("c1580 AUTO-CALC mode is Tier B / uncertified (C1580 constant not primary-source confirmed) + carries a caution gate", () => {
    const r = calcChemical(ChemicalRawSchema.parse({
      sulfate_mode: "c1580", c1580_M: 24, c1580_A: 10, c1580_W: 30,
    }));
    const so4 = r.fields.find((f) => f.key === "so4");
    const exposure = r.fields.find((f) => f.key === "exposure");
    expect(so4?.trust).toBe("B");
    expect(so4?.certified).toBeFalsy();
    expect(exposure?.trust).toBe("B");     // class inherits the uncertified auto-calc input
    expect(exposure?.certified).toBeFalsy();
    expect(r.gates.some((g) => g.id === "c1580_constant" && g.severity === "warning")).toBe(true);
    expect(trustViolations(r)).toEqual([]); // still invariant-clean (Tier B with no certified claim)
  });

  it("DIRECT-entry sulfate (lab's own measured %) IS Tier A + certified — independent of our formula", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ sulfate_mode: "direct", sulfate_pct: 0.2 }));
    const so4 = r.fields.find((f) => f.key === "so4");
    const exposure = r.fields.find((f) => f.key === "exposure");
    expect(so4?.trust).toBe("A");
    expect(so4?.certified).toBe(true);
    expect(exposure?.trust).toBe("A");
    expect(exposure?.certified).toBe(true);
    expect(r.gates.some((g) => g.id === "c1580_constant")).toBe(false);
    expect(trustViolations(r)).toEqual([]);
  });

  it("exposure classes at the ACI 318 thresholds", () => {
    const cls = (pct: number) => calcChemical(ChemicalRawSchema.parse({ sulfate_mode: "direct", sulfate_pct: pct })).summary.exposure_class;
    expect(cls(0.05)).toBe("S0");
    expect(cls(0.1)).toBe("S1");
    expect(cls(0.2)).toBe("S2");
    expect(cls(2.5)).toBe("S3");
  });

  it("organic matter (LOI): B=50 g, ash C=46 g → 8.0%", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ organic_oven_dry_g: 50, organic_ash_g: 46 }));
    expect(r.summary.organic_pct).toBe(8);
  });

  it("chloride is reported as a measured soil property, NOT the ACI/SBC concrete limit", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ chloride_pct: 0.15 }));
    const cl = r.fields.find((f) => f.key === "chloride");
    expect(cl?.note).toContain("مقياس تربة");
    expect(cl?.note).toContain("ACI");
    // no prescriptive Saudi soil-chloride DURABILITY CLASS is emitted (edition-superseded → deferred)
    expect(r.fields.find((f) => f.key === "chloride_class")).toBeUndefined();
    expect(r.summary.chloride_class).toBeUndefined();
  });

  it("sulfate cement field shows only stable cement-type + w/cm (no edition-fragile mix numbers) + sabkha caution at S2/S3", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ sulfate_mode: "direct", sulfate_pct: 0.5 }));
    const cement = r.fields.find((f) => f.key === "cement");
    expect(cement?.value).toContain("0.45");
    expect(cement?.value).toContain("النوع V");
    // the edition-dependent prescriptive numbers must NOT appear in the displayed value
    expect(cement?.value).not.toContain("kg/m³");
    expect(cement?.value).not.toContain("MPa");
    expect(r.gates.some((g) => g.id === "sabkha")).toBe(true);
  });

  it("sabkha advisory carries the verified SBC 303-2024 §11.5 prescriptions (370 kg/m³, w/c 0.40/0.45, 75 mm)", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ sulfate_mode: "direct", sulfate_pct: 0.5 }));
    const g = r.gates.find((x) => x.id === "sabkha");
    expect(g?.labelAr).toContain("SBC 303-2024");
    expect(g?.labelAr).toContain("370");
    expect(g?.labelAr).toContain("0.40");
    expect(g?.labelAr).toContain("75");
    // advisory only — sabkha needs geotechnical confirmation, so it must stay a gate, not a certified field
    expect(r.fields.some((f) => f.key === "sabkha")).toBe(false);
  });

  it("aggressivity is a soil property, not pass/fail — passed stays null even at S2/S3", () => {
    // A severe-exposure measurement is a CORRECT result; the public /verify page must never
    // stamp it «غير مطابق». Severity is conveyed by the certified S-class + the sabkha gate.
    expect(calcChemical(ChemicalRawSchema.parse({ sulfate_mode: "direct", sulfate_pct: 0.5 })).passed).toBeNull();
    expect(calcChemical(ChemicalRawSchema.parse({ sulfate_mode: "direct", sulfate_pct: 0.05 })).passed).toBeNull();
  });

  it("certified outputs satisfy the trust invariant; only intended fields are certified", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ sulfate_mode: "direct", sulfate_pct: 0.25, chloride_pct: 0.3, ph: 7.4 }));
    expect(trustViolations(r)).toEqual([]);
    const certifiedKeys = r.fields.filter((f) => f.certified).map((f) => f.key);
    expect(certifiedKeys).toContain("exposure"); // sulfate class is certifiable (ACI+SBC agree)
    expect(certifiedKeys).not.toContain("cement"); // prescriptive requirements are NOT certified
  });
});
