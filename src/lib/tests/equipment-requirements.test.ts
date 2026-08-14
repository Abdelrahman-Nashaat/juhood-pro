import { describe, it, expect } from "vitest";
import { evaluateEquipmentGate, REQUIRED_EQUIPMENT } from "./equipment-requirements";
import type { LinkedInstrument } from "./equipment-requirements";

const inst = (category: string, cal_at_test: LinkedInstrument["cal_at_test"], code = category): LinkedInstrument => ({
  equipment_id: code, code, category, cal_at_test,
});

describe("equipment calibration gate (anchored to the performed date)", () => {
  it("blocks when a required category has no linked instrument", () => {
    const g = evaluateEquipmentGate("moisture", [inst("balance", "in_date")]); // oven missing
    expect(g.blocked).toBe(true);
    expect(g.results.find((r) => r.requirement.id === "oven")?.status).toBe("missing");
    expect(g.results.find((r) => r.requirement.id === "balance")?.status).toBe("ok");
  });

  it("passes when every required category was in calibration that day", () => {
    const g = evaluateEquipmentGate("moisture", [inst("balance", "in_date"), inst("oven", "in_date")]);
    expect(g.blocked).toBe(false);
    expect(g.reasons).toEqual([]);
  });

  it("blocks when a linked required instrument had lapsed by the test date", () => {
    const g = evaluateEquipmentGate("moisture", [inst("balance", "in_date"), inst("oven", "lapsed")]);
    expect(g.blocked).toBe(true);
    expect(g.results.find((r) => r.requirement.id === "oven")?.status).toBe("untraceable");
  });

  it("blocks when the test carries no performed date at all", () => {
    const g = evaluateEquipmentGate("moisture", [inst("balance", "unknown_date"), inst("oven", "unknown_date")]);
    expect(g.blocked).toBe(true);
    expect(g.results.every((r) => r.status === "untraceable")).toBe(true);
  });

  it("treats not_required (e.g. a non-calibrated apparatus) as satisfying its category", () => {
    const g = evaluateEquipmentGate("sieve", [inst("balance", "in_date"), inst("sieve_set", "not_required")]);
    expect(g.blocked).toBe(false);
  });

  it("anyOf group: field density satisfied by either sand cone or nuclear gauge", () => {
    const sand = evaluateEquipmentGate("field_density", [inst("balance", "in_date"), inst("sand_cone", "in_date")]);
    const nuke = evaluateEquipmentGate("field_density", [inst("balance", "in_date"), inst("nuclear_gauge", "in_date")]);
    expect(sand.blocked).toBe(false);
    expect(nuke.blocked).toBe(false);
  });

  it("anyOf group: one dead instrument does not sink the group if a sibling is in-date", () => {
    const g = evaluateEquipmentGate("field_density", [
      inst("balance", "in_date"), inst("sand_cone", "lapsed"), inst("nuclear_gauge", "in_date"),
    ]);
    expect(g.blocked).toBe(false);
  });

  it("plate load needs only a calibrated load device (no balance)", () => {
    const g = evaluateEquipmentGate("plate_load", [inst("proving_ring", "in_date")]);
    expect(g.blocked).toBe(false);
  });

  it("a blocked reason names the instrument and why — not just «غير سارية»", () => {
    const g = evaluateEquipmentGate("moisture", [inst("balance", "in_date"), inst("oven", "no_record", "JPR-EQ-00007")]);
    const reason = g.reasons.join(" | ");
    expect(reason).toContain("JPR-EQ-00007");
    expect(reason).toContain("لا سجل معايرة");
  });

  it("an unlisted instrument category neither helps nor blocks", () => {
    const g = evaluateEquipmentGate("plate_load", [inst("proving_ring", "in_date"), inst("oven", "lapsed")]);
    expect(g.blocked).toBe(false);
  });

  it("every test key has at least one requirement defined", () => {
    for (const key of Object.keys(REQUIRED_EQUIPMENT) as (keyof typeof REQUIRED_EQUIPMENT)[]) {
      expect(REQUIRED_EQUIPMENT[key].length).toBeGreaterThan(0);
    }
  });
});
