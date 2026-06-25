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
