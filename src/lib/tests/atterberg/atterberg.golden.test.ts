import { describe, it, expect } from "vitest";
import { calcAtterberg } from "./calc";
import { AtterbergRawSchema } from "./schema";
import { trustViolations } from "../trust";

// container masses giving water content w%: m_c=0, m_cs=100, m_cws=100+w
const trial = (blows: number, w: number) => ({ blows, m_c: 0, m_cs: 100, m_cws: 100 + w });
const pl = (w: number) => ({ m_c: 0, m_cs: 100, m_cws: 100 + w });

describe("Atterberg limits (ASTM D4318) — known answers", () => {
  it("one-point LL: w=35.7%, N=27 → LL=36", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "B", ll_trials: [trial(27, 35.7)], pl_trials: [pl(22), pl(22)],
    }));
    expect(r.summary.ll).toBe(36);
    expect(r.summary.pl).toBe(22);
    expect(r.summary.pi).toBe(14);
  });

  it("multipoint flow line: points (15,39),(25,35.38),(35,33) → LL=35, flow index≈16.3", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "A", ll_trials: [trial(15, 39.0), trial(25, 35.38), trial(35, 33.0)], pl_trials: [pl(22), pl(22)],
    }));
    expect(r.summary.ll).toBe(35);
    expect(r.summary.pi).toBe(13); // 35 − 22
    expect(r.summary.flow_index as number).toBeCloseTo(16.3, 1);
  });

  it("reports NP when PL ≥ LL", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "B", ll_trials: [trial(25, 20)], pl_trials: [pl(25)],
    }));
    expect(r.summary.pi).toBe("NP");
  });

  it("hands LL/PI to the classification engine → CL for a fine clay with gradation", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "A", ll_trials: [trial(15, 39.0), trial(25, 35.38), trial(35, 33.0)], pl_trials: [pl(22), pl(22)],
      classify: true, gradation: { fines: 80, gravel: 0, sand: 20 },
    }));
    const uscs = r.fields.find((f) => f.key === "uscs");
    expect(uscs?.value).toBe("CL");
  });

  it("certified outputs satisfy the trust invariant", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "A", ll_trials: [trial(15, 39.0), trial(25, 35.38), trial(35, 33.0)], pl_trials: [pl(22), pl(22)],
    }));
    expect(trustViolations(r)).toEqual([]);
  });

  it("NP silty sand still classifies: SM + an AASHTO group (D2487 PI=0 path)", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "B", ll_trials: [trial(25, 20)], pl_trials: [pl(25)], // PL ≥ LL → NP
      classify: true, gradation: { fines: 20, gravel: 5, sand: 75 },
    }));
    expect(r.summary.pi).toBe("NP");
    expect(r.fields.find((f) => f.key === "uscs")?.value).toBe("SM");
    const aashto = r.fields.find((f) => f.key === "aashto");
    expect(String(aashto?.value ?? "").startsWith("A-")).toBe(true);
    expect(trustViolations(r)).toEqual([]);
  });

  it("NP silt (fines ≥ 50) → ML per D2487 nonplastic fines", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "B", ll_trials: [trial(25, 30)], pl_trials: [pl(32)],
      classify: true, gradation: { fines: 60, gravel: 5, sand: 35 },
    }));
    expect(r.summary.pi).toBe("NP");
    expect(r.fields.find((f) => f.key === "uscs")?.value).toBe("ML");
  });

  it("an NP verdict without a single valid trial must NOT classify (garbage input guard)", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      // ms = m_cs − m_c = 0 → NaN water content → all trials filtered out
      ll_method: "B", ll_trials: [{ blows: 25, m_c: 100, m_cs: 100, m_cws: 100 }],
      pl_trials: [{ m_c: 100, m_cs: 100, m_cws: 100 }],
      classify: true, gradation: { fines: 20, gravel: 5, sand: 75 },
    }));
    expect(r.fields.find((f) => f.key === "uscs")).toBeUndefined();
    expect(r.fields.find((f) => f.key === "aashto")).toBeUndefined();
  });

  it("clean sand without Cu/Cc yields no unfounded W/P symbol and raises the uscs_cucc gate", () => {
    const r = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "B", ll_trials: [trial(25, 20)], pl_trials: [pl(25)],
      classify: true, gradation: { fines: 4, gravel: 6, sand: 90 },
    }));
    expect(r.fields.find((f) => f.key === "uscs")).toBeUndefined();
    expect(r.gates.some((g) => g.id === "uscs_cucc")).toBe(true);

    const withCu = calcAtterberg(AtterbergRawSchema.parse({
      ll_method: "B", ll_trials: [trial(25, 20)], pl_trials: [pl(25)],
      classify: true, gradation: { fines: 4, gravel: 6, sand: 90, cu: 3, cc: 1 },
    }));
    expect(withCu.fields.find((f) => f.key === "uscs")?.value).toBe("SP");
    expect(withCu.gates.some((g) => g.id === "uscs_cucc")).toBe(false);
  });
});
