import { describe, it, expect } from "vitest";
import { calcMoisture } from "./calc";
import { MoistureRawSchema } from "./schema";
import { trustViolations } from "../trust";

type Det = { m_w: number; m_s: number; w: number | null };

// Known answer (ASTM D2216): M_c=50, M_cws=250, M_cs=200
//   → M_w=50, M_s=150, w=33.333% → Method B 33.3% / Method A 33%
const KA = { method: "B" as const, determinations: [{ m_c: 50, m_cws: 250, m_cs: 200 }] };

describe("Moisture (ASTM D2216) — known answer", () => {
  it("computes w = 33.3% (Method B, nearest 0.1%)", () => {
    const r = calcMoisture(MoistureRawSchema.parse(KA));
    expect(r.summary.w).toBe(33.3);
    expect(r.fields.find((f) => f.key === "w")?.value).toBe(33.3);
  });

  it("rounds to nearest 1% for Method A (→ 33%)", () => {
    const r = calcMoisture(MoistureRawSchema.parse({ ...KA, method: "A" }));
    expect(r.summary.w).toBe(33);
  });

  it("intermediate masses: M_w=50 g, M_s=150 g", () => {
    const r = calcMoisture(MoistureRawSchema.parse(KA));
    const det = (r.summary.determinations as Det[])[0];
    expect(det.m_w).toBe(50);
    expect(det.m_s).toBe(150);
  });

  it("certified field `w` is Tier A with a primary-source citation (registry invariant holds)", () => {
    const r = calcMoisture(MoistureRawSchema.parse(KA));
    expect(trustViolations(r)).toEqual([]);
    const w = r.fields.find((f) => f.key === "w");
    expect(w?.trust).toBe("A");
    expect(w?.certified).toBe(true);
    expect(w?.citation).toBeTruthy();
  });

  it("flags non-physical readings (M_cs ≤ M_c → dry-solids mass not positive)", () => {
    const r = calcMoisture(MoistureRawSchema.parse({ method: "B", determinations: [{ m_c: 200, m_cws: 250, m_cs: 200 }] }));
    expect(r.gates.some((g) => g.severity === "error" && !g.passed)).toBe(true);
  });

  it("averages replicates: mean(33.333, 26.667) = 30.0%", () => {
    const r = calcMoisture(
      MoistureRawSchema.parse({
        method: "B",
        determinations: [
          { m_c: 50, m_cws: 250, m_cs: 200 }, // 33.333%
          { m_c: 50, m_cws: 240, m_cs: 200 }, // M_w=40, M_s=150 → 26.667%
        ],
      }),
    );
    expect(r.summary.w).toBe(30);
  });

  it("treats 60 °C drying as VALID for gypseous/sabkha soils (ASTM D2216), not a warning", () => {
    const r = calcMoisture(MoistureRawSchema.parse({ ...KA, oven_temp_c: 60 }));
    const oven = r.gates.find((g) => g.id === "oven");
    expect(oven?.severity).toBe("info");
    expect(r.gates.some((g) => g.severity === "warning" && g.id === "oven")).toBe(false);
  });

  it("still warns on a genuinely out-of-range temperature (e.g. 130 °C)", () => {
    const r = calcMoisture(MoistureRawSchema.parse({ ...KA, oven_temp_c: 130 }));
    expect(r.gates.some((g) => g.id === "oven" && g.severity === "warning")).toBe(true);
  });

  it("at the standard 110 °C, advises the 60 °C option for gypseous/sabkha soils", () => {
    const r = calcMoisture(MoistureRawSchema.parse({ ...KA, oven_temp_c: 110 }));
    expect(r.gates.some((g) => g.id === "oven_gypsum" && g.severity === "info")).toBe(true);
  });

  it("warns when specimen mass is below the D2216 §8.2 minimum", () => {
    const r = calcMoisture(
      MoistureRawSchema.parse({
        method: "B",
        max_particle_size_mm: 19.0, // requires 2.5 kg for Method B
        determinations: [{ m_c: 50, m_cws: 250, m_cs: 200 }], // moist ≈ 200 g << 2500 g
      }),
    );
    expect(r.gates.some((g) => g.id.endsWith("_mass") && g.severity === "warning")).toBe(true);
  });
});
