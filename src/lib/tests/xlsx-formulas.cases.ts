/**
 * ‏حالاتٌ معلومة الجواب لورقة «الحسابات» — **مصدرٌ واحد** يشترك فيه:
 *   · ‏شاهدُ إكسل/LibreOffice  `scripts/cross-check-excel/run.mts`
 *   · ‏واختبارُ الوحدة الذي يشترط ألّا تعود ورقةُ أيّ وحدةٍ فارغةً بصمت.
 *
 * ‏ولماذا مشتركة: ورقةُ قرص التحميل عادت `null` بصمت لأنّ مفاتيح الملخّص خُمِّنت، فلم
 * ‏يكن في تصدير أهمّ اختبارٍ عند المالك ورقةُ معادلاتٍ أصلًا — ولا شيءَ يشتكي. وحين
 * ‏تكون الحالات في مكانٍ واحد، فإضافةُ وحدةٍ بلا حالةٍ تُسقط الاختبار.
 */
import type { TestKey } from "@/lib/types";

export type FormulaCase = { label: string; testKey: TestKey; raw: unknown };

/** ‏ثلاث نقاط من كشف الكحيلي الحقيقي (13/7/2026) — بيانات صدرت فعلًا لعميل. */
const ALKUHAILI = {
  method: "sand_cone",
  standard: "ASTM D1556",
  mdd_ref: 1.8,
  required_rc_percent: 95,
  points: [
    { point_no: "1", wet_soil_g: 2105, jar_cone_before_g: 6519, jar_cone_after_g: 3040, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.67, can_no: "B-1", wet_soil_can_g: 129.6, dry_soil_can_g: 125.8, can_g: 30.2 },
    { point_no: "2", wet_soil_g: 2131, jar_cone_before_g: 6455, jar_cone_after_g: 3070, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.64, can_no: "B-2", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 },
    { point_no: "3", wet_soil_g: 2180, jar_cone_before_g: 6474, jar_cone_after_g: 3050, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.64, can_no: "B-3", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 },
  ],
};

