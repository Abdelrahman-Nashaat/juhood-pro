import type { TestDefinition } from "../types";
import { ProctorRawSchema, type ProctorRaw } from "./schema";
import { calcProctor } from "./calc";

export const proctorDefinition: TestDefinition<ProctorRaw> = {
  key: "proctor",
  labelAr: "اختبار الدك (بروكتور)",
  labelEn: "Proctor Compaction",
  icon: "Mountain",
  category: "soil_lab",
  standards: [
    { id: "ASTM D698 (A)", label: "بروكتور قياسي ASTM D698 — A (قالب 4″، 3 طبقات، 25 ضربة)" },
    { id: "ASTM D698 (C)", label: "بروكتور قياسي ASTM D698 — C (قالب 6″، 3 طبقات، 56 ضربة)" },
    { id: "ASTM D1557 (A)", label: "بروكتور معدّل ASTM D1557 — A (قالب 4″، 5 طبقات، 25 ضربة)" },
    { id: "ASTM D1557 (C)", label: "بروكتور معدّل ASTM D1557 — C (قالب 6″، 5 طبقات، 56 ضربة)" },
    { id: "AASHTO T99", label: "AASHTO T99 (قياسي)" },
    { id: "AASHTO T180", label: "AASHTO T180 (معدّل)" },
  ],
  defaultStandard: "ASTM D698 (A)",
  schema: ProctorRawSchema,
  calc: calcProctor,
};

export { calcProctor } from "./calc";
export { proctorChartOption } from "./chart";
export { ProctorRawSchema } from "./schema";
export type { ProctorRaw } from "./schema";
