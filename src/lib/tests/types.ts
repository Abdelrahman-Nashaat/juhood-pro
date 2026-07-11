import "@/lib/zod-ar";
import type { ZodType } from "zod";
import type { TestKey, TrustTier } from "@/lib/types";

/** A selectable standard / method for a test (e.g. ASTM D698 Method A). `id` is stored in tests.standard. */
export type StandardOption = {
  id: string;
  label: string;
  description?: string;
};

/**
 * One computed output value, carrying its trust metadata (Formula Trust Model).
 * Registry invariant (enforced by `trustViolations`): a Tier-A field MUST cite a primary
 * source; a `certified` field MUST be Tier A. Tier-B fields are shown with an estimate
 * label and are excluded from certificates.
 */
export type ComputedField = {
  key: string;
  labelAr: string;
  labelEn?: string;
  value: number | string | null;
  unit?: string;
  trust: TrustTier;
  citation?: string;   // required when trust === "A"
  certified?: boolean; // eligible to appear as a certified headline value
  note?: string;       // e.g. the Tier-B "estimate / not independently verified" caveat
};

/** A standard-defined validity / sanity gate. */
export type ValidityGate = {
  id: string;
  labelAr: string;
  severity: "error" | "warning" | "info";
  passed: boolean;
  detail?: string;
};

/** An ECharts option object + identity, built by a test definition. */
export type ChartPayload = { id: string; titleAr: string; option: Record<string, unknown> };

/** Result of a pure calc run. `summary` is the machine object persisted to tests.computed. */
export type CalcResult = {
  fields: ComputedField[];
  summary: Record<string, unknown>;
  gates: ValidityGate[];
  passed: boolean | null; // project-acceptance pass/fail, or null when not intrinsic to this test
  charts?: ChartPayload[];
};

/** A cross-test reference this test consumes — SNAPSHOTTED, not live (data-model decision D). */
export type TestReferenceSpec = {
  relation: string;       // matches test_links.relation, e.g. "proctor_ref"
  sourceTestKey: TestKey;
  required: boolean;
  labelAr: string;
  /** select the frozen fields to copy from the source test's computed.summary */
  pick: (sourceSummary: Record<string, unknown>) => Record<string, unknown>;
};

export type CalcContext = {
  /** frozen snapshots keyed by relation, e.g. { proctor_ref: { mdd: 1.95 } } */
  references?: Record<string, Record<string, unknown>>;
};

export type TestDefinition<TRaw = Record<string, unknown>> = {
  key: TestKey;
  labelAr: string;
  labelEn: string;
  icon: string;        // lucide icon name, resolved in the UI layer
  category: "soil_lab" | "soil_field" | "aggregate" | "chemical";
  standards: StandardOption[];
  defaultStandard: string;
  schema: ZodType<TRaw>;
  /** Pure calc. MUST tag every field with trust + (for Tier A) a primary-source citation. */
  calc: (raw: TRaw, ctx?: CalcContext) => CalcResult;
  references?: TestReferenceSpec[];
};
