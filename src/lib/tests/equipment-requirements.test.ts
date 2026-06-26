import { describe, it, expect } from "vitest";
import { evaluateEquipmentGate, REQUIRED_EQUIPMENT, isUsableCalibration } from "./equipment-requirements";
import type { LinkedInstrument } from "./equipment-requirements";

const inst = (category: string, cal_status: LinkedInstrument["cal_status"], id = category): LinkedInstrument => ({
  equipment_id: id, category, cal_status,
});

describe("equipment calibration gate", () => {
  it("blocks when a required category has no linked instrument", () => {
    const g = evaluateEquipmentGate("moisture", [inst("balance", "valid")]); // oven missing
    expect(g.blocked).toBe(true);
    expect(g.results.find((r) => r.requirement.id === "oven")?.status).toBe("missing");
    expect(g.results.find((r) => r.requirement.id === "balance")?.status).toBe("ok");
  });

  it("passes when every required category has an in-date instrument", () => {
    const g = evaluateEquipmentGate("moisture", [inst("balance", "valid"), inst("oven", "due_soon")]);
    expect(g.blocked).toBe(false);
    expect(g.reasons).toEqual([]);
  });

  it("blocks when a linked required instrument is overdue", () => {
    const g = evaluateEquipmentGate("moisture", [inst("balance", "valid"), inst("oven", "overdue")]);
    expect(g.blocked).toBe(true);
    expect(g.results.find((r) => r.requirement.id === "oven")?.status).toBe("expired");
  });

  it("treats not_required (e.g. a non-calibrated apparatus) as usable", () => {
    const g = evaluateEquipmentGate("sieve", [inst("balance", "valid"), inst("sieve_set", "not_required")]);
    expect(g.blocked).toBe(false);
  });

  it("anyOf group: field density satisfied by either sand cone or nuclear gauge", () => {
    const sand = evaluateEquipmentGate("field_density", [inst("balance", "valid"), inst("sand_cone", "valid")]);
    const nuke = evaluateEquipmentGate("field_density", [inst("balance", "valid"), inst("nuclear_gauge", "valid")]);
    expect(sand.blocked).toBe(false);
    expect(nuke.blocked).toBe(false);
  });

  it("plate load needs only a calibrated load device (no balance)", () => {
    const g = evaluateEquipmentGate("plate_load", [inst("proving_ring", "valid")]);
    expect(g.blocked).toBe(false);
  });

  it("every test key has at least one requirement defined", () => {
    for (const key of Object.keys(REQUIRED_EQUIPMENT) as (keyof typeof REQUIRED_EQUIPMENT)[]) {
      expect(REQUIRED_EQUIPMENT[key].length).toBeGreaterThan(0);
    }
  });

  it("usability: overdue and none are not usable; valid/due_soon/not_required are", () => {
    expect(isUsableCalibration("valid")).toBe(true);
    expect(isUsableCalibration("due_soon")).toBe(true);
    expect(isUsableCalibration("not_required")).toBe(true);
    expect(isUsableCalibration("overdue")).toBe(false);
    expect(isUsableCalibration("none")).toBe(false);
  });
});
