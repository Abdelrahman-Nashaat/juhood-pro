import type { TestDefinition } from "../types";
import { CbrRawSchema, type CbrRaw } from "./schema";
import { calcCbr } from "./calc";

export const cbrDefinition: TestDefinition<CbrRaw> = {
  key: "cbr",
  labelAr: "نسبة تحمّل كاليفورنيا (CBR)",
  labelEn: "California Bearing Ratio",
  icon: "Activity",
  category: "soil_lab",
  standards: [
    { id: "ASTM D1883", label: "ASTM D1883 — CBR مخبري" },
    { id: "AASHTO T193", label: "AASHTO T193" },
  ],
  defaultStandard: "ASTM D1883",
  schema: CbrRawSchema,
  calc: calcCbr,
};

export { calcCbr } from "./calc";
export { cbrChartOption } from "./chart";
export { CbrRawSchema } from "./schema";
export type { CbrRaw } from "./schema";
