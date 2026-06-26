import type { TestDefinition } from "../types";
import { ChemicalRawSchema, type ChemicalRaw } from "./schema";
import { calcChemical } from "./calc";

export const chemicalDefinition: TestDefinition<ChemicalRaw> = {
  key: "chemical",
  labelAr: "التحليل الكيميائي",
  labelEn: "Chemical Analysis",
  icon: "FlaskConical",
  category: "chemical",
  standards: [
    { id: "ASTM C1580 / ACI 318", label: "ASTM C1580 + ACI 318 (الكبريتات/التعرّض)" },
    { id: "TxDOT Tex-620-J", label: "Tex-620-J (كلوريد/كبريتات IC)" },
  ],
  defaultStandard: "ASTM C1580 / ACI 318",
  schema: ChemicalRawSchema,
  calc: calcChemical,
};

export { calcChemical } from "./calc";
export { ChemicalRawSchema } from "./schema";
export type { ChemicalRaw } from "./schema";
