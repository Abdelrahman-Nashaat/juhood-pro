import type { TestDefinition } from "../types";
import { SieveRawSchema, type SieveRaw } from "./schema";
import { calcSieve } from "./calc";

export const sieveDefinition: TestDefinition<SieveRaw> = {
  key: "sieve",
  labelAr: "التحليل المنخلي (التدرّج الحبيبي)",
  labelEn: "Sieve Analysis",
  icon: "Layers",
  category: "soil_lab",
  standards: [
    { id: "ASTM D6913", label: "ASTM D6913 — تدرّج التربة (منخلي)" },
    { id: "ASTM C136", label: "ASTM C136 — تدرّج الركام" },
    { id: "AASHTO T27", label: "AASHTO T27 — تدرّج الركام" },
  ],
  defaultStandard: "ASTM D6913",
  schema: SieveRawSchema,
  calc: calcSieve,
};

export { calcSieve } from "./calc";
export { sieveChartOption } from "./chart";
export { SieveRawSchema } from "./schema";
export type { SieveRaw } from "./schema";
