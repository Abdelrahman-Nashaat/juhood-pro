import { describe, it, expect } from "vitest";
import { calibrationAtDate, establishesTraceability, calibrationStatus, type CalibrationRecord } from "./equipment";

/**
 * The question under test: **was this instrument in calibration on the day the test was
 * performed** — not "is it in calibration today". The distinction is the whole point; the
 * system used to ask the second and print the answer on certificates.
 *
 * What these tests CANNOT prove: that `performed_date` is the real day the work was done.
 * That comes from whoever types it in. All this guarantees is that once a date is on the
 * record, the calibration verdict is anchored to it.
 */
const cal = (calibrated_at: string, due_at: string | null, id = calibrated_at): CalibrationRecord => ({
  id,
  calibrated_at,
  due_at,
});

describe("calibrationAtDate", () => {
  it("in-date when a record spans the performed date", () => {
    const r = calibrationAtDate(true, [cal("2026-01-01", "2027-01-01")], "2026-06-15");
    expect(r.status).toBe("in_date");
    expect(r.covering?.calibrated_at).toBe("2026-01-01");
  });

  it("THE FALSE PASS: expired at test time, re-calibrated afterwards → still blocked", () => {
    // Test run 2026-07-01 on a balance whose calibration died 2026-06-15. Re-calibrated
    // 2026-08-01. "Is it calibrated today?" says yes — and certifies an invalid result.
    const cals = [cal("2025-06-15", "2026-06-15"), cal("2026-08-01", "2027-08-01")];
    expect(calibrationAtDate(true, cals, "2026-07-01").status).toBe("lapsed");
    expect(calibrationStatus(true, "2027-08-01")).toBe("valid"); // what the old gate saw
  });

  it("THE FALSE BLOCK: valid at test time, lapsed since → certifiable", () => {
    // Work done correctly on 2026-06-01; the calibration expired 2026-07-01. Blocking this
    // is what teaches people to backdate.
    const r = calibrationAtDate(true, [cal("2025-07-01", "2026-07-01")], "2026-06-01");
    expect(r.status).toBe("in_date");
    expect(calibrationStatus(true, "2026-07-01")).toBe("overdue"); // what the old gate saw
  });

  it("a gap between two calibration cycles is lapsed, not covered", () => {
    const cals = [cal("2024-01-01", "2025-01-01"), cal("2026-01-01", "2027-01-01")];
    expect(calibrationAtDate(true, cals, "2025-06-01").status).toBe("lapsed");
  });

  it("no record at or before the date is no_record, even with a later one on file", () => {
    expect(calibrationAtDate(true, [cal("2026-01-01", "2027-01-01")], "2025-12-31").status).toBe("no_record");
    expect(calibrationAtDate(true, [], "2026-01-01").status).toBe("no_record");
  });

  it("an open-ended calibration (no due date) never establishes traceability", () => {
    // The 2020 row in this database would otherwise cover 2026 work forever.
    const r = calibrationAtDate(true, [cal("2020-01-01", null)], "2026-06-01");
    expect(r.status).toBe("lapsed");
    expect(r.covering).toBeNull();
    // and it agrees with the register view, which already called this "not calibrated"
    expect(calibrationStatus(true, null)).toBe("none");
  });

  it("boundary days are inclusive at both ends", () => {
    const c = [cal("2026-01-01", "2027-01-01")];
    expect(calibrationAtDate(true, c, "2026-01-01").status).toBe("in_date");
    expect(calibrationAtDate(true, c, "2027-01-01").status).toBe("in_date");
    expect(calibrationAtDate(true, c, "2026-12-31").status).toBe("in_date");
    expect(calibrationAtDate(true, c, "2027-01-02").status).toBe("lapsed");
  });

  it("picks the newest covering record when cycles overlap", () => {
    const cals = [cal("2026-01-01", "2027-01-01"), cal("2026-06-01", "2027-06-01")];
    expect(calibrationAtDate(true, cals, "2026-07-01").covering?.calibrated_at).toBe("2026-06-01");
  });

  it("input order does not change the verdict", () => {
    const a = [cal("2024-01-01", "2025-01-01"), cal("2026-01-01", "2027-01-01")];
    const asOf = "2026-06-01";
    expect(calibrationAtDate(true, a, asOf)).toEqual(calibrationAtDate(true, [...a].reverse(), asOf));
  });

  it("does not mutate the caller's array", () => {
    const cals = [cal("2024-01-01", "2025-01-01"), cal("2026-01-01", "2027-01-01")];
    const before = cals.map((c) => c.calibrated_at);
    calibrationAtDate(true, cals, "2026-06-01");
    expect(cals.map((c) => c.calibrated_at)).toEqual(before);
  });

  it("an instrument needing no calibration passes without records — and without a date", () => {
    expect(calibrationAtDate(false, [], "2026-06-01").status).toBe("not_required");
    expect(calibrationAtDate(false, [], null).status).toBe("not_required");
  });

  it("a missing performed date is unanswerable, never a pass", () => {
    const r = calibrationAtDate(true, [cal("2026-01-01", "2027-01-01")], null);
    expect(r.status).toBe("unknown_date");
    expect(establishesTraceability(r.status)).toBe(false);
  });

  it("only in_date and not_required establish traceability", () => {
    expect(establishesTraceability("in_date")).toBe(true);
    expect(establishesTraceability("not_required")).toBe(true);
    for (const s of ["lapsed", "no_record", "unknown_date"] as const) {
      expect(establishesTraceability(s)).toBe(false);
    }
  });
});
