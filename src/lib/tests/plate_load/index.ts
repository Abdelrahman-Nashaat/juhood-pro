import type { TestDefinition } from "../types";
import { PlateLoadRawSchema, type PlateLoadRaw } from "./schema";
import { calcPlateLoad } from "./calc";

export const plateLoadDefinition: TestDefinition<PlateLoadRaw> = {
  key: "plate_load",
  labelAr: "اختبار تحميل الصفيحة",
  labelEn: "Plate Load Test",
  icon: "ArrowDownToLine",
  category: "soil_field",
  standards: [
    { id: "IS 1888", label: "IS 1888 — تحميل الصفيحة" },
    { id: "ASTM D1194", label: "ASTM D1194" },
    { id: "BS 1377-9", label: "BS 1377-9" },
  ],
  defaultStandard: "IS 1888",
  schema: PlateLoadRawSchema,
  calc: calcPlateLoad,
};

export { calcPlateLoad } from "./calc";
export { plateLoadChartOption } from "./chart";
export { PlateLoadRawSchema } from "./schema";
export type { PlateLoadRaw } from "./schema";
