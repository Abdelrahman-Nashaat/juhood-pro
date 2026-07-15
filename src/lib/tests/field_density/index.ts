import type { TestDefinition } from "../types";
import { FieldDensityRawSchema, type FieldDensityRaw } from "./schema";
import { calcFieldDensity } from "./calc";
import type { ZodType } from "zod";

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
  schema: FieldDensityRawSchema as unknown as ZodType<FieldDensityRaw>,
  calc: calcFieldDensity,
  references: [
    {
      relation: "proctor_ref",
      sourceTestKey: "proctor",
      required: false,
      labelAr: "اختبار بروكتور المرجعي",
      pick: (s) => ({
        mdd: (s.mdd_corrected ?? s.mdd) as number,
        omc: (s.omc_corrected ?? s.omc) as number | null,
      }),
    },
  ],
};

export { calcFieldDensity } from "./calc";
export type { FieldDensityPointResult } from "./calc";
export { FieldDensityRawSchema, FieldDensityPointSchema } from "./schema";
export type { FieldDensityRaw, FieldDensityPoint } from "./schema";
