import { z } from "zod";

// One compaction point: mold+wet-soil mass + a moisture sub-determination (ASTM D2216).
export const ProctorPointSchema = z.object({
  mold_soil_mass_g: z.number().nonnegative(), // mold + compacted moist soil (g)
  m_c: z.number().nonnegative(),              // moisture can: empty (g)
  m_cws: z.number().nonnegative(),            // can + moist (g)
  m_cs: z.number().nonnegative(),             // can + oven-dry (g)
});

export const ProctorOversizeSchema = z.object({
  pc_percent: z.number().min(0).max(100),     // % oversize (coarse) by dry weight
  gsb_coarse: z.number().positive().default(2.70), // bulk SG of coarse (ASTM C127)
  wc_percent: z.number().min(0).default(0),   // coarse moisture/absorption (%)
});

export const ProctorRawSchema = z.object({
  method: z.string().default("ASTM D698 (A)"),
  mold_volume_cm3: z.number().positive(),     // CALIBRATED mold volume (944 / 2124)
  /*
   * ‏موجبٌ **ومطلوب** — وكان `nonnegative().default(0)`.
   * ‏وزنُ قالبٍ فارغٍ = صفر مستحيلٌ فيزيائيًّا، لكنّ الخطر ليس في القيمة بل في **الصمت**:
   * ‏الفني يترك الخانة فارغة، فتصير صفرًا بلا كلمة، فتُحسب ρt = (القالب+التربة − 0)/V
   * ‏أي أن **وزن القالب يُحسب تربةً**. الكثافة الرطبة ترتفع، والجافّة معها، والكثافة
   * ‏القصوى، ثم كلُّ نسبة دكٍّ حقليّة تشير إلى هذا البروكتور. رقمٌ واحد صامت يفسد سلسلة.
   * ‏وهي علّة إكسل الكحيلي نفسها بثوبٍ آخر: خليّةٌ ناقصة تُنتج رقمًا واثقًا خاطئًا.
   * ‏قِيس عند الاكتشاف: سجلّا بروكتور في الإنتاج، **كلاهما** بلا وزن قالبٍ صحيح.
   */
  mold_mass_g: z.number({ message: "وزن القالب الفارغ مطلوب — بدونه يُحسب وزن القالب تربةً فترتفع الكثافة." })
    .positive("وزن القالب الفارغ يجب أن يكون أكبر من صفر."),
  gs: z.number().positive().default(2.70),    // Gs of the compacted (fine) fraction
  // Compactive-effort parameters (auto-filled from method in the UI) → energy E
  layers: z.number().int().positive().default(3),
  blows: z.number().int().positive().default(25),
  hammer_mass_kg: z.number().positive().default(2.495),
  drop_m: z.number().positive().default(0.3048),
  points: z.array(ProctorPointSchema).min(1, "أدخل نقطة دك واحدة على الأقل"),
  saturation_lines: z.array(z.number().positive().max(1)).default([0.8, 0.9, 1.0]),
  oversize: ProctorOversizeSchema.nullable().optional(),
  field_dry_density: z.number().positive().nullable().optional(), // g/cm³, from field density
  required_rc_percent: z.number().positive().nullable().optional(),
});

export type ProctorRaw = z.infer<typeof ProctorRawSchema>;
export type ProctorPoint = z.infer<typeof ProctorPointSchema>;
