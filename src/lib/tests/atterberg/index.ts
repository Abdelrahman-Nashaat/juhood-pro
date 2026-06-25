import type { TestDefinition } from "../types";
import { AtterbergRawSchema, type AtterbergRaw } from "./schema";
import { calcAtterberg } from "./calc";

export const atterbergDefinition: TestDefinition<AtterbergRaw> = {
  key: "atterberg",
  labelAr: "حدود أتربرغ",
  labelEn: "Atterberg Limits",
  icon: "Waves",
  category: "soil_lab",
  standards: [
    { id: "ASTM D4318 (A)", label: "ASTM D4318 — الطريقة A (متعددة النقاط)" },
    { id: "ASTM D4318 (B)", label: "ASTM D4318 — الطريقة B (نقطة واحدة)" },
  ],
  defaultStandard: "ASTM D4318 (A)",
  schema: AtterbergRawSchema,
  calc: calcAtterberg,
};

export { calcAtterberg } from "./calc";
export { plasticityChartOption, flowChartOption } from "./chart";
export { AtterbergRawSchema } from "./schema";
export type { AtterbergRaw } from "./schema";
