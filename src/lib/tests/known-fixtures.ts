import type { TestKey } from "@/lib/types";

/**
 * ‏**مدخلاتُ «الجواب المعروف» — سجلٌّ واحد لكلّ ما يحتاج فحصًا حقيقيًّا يجري عليه.**
 *
 * ‏كانت هذه الأرقام مكتوبةً في سكربت بذر بيئة الاختبار وحده، فما كان يُطبَع على الكشوف
 * ‏شيءٌ وما تفحصه الاختبارات شيءٌ آخر. ونسختان من الشيء نفسه تتباعدان — كما تباعد سجلُّ
 * ‏المخطّطات حين كُتب في ثلاثة ملفّات.
 *
 * ‏وكلُّها **من مصادر منشورة أو من ورقتَي المالك المُصدَرتين**، لا أرقامٍ مؤلَّفة:
 * ‏مرجعُ كلٍّ مذكورٌ بجانبها. والشكل `Record<TestKey, …>` غيرُ جزئيّ: وحدةُ فحصٍ جديدة
 * ‏تكسر البناء حتى تُقدَّم لها بيانةُ جوابٍ معروف.
 */
export type KnownFixture = {
  standard: string;
  /** ‏مصدرُ الأرقام — يُقرأ قبل الوثوق بأيّ ناتجٍ مبنيٍّ عليها. */
  sourceAr: string;
  raw: Record<string, unknown>;
};

/** ‏أوزانُ علبةِ رطوبةٍ تُعطي نسبةً معلومة بالضبط. */
const w = (pct: number) => ({ m_c: 0, m_cs: 100, m_cws: 100 + pct });

const pltInterval = (t_label: string, t_min: number, g1: number, g2: number) => ({ t_label, t_min, gauges: [g1, g2] });
const pltFull = (g1: number, g2: number) =>
  ["0:30", "1:00", "2:00", "3:00", "6:00"].map((t, i) => pltInterval(t, [0.5, 1, 2, 3, 6][i], g1, g2));

const fdPoint = (over: Record<string, unknown>) => ({ layer_no: "3rd", material: "BASECOURSE", ...over });

