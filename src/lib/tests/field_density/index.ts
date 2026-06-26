import type { TestDefinition } from "../types";
import { FieldDensityRawSchema, type FieldDensityRaw } from "./schema";
import { calcFieldDensity } from "./calc";

export const fieldDensityDefinition: TestDefinition<FieldDensityRaw> = {
  key: "field_density",
  labelAr: "الكثافة الحقلية",
  labelEn: "Field Density",
  icon: "Gauge",
  category: "soil_field",
  standards: [
    { id: "ASTM D1556", label: "ASTM D1556 — المخروط الرملي" },
    { id: "ASTM D6938", label: "ASTM D6938 — الجهاز النووي" },
  ],
  defaultStandard: "ASTM D1556",
  schema: FieldDensityRawSchema,
  calc: calcFieldDensity,
  references: [
    { relation: "proctor_ref", sourceTestKey: "proctor", required: false, labelAr: "اختبار بروكتور المرجعي", pick: (s) => ({ mdd: (s.mdd_corrected ?? s.mdd) as number }) },
  ],
};

export { calcFieldDensity } from "./calc";
export { FieldDensityRawSchema } from "./schema";
export type { FieldDensityRaw } from "./schema";
