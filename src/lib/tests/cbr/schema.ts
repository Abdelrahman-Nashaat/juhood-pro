import { z } from "zod";

export const CbrPointSchema = z.object({
  penetration_mm: z.number().nonnegative(),
  /** Direct piston load. Optional when the field sheet records proving-ring divisions instead. */
  load_kN: z.number().nonnegative().nullable().optional(),
  /** Proving-ring dial reading (divisions) — converted via ring_factor_kN_per_div. */
  ring_div: z.number().nonnegative().nullable().optional(),
});

export const CbrRawSchema = z.object({
  standard: z.string().default("ASTM D1883"),
  piston_area_mm2: z.number().positive().default(1935), // 3 in²
  /** kN per dial division, from the ring's calibration certificate (ASTM E74). */
  ring_factor_kN_per_div: z.number().positive().nullable().optional(),
  zero_offset_mm: z.number().min(0).default(0),         // P0 (tangent-shift correction)
  soaked: z.boolean().default(false),
  swell_change_mm: z.number().nullable().optional(),    // dL over the 96 h soak
  specimen_height_mm: z.number().positive().default(116.43),
  /** D1883 §9: set true only after a rerun confirmed CBR@0.2in > CBR@0.1in — 0.2in then governs. */
  rerun_confirmed: z.boolean().default(false),
  points: z.array(CbrPointSchema).min(2, "أدخل نقطتي اختراق على الأقل"),
});

export type CbrRaw = z.infer<typeof CbrRawSchema>;
