import { describe, it, expect } from "vitest";
import { combineGateReasons, type GateSubject } from "./gate-reasons";
import { evaluateEquipmentGate, type LinkedInstrument } from "./equipment-requirements";
import type { TestKey } from "@/lib/types";

const inst = (category: string, cal_at_test: LinkedInstrument["cal_at_test"], code = category): LinkedInstrument => ({
  equipment_id: code, code, category, cal_at_test,
});

const subject = (testKey: TestKey, performed_date: string | null, linked: LinkedInstrument[]): GateSubject => ({
  performed_date,
  gate: evaluateEquipmentGate(testKey, linked),
});

describe("combineGateReasons", () => {
  it("an issuable test contributes nothing", () => {
    const m = new Map([["t1", subject("moisture", "2026-07-01", [inst("balance", "in_date"), inst("oven", "in_date")])]]);
    expect(combineGateReasons(m, () => "")).toEqual([]);
  });

  it("no performed date: one root-cause line, not one per requirement", () => {
    // Every calibrated instrument reads `unknown_date` in this state, so the naive version
    // would emit the same cause twice for moisture and N times for a bigger test.
    const m = new Map([["t1", subject("moisture", null, [inst("balance", "unknown_date"), inst("oven", "unknown_date")])]]);
    const r = combineGateReasons(m, () => "");
    expect(r).toHaveLength(1);
    expect(r[0]).toContain("تاريخ التنفيذ غير مسجّل");
  });

  it("no performed date AND an unlinked instrument: both are reported", () => {
    // "Not linked" is true regardless of the date, so suppressing it would hide half the work.
    const m = new Map([["t1", subject("moisture", null, [inst("balance", "unknown_date")])]]);
    const r = combineGateReasons(m, () => "");
    expect(r).toHaveLength(2);
    expect(r.join(" | ")).toContain("تاريخ التنفيذ غير مسجّل");
    expect(r.join(" | ")).toContain("فرن تجفيف");
  });

  it("a dated test reports the real calibration failure, naming the instrument", () => {
    const m = new Map([[
      "t1",
      subject("moisture", "2026-07-01", [inst("balance", "in_date"), inst("oven", "lapsed", "JPR-EQ-00009")]),
    ]]);
    const r = combineGateReasons(m, () => "");
    expect(r).toHaveLength(1);
    expect(r[0]).toContain("JPR-EQ-00009");
    expect(r[0]).toContain("منتهية");
  });

  it("a study attributes every reason to the test it came from", () => {
    const m = new Map<string, GateSubject>([
      ["a", subject("moisture", "2026-07-01", [inst("balance", "in_date"), inst("oven", "in_date")])],
      ["b", subject("moisture", null, [])],
      ["c", subject("plate_load", "2026-07-05", [inst("proving_ring", "lapsed", "JPR-EQ-00003")])],
    ]);
    const labels: Record<string, string> = { a: "محتوى رطوبة", b: "بروكتور", c: "قرص تحميل (JPR-S-1)" };
    const r = combineGateReasons(m, (id) => labels[id] ?? "");
    expect(r.some((x) => x.startsWith("محتوى رطوبة"))).toBe(false); // it passed
    expect(r.some((x) => x.startsWith("بروكتور: تاريخ التنفيذ غير مسجّل"))).toBe(true);
    expect(r.some((x) => x.startsWith("قرص تحميل (JPR-S-1): "))).toBe(true);
  });

  it("an empty label produces no stray colon", () => {
    const m = new Map([["t1", subject("moisture", null, [])]]);
    expect(combineGateReasons(m, () => "")[0].startsWith("تاريخ")).toBe(true);
  });

  it("an empty map is not a pass by accident — it simply has nothing to say", () => {
    // The caller must never hand this an empty map for a certificate that has tests;
    // evaluateTestTraceability throws for any requested id it could not resolve.
    expect(combineGateReasons(new Map(), () => "")).toEqual([]);
  });
});