export const FORMULA_CASES: FormulaCase[] = [
  { label: "الكثافة الحقلية — كشف الكحيلي الحقيقي", testKey: "field_density", raw: ALKUHAILI },
  {
    label: "محتوى الرطوبة — ASTM D2216",
    testKey: "moisture",
    raw: { method: "B", oven_temp_c: 110, determinations: [
      { container_id: "C-1", m_c: 30.2, m_cws: 129.6, m_cs: 125.8 },
      { container_id: "C-2", m_c: 32.5, m_cws: 114.7, m_cs: 111.5 },
    ] },
  },
  {
    label: "بروكتور — أربع نقاط حول الأمثل",
    testKey: "proctor",
    raw: {
      method: "ASTM D1557 (D)", mold_volume_cm3: 2124, mold_mass_g: 4250, gs: 2.7,
      layers: 5, blows: 56, hammer_mass_kg: 4.536, drop_m: 0.4572,
      points: [
        { mold_soil_mass_g: 4250 + 2124 * 2.021, m_c: 30, m_cws: 130, m_cs: 122.0 },
        { mold_soil_mass_g: 4250 + 2124 * 2.115, m_c: 30, m_cws: 130, m_cs: 119.5 },
        { mold_soil_mass_g: 4250 + 2124 * 2.148, m_c: 30, m_cws: 130, m_cs: 117.2 },
        { mold_soil_mass_g: 4250 + 2124 * 2.101, m_c: 30, m_cws: 130, m_cs: 115.0 },
      ],
    },
  },
  {
    label: "حدود أتربرغ — متعدّد النقاط (D4318 §12)",
    testKey: "atterberg",
    raw: {
      ll_method: "A",
      ll_trials: [
        { blows: 33, m_c: 20.0, m_cws: 45.6, m_cs: 38.2 },
        { blows: 26, m_c: 20.1, m_cws: 44.9, m_cs: 37.3 },
        { blows: 18, m_c: 19.8, m_cws: 46.2, m_cs: 38.0 },
      ],
      pl_trials: [
        { m_c: 20.0, m_cws: 32.4, m_cs: 30.2 },
        { m_c: 20.2, m_cws: 33.1, m_cs: 30.8 },
      ],
      organic: false, classify: false,
    },
  },
  {
    /*
     * ‏قرص التحميل — الاختبار الذي اختاره حمزة أولًا، وأوّلُ ما فاته `dpFromLabel`.
     * ‏وجودُه هنا ليس تكميلًا: أوّلُ تشغيلٍ بعد إضافته كشف أن ورقته كانت **فارغة تمامًا**
     * ‏لأنّ مفاتيح الملخّص خُمِّنت (`stages`/`points`) والصحيح `curve`.
     */
    label: "قرص التحميل — منحنى تحميل حقيقي",
    testKey: "plate_load",
    raw: {
      standard: "ASTM D1196", plate_shape: "circular", plate_size_m: 0.305,
      procedure: "quick", soil_type: "cohesionless", fs: 3,
      ref_settlement_mm: 1.27, gauge_count: 2,
      stages: [
        { load_kN: 0, gauge_readings_mm: [0, 0] },
        { load_kN: 10, gauge_readings_mm: [0.42, 0.46] },
        { load_kN: 20, gauge_readings_mm: [0.96, 1.02] },
        { load_kN: 30, gauge_readings_mm: [1.63, 1.71] },
        { load_kN: 40, gauge_readings_mm: [2.54, 2.66] },
      ],
    },
  },
  {
    label: "CBR — منحنى اختراق (المثال المرجعي 45%)",
    testKey: "cbr",
    raw: {
      standard: "ASTM D1883", piston_area_mm2: 1935, zero_offset_mm: 0,
      specimen_height_mm: 116.43, soaked: true,
      points: [
        { penetration_mm: 0.64, load_kN: 2.20 },
        { penetration_mm: 1.27, load_kN: 4.35 },
        { penetration_mm: 1.91, load_kN: 5.50 },
        { penetration_mm: 2.54, load_kN: 6.00 },
        { penetration_mm: 3.18, load_kN: 6.90 },
        { penetration_mm: 5.08, load_kN: 8.00 },
      ],
    },
  },
  {
    label: "التحليل الكيميائي — كبريتات وكلوريد وpH وفقدٌ بالحرق",
    testKey: "chemical",
    // ‏أُضيفت الكبريتات والكلوريد وpH بعد أن كشف اختبارُ المخطّطات أنّ الحالة كانت تقيس
    // ‏الفقدَ بالحرق وحده — فمخطّطُ فئة التعرّض المُعلَن لا يجد ما يرسمه. ٠٫٣٤٪ تقع في S2.
    raw: { sulfate_mode: "direct", sulfate_pct: 0.34, chloride_pct: 0.09, ph: 7.8, ph_medium: "water", organic_oven_dry_g: 50.0, organic_ash_g: 48.4 },
  },
  {
    label: "التحليل المنخلي — تدرّج كامل",
    testKey: "sieve",
    raw: {
      mode: "soil", standard: "ASTM D6913", total_mass_g: 1000,
      sieves: [
        { label: "3/4\"", opening_mm: 19.0, mass_retained_g: 0 },
        { label: "3/8\"", opening_mm: 9.5, mass_retained_g: 120 },
        { label: "No.4", opening_mm: 4.75, mass_retained_g: 180 },
        { label: "No.10", opening_mm: 2.0, mass_retained_g: 150 },
        { label: "No.40", opening_mm: 0.425, mass_retained_g: 260 },
        { label: "No.200", opening_mm: 0.075, mass_retained_g: 200 },
        { label: "Pan", opening_mm: 0, mass_retained_g: 90 },
      ],
    },
  },
];

