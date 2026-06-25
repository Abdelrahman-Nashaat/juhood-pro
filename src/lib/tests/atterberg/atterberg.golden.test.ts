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
});
