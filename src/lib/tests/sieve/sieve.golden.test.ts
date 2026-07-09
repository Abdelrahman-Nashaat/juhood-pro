import { describe, it, expect } from "vitest";
import { calcSieve } from "./calc";
import { SieveRawSchema } from "./schema";
import { trustViolations } from "../trust";

// Univ. of Memphis CIVL-1101 worked example: 617 g sample.
const MEMPHIS = {
  mode: "soil" as const,
  total_mass_g: 617,
  sieves: [
    { label: "No.4", opening_mm: 4.75, mass_retained_g: 28 },
    { label: "No.10", opening_mm: 2.0, mass_retained_g: 42 },
    { label: "No.20", opening_mm: 0.85, mass_retained_g: 48 },
    { label: "No.40", opening_mm: 0.425, mass_retained_g: 128 },
    { label: "No.60", opening_mm: 0.25, mass_retained_g: 221 },
    { label: "No.100", opening_mm: 0.15, mass_retained_g: 86 },
    { label: "No.200", opening_mm: 0.075, mass_retained_g: 40 },
    { label: "Pan", opening_mm: 0, mass_retained_g: 24 },
  ],
};

type Row = { opening_mm: number; pct_passing: number };

describe("Sieve analysis (ASTM D6913/C136) — Memphis known answer", () => {
  const r = calcSieve(SieveRawSchema.parse(MEMPHIS));

  it("percent passing matches the worked example", () => {
    const table = r.summary.table as Row[];
    const pAt = (d: number) => table.find((t) => Math.abs(t.opening_mm - d) < 1e-6)?.pct_passing;
    expect(pAt(4.75)).toBeCloseTo(95.46, 1);
    expect(pAt(0.425)).toBeCloseTo(60.13, 1);
    expect(pAt(0.25)).toBeCloseTo(24.31, 1);
    expect(pAt(0.075)).toBeCloseTo(3.89, 1);
  });

  it("D10/D30/D60 by log-linear interpolation", () => {
    expect(r.summary.d10).toBeCloseTo(0.144, 2);
    expect(r.summary.d30).toBeCloseTo(0.272, 2);
    expect(r.summary.d60).toBeCloseTo(0.424, 2);
  });

  it("Cu = 2.94 and Cc = 1.21 (method-computed, NOT the source's graphical Cc=1.04)", () => {
    expect(r.summary.cu).toBe(2.94);
    expect(r.summary.cc).toBe(1.21);
  });

  it("D2487 fractions: gravel 4.5%, sand 91.6%, fines 3.9%", () => {
    expect(r.summary.gravel).toBe(4.5);
    expect(r.summary.sand).toBe(91.6);
    expect(r.summary.fines).toBe(3.9);
  });

  it("certified outputs satisfy the trust invariant", () => {
    expect(trustViolations(r)).toEqual([]);
    expect(r.fields.find((f) => f.key === "cu")?.trust).toBe("A");
    expect(r.fields.find((f) => f.key === "cu")?.citation).toBeTruthy();
  });

  it("mass-balance error when recovered mass differs > 0.3%", () => {
    const bad = calcSieve(SieveRawSchema.parse({ ...MEMPHIS, total_mass_g: 700 }));
    expect(bad.gates.some((g) => g.id === "mass_balance" && g.severity === "error")).toBe(true);
  });
});

describe("Gradation spec envelope (project acceptance)", () => {
  it("within the envelope → passed=true + certified compliance field", () => {
    const r = calcSieve(SieveRawSchema.parse({
      ...MEMPHIS,
      spec_name: "Test Spec",
      // Memphis: passing(4.75)=95.46, passing(0.075)=3.89
      spec_envelope: [
        { opening_mm: 4.75, min_passing: 90, max_passing: 100 },
        { opening_mm: 0.075, min_passing: 0, max_passing: 10 },
      ],
    }));
    expect(r.passed).toBe(true);
    const f = r.fields.find((x) => x.key === "spec_compliance");
    expect(f?.value).toBe("مطابق");
    expect(f?.certified).toBe(true);
    expect(trustViolations(r)).toEqual([]);
  });

  it("outside the envelope → passed=false + a gate naming the failing sieve", () => {
    const r = calcSieve(SieveRawSchema.parse({
      ...MEMPHIS,
      spec_envelope: [{ opening_mm: 4.75, min_passing: 97 }], // measured 95.46 < 97
    }));
    expect(r.passed).toBe(false);
    expect(r.gates.some((g) => g.id === "spec_envelope" && g.labelAr.includes("4.75"))).toBe(true);
  });

  it("spec point outside the tested range is flagged, not silently skipped", () => {
    const r = calcSieve(SieveRawSchema.parse({
      ...MEMPHIS,
      spec_envelope: [{ opening_mm: 50, min_passing: 100 }], // above the top sieve
    }));
    expect(r.gates.some((g) => g.id === "spec_range")).toBe(true);
    expect(r.passed).toBeNull(); // nothing evaluable → no verdict
  });

  it("no envelope → passed stays null (no intrinsic pass/fail)", () => {
    expect(calcSieve(SieveRawSchema.parse(MEMPHIS)).passed).toBeNull();
  });
});

describe("Fineness modulus (ASTM C136, aggregate mode)", () => {
  // Fine aggregate over the full standard FM series; cumulative retained
  // 0 (9.5) + 2 + 15 + 35 + 55 + 75 + 90 = 272 → FM = 2.72.
  const FA = {
    mode: "aggregate" as const,
    total_mass_g: 1000,
    sieves: [
      { label: "3/8in", opening_mm: 9.5, mass_retained_g: 0 },
      { label: "No.4", opening_mm: 4.75, mass_retained_g: 20 },
      { label: "No.8", opening_mm: 2.36, mass_retained_g: 130 },
      { label: "No.16", opening_mm: 1.18, mass_retained_g: 200 },
      { label: "No.30", opening_mm: 0.6, mass_retained_g: 200 },
      { label: "No.50", opening_mm: 0.3, mass_retained_g: 200 },
      { label: "No.100", opening_mm: 0.15, mass_retained_g: 150 },
      { label: "Pan", opening_mm: 0, mass_retained_g: 100 },
    ],
  };

  it("complete standard series → FM = 2.72, certified Tier A, no series gate", () => {
    const r = calcSieve(SieveRawSchema.parse(FA));
    expect(r.summary.fineness_modulus).toBe(2.72);
    const fm = r.fields.find((f) => f.key === "fm");
    expect(fm?.trust).toBe("A");
    expect(fm?.certified).toBe(true);
    expect(r.gates.some((g) => g.id === "fm_series")).toBe(false);
    expect(trustViolations(r)).toEqual([]);
  });

  it("missing intermediate FM sieve → flagged Tier-B estimate (log-interpolated term), never silently understated", () => {
    const sieves = FA.sieves
      .filter((s) => s.opening_mm !== 1.18)
      .map((s) => (s.opening_mm === 0.6 ? { ...s, mass_retained_g: 400 } : s));
    const r = calcSieve(SieveRawSchema.parse({ ...FA, sieves }));
    const fm = r.fields.find((f) => f.key === "fm");
    expect(fm?.trust).toBe("B");
    expect(fm?.certified).toBeFalsy();
    expect(r.gates.some((g) => g.id === "fm_series" && g.labelAr.includes("1.18"))).toBe(true);
    // the interpolated estimate stays close to the true 2.72 instead of dropping the term (−0.35)
    expect(Number(fm?.value)).toBeGreaterThan(2.6);
    expect(Number(fm?.value)).toBeLessThan(2.8);
    expect(trustViolations(r)).toEqual([]);
  });
});
