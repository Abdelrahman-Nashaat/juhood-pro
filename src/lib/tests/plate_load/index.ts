import type { TestDefinition } from "../types";
import { PlateLoadRawSchema, type PlateLoadRaw } from "./schema";
import { calcPlateLoad } from "./calc";

export const plateLoadDefinition: TestDefinition<PlateLoadRaw> = {
  key: "plate_load",
  labelAr: "اختبار قرص التحميل (تحميل الصفيحة)",
  labelEn: "Plate Load Test",
  icon: "ArrowDownToLine",
  category: "soil_field",
  standards: [
    // نموذج المختبر المعتمد يستشهد بـ ASTM D-1196 (والمخطط يذكر BS 1377 Part 9 أيضًا).
    { id: "ASTM D1196", label: "ASTM D1196 — تحميل غير متكرر بحمل ثابت (نموذج المختبر)" },
    { id: "BS 1377-9", label: "BS 1377-9" },
    { id: "IS 1888", label: "IS 1888 — تحميل الصفيحة" },
    { id: "ASTM D1194", label: "ASTM D1194 (مسحوبة)" },
  ],
  defaultStandard: "ASTM D1196",
  schema: PlateLoadRawSchema,
  calc: calcPlateLoad,
};

export { calcPlateLoad, FOOTING_TYPE_AR, FOOTING_TYPE_EN } from "./calc";
export { plateLoadChartOption } from "./chart";
export { PlateLoadRawSchema } from "./schema";
export type { PlateLoadRaw, PltFootingCheck, PltInterval } from "./schema";
