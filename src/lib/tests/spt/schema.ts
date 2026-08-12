import { z } from "zod";

/**
 * اختبار الاختراق القياسي SPT — ASTM D1586.
 *
 * وحدة واحدة = جسّة كاملة (مصفوفة فترات بالعمق)، تمامًا كما يخزّن `proctor` منحناه
 * و`plate_load` مراحله. جسّة بعمق ١٥ م فيها ٢٠–٣٠ فترة؛ لو كانت كل فترة اختبارًا مستقلًّا
 * لاحتاج المهندس ٣٠ اعتمادًا لإغلاق جسّة واحدة.
 *
 * ⚠️ حدّ الثقة: ASTM D1586 يعرّف الدقّ (٤٥٠ مم على ٣ زيادات ١٥٠ مم) وقيمة N (مجموع
 * الزيادتين الثانية والثالثة) وحالات الرفض. أمّا التصحيحات (N60، (N1)60) والارتباطات
 * (الكثافة النسبية، القوام) فليست في D1586 — لذلك تُحسب Tier B بمصادرها المستقلّة،
 * ونسبة طاقة المطرقة ER **مُدخل مُعلن بلا قيمة افتراضية**: بلا إعلانها لا يُحسب N60 إطلاقًا.
 */

/** فترة اختراق واحدة: ٣ زيادات × ١٥٠ مم (الأولى «دقّة الاستقرار» seating drive). */
export const SptIncrementSchema = z.object({
  blows: z.number().int().nonnegative().nullable().optional(),
  /** الاختراق الفعلي لهذه الزيادة (مم) — يقلّ عن ١٥٠ عند الرفض. */
  pen_mm: z.number().nonnegative().max(150).nullable().optional(),
});

export const SptIntervalSchema = z.object({
  depth_from_m: z.number().nonnegative(),
  depth_to_m: z.number().positive().nullable().optional(), // يُشتق = from + 0.45 إن تُرك فارغًا
  /**
   * الزيادة ١ = دقّة الاستقرار (لا تدخل في N)، ٢ و٣ = مقاومة الاختراق القياسية.
   * تُترك بقيمة `{}` افتراضيًّا لأن الزيادة **قد لا تكون حدثت أصلًا**: عند الرفض توقف D1586
   * الدقّ، فيصل السجل الحقلي (أو ملف الإكسل) بزيادتين فقط. غيابها واقعة تُسجَّل لا خطأ يُرفض.
   */
  inc1: SptIncrementSchema.default({}),
  inc2: SptIncrementSchema.default({}),
  inc3: SptIncrementSchema.default({}),
  /** طول القضبان من المطرقة إلى رأس الآخذة (م) — يُشتق من العمق إن تُرك فارغًا. */
  rod_length_m: z.number().positive().nullable().optional(),
  /** استرجاع العينة (مم) من طول الآخذة ٤٥٠ مم. */
  recovery_mm: z.number().nonnegative().nullable().optional(),
  /** وصف التربة المستخرجة من الآخذة المشقوقة. */
  description_ar: z.string().trim().max(300).nullable().optional(),
  uscs: z.string().trim().max(10).nullable().optional(),
  /** سلوك التربة عند هذا العمق — يحدّد جدول الوصف المستخدم (قوام مقابل كثافة نسبية). */
  soil_behavior: z.enum(["granular", "cohesive"]).nullable().optional(),
});

export const SptRawSchema = z.object({
  standard: z.string().default("ASTM D1586"),

  // ── المطرقة ونظام الدقّ ──
  hammer_type: z.enum(["donut", "safety", "automatic"]).nullable().optional(),
  /**
   * نسبة الطاقة المنقولة ER% — **بلا قيمة افتراضية بقصد**. تُقاس للمطرقة نفسها أو تُعلَن من
   * شهادة معايرتها. تثبيت ٦٠ هنا يحوّل افتراضًا إلى رقم يبدو موثّقًا؛ بدونها لا يُحسب N60.
   */
  energy_ratio_pct: z.number().positive().max(150).nullable().optional(),
  /** قطر الجسّة (مم) — يدخل في C_B (Tier B). */
  borehole_diameter_mm: z.number().positive().nullable().optional(),
  /** الآخذة القياسية مصمَّمة لبطانة؛ تشغيلها بلا بطانة يرفع N (C_S، Tier B). */
  sampler_liner: z.enum(["with_liner", "without_liner"]).nullable().optional(),
  /** أبعاد الآخذة المشقوقة الفعلية (مم) — بوّابة مطابقة D1586: OD ٥١، ID ٣٥. */
  sampler_od_mm: z.number().positive().nullable().optional(),
  sampler_id_mm: z.number().positive().nullable().optional(),
  /** كتلة المطرقة (كجم) ومسافة السقوط (مم) — بوّابة مطابقة D1586: ٦٣٫٥ كجم / ٧٦٢ مم. */
  hammer_mass_kg: z.number().positive().nullable().optional(),
  hammer_drop_mm: z.number().positive().nullable().optional(),

  // ── الإجهاد الرأسي الفعّال (لحساب C_N ⇒ (N1)60) — كله اختياري ──
  water_table_m: z.number().nonnegative().nullable().optional(),
  /** الوزن الوحدي الكلي فوق منسوب المياه (kN/m³). */
  unit_weight_kn_m3: z.number().positive().nullable().optional(),
  /** الوزن الوحدي المشبع تحت منسوب المياه (kN/m³) — يُستخدم الكلي إن تُرك فارغًا. */
  sat_unit_weight_kn_m3: z.number().positive().nullable().optional(),

  // ── رأس الكشف الحقلي (طباعة وأرشفة فقط، خارج كل حساب) ──
  drilling_method: z.string().trim().max(120).nullable().optional(),
  drilling_rig: z.string().trim().max(120).nullable().optional(),
  casing_depth_m: z.number().nonnegative().nullable().optional(),
  weather: z.string().trim().max(60).nullable().optional(),
  logged_by: z.string().trim().max(120).nullable().optional(),

  intervals: z.array(SptIntervalSchema).min(1, "أدخل فترة اختراق واحدة على الأقل"),
});

export type SptRaw = z.infer<typeof SptRawSchema>;
export type SptInterval = z.infer<typeof SptIntervalSchema>;
export type SptIncrement = z.infer<typeof SptIncrementSchema>;
