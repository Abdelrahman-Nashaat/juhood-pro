import { z } from "zod";

/** One time–settlement reading within a load stage (slow/maintained-load procedure). */
export const PltTimeReadingSchema = z.object({
  t_min: z.number().nonnegative(),
  s_mm: z.number().nonnegative(),
});

export const PltStageSchema = z.object({
  /** Direct applied load. Optional when the field sheet records proving-ring divisions. */
  load_kN: z.number().nonnegative().nullable().optional(),
  /** Proving-ring / load-cell dial reading (divisions) — × ring_factor_kN_per_div. */
  ring_div: z.number().nonnegative().nullable().optional(),
  /** Pre-averaged settlement (legacy single-dial path). */
  settlement_mm: z.number().nonnegative().nullable().optional(),
  /** Per-gauge dial readings (2–4 gauges); the stage settlement is their mean. */
  gauge_readings_mm: z.array(z.number().nonnegative().nullable()).nullable().optional(),
  /** Optional settlement–time readings for this stage (سجل الزمن). */
  time_settlement: z.array(PltTimeReadingSchema).nullable().optional(),
});

/** Unloading-cycle stage (decreasing load down to 0). */
export const PltUnloadStageSchema = z.object({
  load_kN: z.number().nonnegative().nullable().optional(),
  ring_div: z.number().nonnegative().nullable().optional(),
  settlement_mm: z.number().nonnegative().nullable().optional(),
  gauge_readings_mm: z.array(z.number().nonnegative().nullable()).nullable().optional(),
});

export const PlateLoadRawSchema = z.object({
  standard: z.string().default("IS 1888"),
  plate_shape: z.enum(["circular", "square"]).default("circular"),
  plate_size_m: z.number().positive().default(0.3),       // diameter or side
  /** Loading procedure: slow (maintained load, time readings) vs quick. */
  procedure: z.enum(["slow", "quick"]).default("quick"),
  /** Number of settlement dial gauges installed (2–4 typical; 1 = direct settlement). */
  gauge_count: z.number().int().min(1).max(4).nullable().optional(),
  /** kN per dial division, from the ring/load-cell calibration certificate. */
  ring_factor_kN_per_div: z.number().positive().nullable().optional(),
  ring_capacity_kN: z.number().positive().nullable().optional(),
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
  /** Optional unloading cycle (elastic/permanent settlement split). */
  unload_stages: z.array(PltUnloadStageSchema).nullable().optional(),

  // ── Field-sheet metadata (proto_65_11 GeoSystem-parity خانات) — report header/archive only,
  //    deliberately outside every computation. All optional (user rule: optional stays optional).
  seating_load_kpa: z.number().nonnegative().nullable().optional(),
  load_increment_kpa: z.number().positive().nullable().optional(),
  hold_time_min: z.number().nonnegative().nullable().optional(),
  jack_capacity_kn: z.number().positive().nullable().optional(),
  loading_system: z.string().trim().max(120).nullable().optional(),
  gauge_precision_mm: z.number().positive().nullable().optional(),
  test_depth_m: z.number().nonnegative().nullable().optional(),
  foundation_depth_m: z.number().nonnegative().nullable().optional(),
  soil_cohesion_kpa: z.number().nonnegative().nullable().optional(),
  soil_friction_deg: z.number().min(0).max(60).nullable().optional(),
  soil_unit_weight_kn_m3: z.number().positive().nullable().optional(),
});

export type PlateLoadRaw = z.infer<typeof PlateLoadRawSchema>;
