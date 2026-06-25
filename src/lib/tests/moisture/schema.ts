import { z } from "zod";

// One moisture determination (ASTM D2216): the three masses the technician weighs.
export const MoistureDeterminationSchema = z.object({
  container_id: z.string().trim().optional().default(""),
  m_c: z.number().nonnegative(),   // mass of empty container (g)
  m_cws: z.number().nonnegative(), // mass of container + moist specimen (g)
  m_cs: z.number().nonnegative(),  // mass of container + oven-dry specimen (g)
});

export const MoistureRawSchema = z.object({
  method: z.enum(["A", "B"]).default("B"),          // reporting precision: A→1%, B→0.1%
  oven_temp_c: z.number().default(110),
  max_particle_size_mm: z.number().positive().nullable().optional(),
  determinations: z.array(MoistureDeterminationSchema).min(1, "أدخل قراءة واحدة على الأقل"),
});

export type MoistureRaw = z.infer<typeof MoistureRawSchema>;
export type MoistureDetermination = z.infer<typeof MoistureDeterminationSchema>;
