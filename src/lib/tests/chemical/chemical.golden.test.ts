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

  it("chloride is flagged as a soil property, NOT the ACI concrete limit", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ chloride_pct: 0.15 }));
    const cl = r.fields.find((f) => f.key === "chloride");
    expect(cl?.note).toContain("ليست حد ACI");
  });

  it("soil chloride aggressivity classified per SBC 304 §4.4.2, as a Tier-B (non-certified) field", () => {
    // 0.3% by weight → "severe" (0.1–0.5 band).
    const r = calcChemical(ChemicalRawSchema.parse({ chloride_pct: 0.3 }));
    expect(r.summary.chloride_class).toBe("severe");
    const cls = r.fields.find((f) => f.key === "chloride_class");
    expect(cls?.trust).toBe("B");
    expect(cls?.certified).toBeFalsy(); // Saudi soil-chloride class is NOT certified (edition unconfirmed)
    expect(cls?.citation).toContain("SBC 304");
    // and a high-chloride soil raises the SBC §4.6 sabkha caution
    expect(r.gates.some((g) => g.id === "sabkha")).toBe(true);
  });

  it("sulfate exposure carries SBC 304 §4.3 cement requirements (kg/m³, MPa) + sabkha caution at S2/S3", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ sulfate_mode: "direct", sulfate_pct: 0.5 }));
    const cement = r.fields.find((f) => f.key === "cement");
    expect(cement?.value).toContain("350 kg/m³");
    expect(cement?.value).toContain("30 MPa");
    expect(r.gates.some((g) => g.id === "sabkha")).toBe(true);
  });

  it("certified outputs satisfy the trust invariant (incl. Tier-B chloride class excluded)", () => {
    const r = calcChemical(ChemicalRawSchema.parse({ sulfate_mode: "direct", sulfate_pct: 0.25, chloride_pct: 0.3, ph: 7.4 }));
    expect(trustViolations(r)).toEqual([]);
    // the Saudi soil-chloride class must NOT appear among certified fields
    const certifiedKeys = r.fields.filter((f) => f.certified).map((f) => f.key);
    expect(certifiedKeys).not.toContain("chloride_class");
  });
});
