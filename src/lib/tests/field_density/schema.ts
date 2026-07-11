import { z } from "zod";

export const FieldDensityRawSchema = z.object({
  method: z.enum(["sand_cone", "nuclear"]).default("sand_cone"),
  standard: z.string().default("ASTM D1556"),
  // Sand cone
  sand_density_g_cm3: z.number().positive().nullable().optional(), // calibrated sand bulk density
  cone_sand_mass_g: z.number().nonnegative().nullable().optional(), // sand filling cone + base plate
  sand_before_g: z.number().nonnegative().nullable().optional(),    // jar+cone+sand before
  sand_after_g: z.number().nonnegative().nullable().optional(),     // jar+cone+sand after
  wet_soil_mass_g: z.number().nonnegative().nullable().optional(),  // excavated wet soil
  // Nuclear (direct wet density)
  wet_density_g_cm3: z.number().positive().nullable().optional(),
  // Moisture (from D2216 or nuclear probe) — REQUIRED: without it ρd silently equals ρt.
  w_percent: z.number("أدخل نسبة الرطوبة w% — بدونها لا يمكن حساب الكثافة الجافة").min(0, "نسبة الرطوبة لا تكون سالبة"),
  // Compliance — MDD snapshotted from the source Proctor (frozen value)
  mdd_ref: z.number().positive().nullable().optional(),
  mdd_source_test_id: z.string().nullable().optional(),
  required_rc_percent: z.number().positive().nullable().optional(),
});

export type FieldDensityRaw = z.infer<typeof FieldDensityRawSchema>;
