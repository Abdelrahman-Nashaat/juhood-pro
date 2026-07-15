import { z } from "zod";

/** One time–settlement reading within a load stage (slow/maintained-load procedure). */
export const PltTimeReadingSchema = z.object({
  t_min: z.number().nonnegative(),
  s_mm: z.number().nonnegative(),
});

/**
 * قراءة فترة زمنية داخل مرحلة تحميل/تفريغ كما تُدوَّن على كشف المختبر
 * (النموذج المعتمد: 0:30، 1:00، 2:00، 3:00، 6:00 دقيقة لكل مرحلة × عدادين).
 * هبوط المرحلة = متوسط عدادات آخر فترة (القراءة المستقرة).
 */
export const PltIntervalSchema = z.object({
  t_label: z.string().trim().max(12).nullable().optional(), // كما تُكتب على الورقة "0:30"
  t_min: z.number().nonnegative(),                          // بالدقائق (0:30 → 0.5)
  gauges: z.array(z.number().nonnegative().nullable()).max(4),
});

export const PltStageSchema = z.object({
  /** ضغط الجاك الهيدروليكي المقروء (MPa) — يُحوَّل حملًا عبر معايرة الجاك أو يُدخل الحمل مباشرة. */
  pressure_mpa: z.number().nonnegative().nullable().optional(),
  /** Direct applied load. Optional when the field sheet records pressure or proving-ring divisions. */
  load_kN: z.number().nonnegative().nullable().optional(),
  /** Proving-ring / load-cell dial reading (divisions) — × ring_factor_kN_per_div. */
  ring_div: z.number().nonnegative().nullable().optional(),
  /** Pre-averaged settlement (legacy single-dial path). */
  settlement_mm: z.number().nonnegative().nullable().optional(),
  /** Per-gauge dial readings (2–4 gauges); the stage settlement is their mean. */
  gauge_readings_mm: z.array(z.number().nonnegative().nullable()).nullable().optional(),
  /** قراءات الفترات الزمنية (عدادات × زمن) — نموذج الكشف الحقلي المعتمد. */
  intervals: z.array(PltIntervalSchema).nullable().optional(),
  /** Optional settlement–time readings for this stage (سجل الزمن، متوسط جاهز). */
  time_settlement: z.array(PltTimeReadingSchema).nullable().optional(),
});

/** Unloading-cycle stage (decreasing load down to 0). */
export const PltUnloadStageSchema = z.object({
  pressure_mpa: z.number().nonnegative().nullable().optional(),
  load_kN: z.number().nonnegative().nullable().optional(),
  ring_div: z.number().nonnegative().nullable().optional(),
  settlement_mm: z.number().nonnegative().nullable().optional(),
  gauge_readings_mm: z.array(z.number().nonnegative().nullable()).nullable().optional(),
  intervals: z.array(PltIntervalSchema).nullable().optional(),
});

/** فحص تقدير هبوط الأساس الفعلي (صفحة «Estimation of settlement potential of a footing»). */
export const PltFootingCheckSchema = z.object({
  footing_type: z.enum(["isolated", "strip", "raft"]),
  /** إجهاد التشغيل الذي يبثه الأساس (kg/cm² كما في نموذج المختبر). */
  bearing_kg_cm2: z.number().positive(),
  /** أصغر بُعد للأساس الفعلي D (م). */
  footing_dim_m: z.number().positive(),
  /** الهبوط المسموح (مم) — الافتراضي 25 للمنفردة/الشريطية و50 للّبشة. */
  allowable_mm: z.number().positive().nullable().optional(),
  /** هبوط اللوحة S₁ يدويًا (مم) — وإلا يُستوفى من منحنى التحميل عند إجهاد التشغيل. */
  s1_manual_mm: z.number().nonnegative().nullable().optional(),
});

export const PlateLoadRawSchema = z.object({
  standard: z.string().default("ASTM D1196"),
  plate_shape: z.enum(["circular", "square"]).default("circular"),
  plate_size_m: z.number().positive().default(0.3),       // diameter or side
  /** Loading procedure: slow (maintained load, time readings) vs quick. */
  procedure: z.enum(["slow", "quick"]).default("quick"),
  /** Number of settlement dial gauges installed (2–4 typical; 1 = direct settlement). */
  gauge_count: z.number().int().min(1).max(4).nullable().optional(),
  /** kN per dial division, from the ring/load-cell calibration certificate. */
  ring_factor_kN_per_div: z.number().positive().nullable().optional(),
  ring_capacity_kN: z.number().positive().nullable().optional(),
  /** معايرة الجاك: kN لكل MPa (علاقة خطية تقريبية — يمكن تعديل الحمل يدويًا لكل مرحلة من جدول المعايرة). */
  jack_factor_kn_per_mpa: z.number().positive().nullable().optional(),
  /** معامل تصحيح ضغط الجاك (kN) — يُطرح من الحمل لإظهار «القوة المصحّحة على اللوحة». */
  jack_correction_kn: z.number().nonnegative().nullable().optional(),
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
  /** جدول تقدير هبوط الأساس الفعلي (Isolated/Strip/Raft) — صفحة 3 من نموذج المختبر. */
  footing_checks: z.array(PltFootingCheckSchema).max(6).nullable().optional(),

  // ── رأس الكشف الحقلي (تُطبع على التقرير، خارج كل حساب) ──
  point_no: z.string().trim().max(30).nullable().optional(),   // النقطة
  easting: z.string().trim().max(40).nullable().optional(),
  northing: z.string().trim().max(40).nullable().optional(),
  weather: z.string().trim().max(60).nullable().optional(),    // Weather Condition
  soil_desc: z.string().trim().max(120).nullable().optional(), // Type of Soil
  location: z.string().trim().max(300).nullable().optional(),  // الموقع (رقم القطعة/المخطط/الحي)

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
export type PltFootingCheck = z.infer<typeof PltFootingCheckSchema>;
export type PltInterval = z.infer<typeof PltIntervalSchema>;
