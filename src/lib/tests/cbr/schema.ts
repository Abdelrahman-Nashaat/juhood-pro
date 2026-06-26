import { z } from "zod";

export const CbrPointSchema = z.object({
  penetration_mm: z.number().nonnegative(),
  load_kN: z.number().nonnegative(),
});

export const CbrRawSchema = z.object({
  standard: z.string().default("ASTM D1883"),
  piston_area_mm2: z.number().positive().default(1935), // 3 in²
  zero_offset_mm: z.number().min(0).default(0),         // P0 (tangent-shift correction)
  soaked: z.boolean().default(false),
  swell_change_mm: z.number().nullable().optional(),    // dL over the 96 h soak
  specimen_height_mm: z.number().positive().default(116.43),
  points: z.array(CbrPointSchema).min(2, "أدخل نقطتي اختراق على الأقل"),
});

export type CbrRaw = z.infer<typeof CbrRawSchema>;