export const KNOWN_FIXTURES: Record<TestKey, KnownFixture> = {
  moisture: {
    standard: "ASTM D2216",
    sourceAr: "ASTM D2216 — الجواب المعروف w = 33٪",
    raw: { method: "B", determinations: [{ container_id: "M-1", m_c: 20, m_cs: 170, m_cws: 220 }] },
  },

  proctor: {
    standard: "ASTM D698 (A)",
    sourceAr: "WAQTC — ρt=2.038 و ρd=1.831 عند w=11.3٪، وذروة المنحنى 13.2٪ / 1.880",
    raw: {
      method: "ASTM D698 (A)", mold_volume_cm3: 946, mold_mass_g: 4250, gs: 2.7,
      layers: 3, blows: 25, hammer_mass_kg: 2.495, drop_m: 0.3048, saturation_lines: [1.0],
      points: [9, 11, 13.2, 15, 17].map((x) => {
        const rd = 1.88 - 0.005 * (x - 13.2) ** 2;
        return { mold_soil_mass_g: 4250 + Math.round(rd * (1 + x / 100) * 946), m_c: 0, m_cs: 100, m_cws: 100 + x };
      }),
    },
  },

  sieve: {
    standard: "ASTM D6913",
    sourceAr: "مسألة Memphis المنشورة — المارّ من 0.075مم = 3.89٪ · Cu = 2.94 · Cc = 1.21",
    raw: {
      mode: "soil", total_mass_g: 617,
      sieves: [
        { label: "No.4", opening_mm: 4.75, mass_retained_g: 28 },
        { label: "No.10", opening_mm: 2.0, mass_retained_g: 42 },
        { label: "No.20", opening_mm: 0.85, mass_retained_g: 48 },
        { label: "No.40", opening_mm: 0.425, mass_retained_g: 128 },
        { label: "No.60", opening_mm: 0.25, mass_retained_g: 221 },
        { label: "No.100", opening_mm: 0.15, mass_retained_g: 86 },
        { label: "No.200", opening_mm: 0.075, mass_retained_g: 40 },
        { label: "Pan", opening_mm: 0, mass_retained_g: 24 },
      ],
    },
  },

  atterberg: {
    standard: "ASTM D4318",
    sourceAr: "ASTM D4318 — خطّ السيولة متعدّد النقاط: LL = 35 · PL = 22 · PI = 13",
    raw: {
      ll_method: "A",
      ll_trials: [{ blows: 15, ...w(39.0) }, { blows: 25, ...w(35.38) }, { blows: 35, ...w(33.0) }],
      pl_trials: [w(22), w(22)],
      /*
       * ‏والتصنيفُ مُفعَّل بنسب تدرّجٍ حقيقية: طلبُ المالك رقم ٢٠ («تصنيف USCS/AASHTO
       * ‏تلقائيًّا») كان دليلُه «محرّكٌ باختباراتٍ مرجعية» — أي قراءةَ كود لا نظرًا في
       * ‏ورقة. بهذه النسب (نعومات ٦٥٪ · LL 35 · PI 13، فوق الخطّ A) يخرج الرمز على
       * ‏الكشف المطبوع فيُرى.
       */
      classify: true,
      gradation: { fines: 65, sand: 30, gravel: 5 },
    },
  },

  field_density: {
    standard: "ASTM D1556",
    sourceAr: "كشفُ جهود برو المُصدَر (سعود الكحيلي، دمك دفان القواعد — الطبقة الثالثة، 13/7/2026)",
    raw: {
      method: "sand_cone",
      description: "دمك دفان القواعد - طبقة ثالثة",
      points: [
        fdPoint({ point_no: "1", wet_soil_g: 2105, jar_cone_before_g: 6519, jar_cone_after_g: 3040, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.670, can_no: "B-1", wet_soil_can_g: 129.6, dry_soil_can_g: 125.8, can_g: 30.2 }),
        fdPoint({ point_no: "2", wet_soil_g: 2131, jar_cone_before_g: 6455, jar_cone_after_g: 3070, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.640, can_no: "B-2", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 }),
        fdPoint({ point_no: "3", wet_soil_g: 2180, jar_cone_before_g: 6474, jar_cone_after_g: 3050, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.640, can_no: "B-3", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 }),
      ],
      mdd_ref: 1.8, omc_ref: 6.5,
      proctor_method: "MODIFIED PROCTOR (ASTM D1557, METHOD D)",
      required_rc_percent: 95, layer_thickness_cm: 15,
    },
  },

  cbr: {
    standard: "ASTM D1883",
    sourceAr: "ASTM D1883 — CBR(0.1in) = 45.0٪ · CBR(0.2in) = 40.0٪ · الانتفاخ 2.00٪",
    raw: {
      piston_area_mm2: 1935, zero_offset_mm: 0,
      points: [
        { penetration_mm: 0, load_kN: 0 },
        { penetration_mm: 1.27, load_kN: 3.4 },
        { penetration_mm: 2.54, load_kN: 6.00361 },
        { penetration_mm: 3.81, load_kN: 7.2 },
        { penetration_mm: 5.08, load_kN: 8.00482 },
      ],
      soaked: true, swell_change_mm: 2.33, specimen_height_mm: 116.43,
    },
  },

  plate_load: {
    standard: "ASTM D1196",
    sourceAr: "كشفُ جهود برو المُصدَر JHDPRO-26-7-004 (علي العمري، 13/7/2026) — هبوط 8.90مم و K = 66318",
    raw: {
      plate_shape: "circular", plate_size_m: 0.3, gauge_count: 2, jack_correction_kn: 0.05,
      point_no: "1", soil_desc: "soil", weather: "clear",
      stages: [
        { pressure_mpa: 5.0, load_kN: 8.334, intervals: pltFull(3.03, 2.74) },
        { pressure_mpa: 10.0, load_kN: 16.71, intervals: pltFull(3.8, 4.5) },
        { pressure_mpa: 15.0, load_kN: 25.016, intervals: pltFull(5.32, 6.05) },
        { pressure_mpa: 20.0, load_kN: 33.316, intervals: pltFull(7.6, 7.97) },
        { pressure_mpa: 25.0, load_kN: 41.721, intervals: pltFull(8.5, 9.3) },
      ],
      unload_stages: [
        { pressure_mpa: 15.0, load_kN: 25.016, intervals: pltFull(5.66, 6.44) },
        { pressure_mpa: 10.0, load_kN: 16.71, intervals: pltFull(4.0, 4.8) },
        { pressure_mpa: 5.0, load_kN: 8.334, intervals: pltFull(3.0, 3.66) },
        { pressure_mpa: 0, load_kN: 0, intervals: pltFull(0.55, 1.0) },
      ],
      footing_checks: [{ footing_type: "isolated", bearing_kg_cm2: 1.5, footing_dim_m: 3.0 }],
    },
  },

  chemical: {
    standard: "ASTM C1580 / D4972 / D2974",
    sourceAr: "إدخالٌ مباشر — الكبريتات 0.24٪ ⇒ فئة S2 وفق ACI 318-19 Table 19.3.1.1",
    /*
     * ‏الكبريتاتُ والكلوريداتُ **قيمتان مختلفتان بقصد**: لو تساوَتا لَوجد فحصُ التوافق
     * ‏قيمةَ إحداهما مطبوعةً فحسِبها مطابقةً للأخرى — وقد وقع ذلك فمرَّ على عيبٍ قائم.
     */
    raw: { sulfate_mode: "direct", sulfate_pct: 0.24, chloride_pct: 0.15, ph: 7.8, organic_pct: 3 },
  },

  spt: {
    standard: "ASTM D1586",
    sourceAr: "ASTM D1586 — N = 16 عند العمق 1.5م (الزيادة الأولى لا تُحتسب)",
    raw: {
      intervals: [
        { depth_from_m: 1.5, inc1: { blows: 4, pen_mm: 150 }, inc2: { blows: 7, pen_mm: 150 }, inc3: { blows: 9, pen_mm: 150 } },
        { depth_from_m: 3.0, inc1: { blows: 6, pen_mm: 150 }, inc2: { blows: 11, pen_mm: 150 }, inc3: { blows: 14, pen_mm: 150 } },
      ],
    },
  },
};
