import { describe, it, expect } from "vitest";
import { performedLabel } from "./performed-label";

/**
 * These cover the one link in the chain that no query can check: what the client actually
 * READS on the certificate and on the page their phone opens. The rest of the chain is
 * verified elsewhere — the snapshot write by types, and `verify_certificate` returning the
 * key by querying production directly.
 */
describe("performedLabel", () => {
  it("a single-test certificate shows its one date", () => {
    expect(performedLabel({ performed_date: "2026-07-15" })).toBe("15/07/2026");
  });

  it("a study run over several days states the span, not one day", () => {
    const label = performedLabel({
      report_tests: [{ performed_date: "2026-07-20" }, { performed_date: "2026-07-03" }, { performed_date: "2026-07-11" }],
    });
    expect(label).toBe("03/07/2026 — 20/07/2026");
  });

  it("a study whose tests all ran the same day shows one date, not a span of itself", () => {
    expect(performedLabel({ report_tests: [{ performed_date: "2026-07-03" }, { performed_date: "2026-07-03" }] }))
      .toBe("03/07/2026");
  });

  it("the single-test date wins over report_tests when both are present", () => {
    expect(performedLabel({ performed_date: "2026-07-15", report_tests: [{ performed_date: "2026-01-01" }] }))
      .toBe("15/07/2026");
  });

  it("certificates issued before this field existed return null — never a fabricated date", () => {
    // The document renders «—» for null. Backfilling from the live test would rewrite an
    // attestation, which is the one thing a certificate must never do.
    expect(performedLabel({})).toBeNull();
    expect(performedLabel(null)).toBeNull();
    expect(performedLabel({ performed_date: null, report_tests: [] })).toBeNull();
  });

  it("partial data in a study: the tests that carry a date still speak", () => {
    expect(performedLabel({ report_tests: [{ performed_date: null }, { performed_date: "2026-07-09" }] }))
      .toBe("09/07/2026");
  });
});
