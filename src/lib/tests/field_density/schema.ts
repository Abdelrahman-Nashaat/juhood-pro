import { z } from "zod";

/**
 * نقطة اختبار واحدة — عمود على كشف الكثافة الحقلية المعتمد لدى المختبر
 * (نموذج «FIELD DENSITY BY SAND CONE METHOD» — عادةً ثلاث نقاط في الكشف الواحد).
 * أسماء الحقول تطابق صفوف الورقة الحقيقية.
 */
export const FieldDensityPointSchema = z.object({
  point_no: z.string().trim().max(30).nullable().optional(),   // TEST NO.
  layer_no: z.string().trim().max(40).nullable().optional(),   // LAYER NO. (مثال: 3rd / طبقة ثالثة)
  material: z.string().trim().max(60).nullable().optional(),   // MATERIAL (مثال: BASECOURSE)
  // المخروط الرملي (ASTM D1556):
  wet_soil_g: z.number().nonnegative().nullable().optional(),        // WET SOIL WT.
  jar_cone_before_g: z.number().nonnegative().nullable().optional(), // JAR + CONE BEFORE TEST
  jar_cone_after_g: z.number().nonnegative().nullable().optional(),  // JAR + CONE AFTER TEST
  cone_plate_sand_g: z.number().nonnegative().nullable().optional(), // SAND IN CONE + PLATE (معايرة المخروط)
  sand_density_g_cm3: z.number().positive().nullable().optional(),   // SAND BULK DENSITY
  // الجهاز النووي (ASTM D6938): كثافة رطبة مباشرة
  wet_density_g_cm3: z.number().positive().nullable().optional(),
  // الرطوبة: أوزان العلبة (تُحسب w وفق D2216) أو إدخال مباشر
  can_no: z.string().trim().max(30).nullable().optional(),           // CAN NO.
  wet_soil_can_g: z.number().nonnegative().nullable().optional(),    // WET SOIL + CAN
  dry_soil_can_g: z.number().nonnegative().nullable().optional(),    // DRY SOIL + CAN
  can_g: z.number().nonnegative().nullable().optional(),             // CAN WEIGHT
  w_percent: z.number().min(0, "نسبة الرطوبة لا تكون سالبة").nullable().optional(),
  /*
   * ‏موضع نقطة الفحص — إحداثيّاتٍ ومنسوبًا.
   *
   * ‏لماذا على النقطة لا على الجسّة: نقطةُ دكٍّ ليست جسّة، وموقعُها يتغيّر كل مترين.
   * ‏وورقةُ المالك تكتب «الموقع» نصًّا («رقم القطعة 184، مخطط 4A») — وهو يكفي لبلدية،
   * ‏ولا يكفي لأرامكو: `SAES-A-114 §5.2.1` يوجب أن تحمل سجلّاتُ الكثافة والرطوبة
   * ‏«location by coordinates and elevation». فبلا هذه الحقول لا يستطيع المختبر تسليم
   * ‏تقريرٍ مقبولٍ في مشروع أرامكو مهما صحّت حساباته.
   *
   * ‏وكلّها اختيارية: مشروعُ فيلّا سكنية لا يحتاجها، وفرضُها يعطّل العمل اليوميّ.
   */
  easting: z.number().nullable().optional(),
  northing: z.number().nullable().optional(),
  elevation_m: z.number().nullable().optional(),
});

export type FieldDensityPoint = z.infer<typeof FieldDensityPointSchema>;

