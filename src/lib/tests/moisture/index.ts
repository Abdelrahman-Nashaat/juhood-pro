import type { TestDefinition } from "../types";
import { MoistureRawSchema, type MoistureRaw } from "./schema";
import { calcMoisture } from "./calc";

export const moistureDefinition: TestDefinition<MoistureRaw> = {
  key: "moisture",
  labelAr: "محتوى الرطوبة",
  labelEn: "Moisture Content",
  icon: "Droplets",
  category: "soil_lab",
  standards: [
    { id: "ASTM D2216-19 (B)", label: "ASTM D2216 — الطريقة B (±0.1%)", description: "تقرير لأقرب 0.1%" },
    { id: "ASTM D2216-19 (A)", label: "ASTM D2216 — الطريقة A (±1%)", description: "تقرير لأقرب 1%" },
  ],
  defaultStandard: "ASTM D2216-19 (B)",
  schema: MoistureRawSchema,
  calc: calcMoisture,
};

export { calcMoisture } from "./calc";
export { MoistureRawSchema } from "./schema";
export type { MoistureRaw } from "./schema";
