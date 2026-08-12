import type { TestKey } from "@/lib/types";
import type { TestDefinition } from "./types";
import { moistureDefinition } from "./moisture";
import { proctorDefinition } from "./proctor";
import { sieveDefinition } from "./sieve";
import { atterbergDefinition } from "./atterberg";
import { fieldDensityDefinition } from "./field_density";
import { cbrDefinition } from "./cbr";
import { plateLoadDefinition } from "./plate_load";
import { chemicalDefinition } from "./chemical";
import { sptDefinition } from "./spt";

// Built modules only — a test_key absent here is not yet implemented/verified.
// Definitions are type-erased into the registry (their concrete raw type is recovered
// by parsing with `def.schema` before calling `def.calc`).
export const TEST_REGISTRY: Partial<Record<TestKey, TestDefinition>> = {
  moisture: moistureDefinition as unknown as TestDefinition,
  proctor: proctorDefinition as unknown as TestDefinition,
  sieve: sieveDefinition as unknown as TestDefinition,
  atterberg: atterbergDefinition as unknown as TestDefinition,
  field_density: fieldDensityDefinition as unknown as TestDefinition,
  cbr: cbrDefinition as unknown as TestDefinition,
  plate_load: plateLoadDefinition as unknown as TestDefinition,
  chemical: chemicalDefinition as unknown as TestDefinition,
  spt: sptDefinition as unknown as TestDefinition,
};

export function getTestDefinition(key: string): TestDefinition | undefined {
  return TEST_REGISTRY[key as TestKey];
}

export const BUILT_TEST_KEYS = Object.keys(TEST_REGISTRY) as TestKey[];
