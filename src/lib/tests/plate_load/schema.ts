import { z } from "zod";

export const PltStageSchema = z.object({
  load_kN: z.number().nonnegative(),
  settlement_mm: z.number().nonnegative(),
});

export const PlateLoadRawSchema = z.object({
  standard: z.string().default("IS 1888"),
  plate_shape: z.enum(["circular", "square"]).default("circular"),
  plate_size_m: z.number().positive().default(0.3),       // diameter or side
  fs: z.number().positive().default(2.5),
  ref_settlement_mm: z.number().positive().default(1.25),
  soil_type: z.enum(["cohesionless", "cohesive"]).default("cohesionless"),
  foundation_width_m: z.number().positive().nullable().optional(),
  design_pressure_kpa: z.number().positive().nullable().optional(),
  design_settlement_mm: z.number().positive().nullable().optional(),
  ultimate_method: z.enum(["settlement_criterion", "manual"]).default("settlement_criterion"),
  failure_settlement_fraction: z.number().positive().default(0.1), // 0.1·plate (ASTM) or 0.2 (IS)
  q_ult_manual_kpa: z.number().positive().nullable().optional(),   // double-tangent / log-log read
  stages: z.array(PltStageSchema).min(2, "أدخل مرحلتي تحميل على الأقل"),
});

export type PlateLoadRaw = z.infer<typeof PlateLoadRawSchema>;