const FieldDensityObjectSchema = z
  .object({
    method: z.enum(["sand_cone", "nuclear"]).default("sand_cone"),
    standard: z.string().default("ASTM D1556"),
    description: z.string().trim().max(200).nullable().optional(), // وصف العمل (مثال: دمك دفان القواعد - طبقة ثالثة)
    location: z.string().trim().max(300).nullable().optional(),    // الموقع (رقم القطعة/المخطط/الحي)
    points: z
      .array(FieldDensityPointSchema)
      .min(1, "أضف نقطة اختبار واحدة على الأقل")
      .max(12, "الحد الأقصى 12 نقطة في الكشف الواحد"),
    // مرجع بروكتور (قيم مجمّدة). الاسمان mdd_ref/mdd_source_test_id يبقيان بهذه الصيغة العلوية —
    // حارس المصدر في saveTestResultAction يقرأهما حرفيًا.
    mdd_ref: z.number().positive().nullable().optional(),
    omc_ref: z.number().min(0).nullable().optional(),
    proctor_method: z.string().trim().max(90).nullable().optional(), // مثال: MODIFIED PROCTOR (ASTM D1557, METHOD D)
    mdd_source_test_id: z.string().nullable().optional(),
    required_rc_percent: z.number().positive().nullable().optional(),
    layer_thickness_cm: z.number().positive().nullable().optional(),
    /*
     * ‏سماحُ الرطوبة حول الرطوبة المثلى (±%).
     *
     * ‏**العيب الذي يسدّه:** `omc_ref` مخزَّنٌ ومطبوعٌ على الكشف منذ البداية — **ولا
     * ‏يدخل أيّ حكم**. أي أن الورقة تعرض معيارًا لا تقيسه. و`SAES-A-114 §6.3.2.7`
     * ‏يشترط أن تكون رطوبةُ المادة المدكوكة «within 3%, plus or minus, of the optimum
     * ‏moisture content as determined by ASTM D1557».
     *
     * ‏**ولماذا لا يُفرض ٣ افتراضًا:** هذا شرطُ مواصفةٍ لا قانونَ طبيعة. مواصفاتٌ أخرى
     * ‏تسمح بـ±٢ أو تقيّد الجانب الجافّ وحده أو لا تشترط شيئًا. فتركُه فارغًا يعني
     * ‏«لم تشترطه المواصفة» — لا «مرّ». وحين يُملأ يُطبع الشرطُ وحكمُه معًا.
     *
     * ‏وأثرُه على السجلّات المحفوظة: **صفر**. الفارغ لا يُقيَّم، فلا ينقلب حكمٌ قديم.
     */
    moisture_tolerance_percent: z.number().positive().max(20).nullable().optional(),
  })
  .superRefine((v, ctx) => {
    // رطوبة كل نقطة إلزامية (أوزان علبة كاملة أو w مباشرة) — الرطوبة الصفرية الصامتة تجعل
    // الكثافة الجافة = الرطبة وقد تقلب حكم RC إلى نجاح زائف.
    v.points.forEach((p, i) => {
      const hasCans = p.wet_soil_can_g != null && p.dry_soil_can_g != null && p.can_g != null;
      if (!hasCans && p.w_percent == null) {
        ctx.addIssue({
          code: "custom",
          path: ["points", i, "w_percent"],
          message: `النقطة ${p.point_no?.trim() || i + 1}: أدخل نسبة الرطوبة w% أو أوزان علبة الرطوبة الثلاثة — بدونها لا تُحسب الكثافة الجافة`,
        });
      }
    });
  });

/**
 * ترقية الشكل القديم (نقطة مفردة بحقول مسطّحة، ما قبل كشف 2026-07 متعدد النقاط)
 * إلى شكل النقاط — تحافظ على قراءة الاختبارات المحفوظة سابقًا دون هجرة بيانات.
 */
function upgradeLegacy(input: unknown): unknown {
  if (input == null || typeof input !== "object" || Array.isArray(input)) return input;
  const v = input as Record<string, unknown>;
  if ("points" in v) return input;
  const {
    sand_density_g_cm3, cone_sand_mass_g, sand_before_g, sand_after_g,
    wet_soil_mass_g, wet_density_g_cm3, w_percent, ...rest
  } = v;
  return {
    ...rest,
    points: [{
      sand_density_g_cm3: sand_density_g_cm3 ?? null,
      cone_plate_sand_g: cone_sand_mass_g ?? null,
      jar_cone_before_g: sand_before_g ?? null,
      jar_cone_after_g: sand_after_g ?? null,
      wet_soil_g: wet_soil_mass_g ?? null,
      wet_density_g_cm3: wet_density_g_cm3 ?? null,
      w_percent: w_percent ?? null,
    }],
  };
}

export const FieldDensityRawSchema = z.preprocess(upgradeLegacy, FieldDensityObjectSchema);

export type FieldDensityRaw = z.infer<typeof FieldDensityObjectSchema>;
