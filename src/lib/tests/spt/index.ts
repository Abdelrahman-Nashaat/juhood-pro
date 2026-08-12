import type { TestDefinition } from "../types";
import { SptRawSchema, type SptRaw } from "./schema";
import { calcSpt } from "./calc";

export const sptDefinition: TestDefinition<SptRaw> = {
  key: "spt",
  labelAr: "اختبار الاختراق القياسي (SPT)",
  labelEn: "Standard Penetration Test",
  icon: "Drill",
  category: "soil_field",
  standards: [
    { id: "ASTM D1586", label: "ASTM D1586 — الاختراق القياسي وأخذ عينات التربة بالآخذة المشقوقة" },
    { id: "BS EN ISO 22476-3", label: "BS EN ISO 22476-3 — الاختراق القياسي (النسخة الأوروبية)" },
  ],
  defaultStandard: "ASTM D1586",
  schema: SptRawSchema,
  calc: calcSpt,
};

export { calcSpt } from "./calc";
export type { SptIntervalResult } from "./calc";
export { sptProfileChartOption } from "./chart";
export { SptRawSchema } from "./schema";
export type { SptRaw, SptInterval, SptIncrement } from "./schema";
