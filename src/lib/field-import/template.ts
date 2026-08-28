import type { TestKey } from "@/lib/types";

/**
 * عقد استيراد بيانات الحقل.
 *
 * أكبر فجوة تشغيلية في النظام أن الفنّي يعبّئ ورقة/إكسل في الموقع ثم يُعاد إدخال كل رقم
 * يدويًا. سدّها يحتاج شيئين: قالبًا متّفقًا عليه، ومحلّلًا يقرؤه. القالب لا يحتاج تخمينًا —
 * أعمدته هي حقول مخططات الوحدات نفسها. المحلّل يحتاج ملفًا حقيقيًا من المختبر، فلا يُبنى
 * على تخمين شكل ورقة لم نرها.
 *
 * لذلك هذا الملف **مصدر واحد لكليهما**: يولّد القالب اليوم، ويصير جدول المطابقة الذي
 * يقرأ به المستورد غدًا. ولهذا يحمل كل عمود `key` آليًّا يطابق مسار الحقل في مخطط الوحدة،
 * ويُكتب هذا المفتاح في صفّ ثانٍ داخل الملف — فتعديل العنوان العربي لا يكسر الاستيراد.
 *
 * ‏**ومصدرُ أمثلة كلّ ورقة يُقال في الورقة نفسها** (`exampleSource`). كان هنا سطرٌ يقول
 * ‏«الأمثلة ليست مخترعة» عن القالب كلّه، وهو صحيحٌ في الكثافة الحقلية والرطوبة (قراءات
 * ‏كشف الكحيلي 2026-07-13 كما هي في القاعدة) **وغيرُ صحيحٍ في بروكتور** — أرقامُه معقولةُ
 * ‏الشكل بلا مصدر. وادّعاءٌ عامٌّ يشمل ما لا يصدق عليه أسوأ من لا ادّعاء: يقرؤه المختبر
 * ‏فيظنّ أرقامًا مرجعيةً ما ليس كذلك. فصار لكلّ ورقةٍ مصدرُها مكتوبًا، ومن لا مصدر له
 * ‏يقول ذلك صراحةً.
 *
 * ‏وأمثلةُ الأوراق المضافة (تدرّج · أتربرغ · CBR · قرص التحميل) **مسائلُ جوابُها معلوم**:
 * ‏ثلاثٌ منشورةٌ في مراجعها، والرابعةُ **قراءاتُ كشفٍ أصدره المختبر بنفسه وجوابُه مطبوعٌ
 * ‏على ورقته**. فمن عبّأ القالب بها وحسبه يخرج بالرقم نفسه — وهو أنفعُ ما يُوضَع في مثال.
 */

export type TemplateColumn = {
  /** المفتاح الآلي — مسار الحقل داخل `raw_inputs`. هو ما يقرؤه المستورد. */
  key: string;
  labelAr: string;
  labelEn?: string;
  unit?: string;
  required?: boolean;
  /**
   * ‏نوعُ القراءة صراحةً. كان يُستنتج من الوحدة واللاحقة، وهو استنتاجٌ يكفي لأعمدة
   * ‏الأوزان ويسقط عند `blows` (رقمٌ بلا وحدة) وعند `soaked` (نعم/لا). والاستنتاجُ
   * ‏الخاطئ هنا لا يُعطِّل شيئًا ظاهرًا: يمرّ الرقم نصًّا فيرفضه المخطّط برسالةٍ عن
   * ‏«نوعٍ غير متوقَّع» لا يفهم الفنيّ سببها.
   */
  type?: "number" | "text" | "boolean";
  /**
   * ‏**خانةٌ فارغةٌ تُرفَض، لأنّ فراغها يُطبَع واقعةً.**
   *
   * `required` ‏هنا نجمةٌ على العنوان لا أكثر — والحقلُ الفارغ يُحذف فيعمل المخطّط بقيمته
   * ‏الافتراضية، وهذا صحيحٌ في أكثر الحقول. لكنّ `soaked` في CBR افتراضُه `false`،
   * ‏و`false` **يُطبَع نصًّا على الكشف**: «UNSOAKED / غير مغمورة». فخليّةٌ نُسيت في ورقةِ
   * ‏عيّنةٍ مغمورةٍ تُخرج وثيقةً تقول عن العيّنة ما لم يقع — وهو عكسُ قاعدتنا: الحقلُ
   * ‏الناقص يُحذف ولا يُملأ بقيمة. فما كان فراغُه يصير ادّعاءً مطبوعًا يُرفَض ويُسأل عنه.
   */
  mustBeAnswered?: boolean;
  /**
   * ‏**ضبطُ جهازٍ لا قراءةُ قياس** — فمساواتُه لقيمة المثال لا تعني شيئًا.
   *
   * ‏تنبيهُ «ما زالت بقيمة المثال» وُضع ليمسك كثافةً قصوى ونسبةَ دكٍّ نُسختا من مثال.
   * ‏لكنّ لوحة قرص التحميل قياسُها 0.30 م دائرية بعدّادَين في كلّ فحصٍ يجرونه — فلو نُبِّه
   * ‏عليها لصرخ التنبيهُ في كلّ استيرادٍ صحيح، وحين يصرخ دائمًا لا يُقرأ حين يجب.
   * ‏فالثوابتُ المعيارية وضبطُ الأجهزة تُستثنى، والقراءاتُ لا تُستثنى.
   */
  standardSetting?: boolean;
  /** ملاحظة تُكتب في تعليق الخلية لتشرح متى يُملأ الحقل. */
  hint?: string;
};

export type TemplateSheet = {
  id: string;
  titleAr: string;
  testKey: TestKey;
  standard: string;
  /** سطر يشرح ما تمثّله الصفوف — نقطة؟ قراءة؟ مرحلة تحميل؟ */
  rowMeaningAr: string;
  /** اسم المصفوفة في `raw_inputs` التي تُجمَع فيها صفوف الجدول (points / determinations …). */
  rowsKey: string;
  /**
   * ‏**ورقةٌ تُغذّي مصفوفتين** — حدود أتربرغ وحدها اليوم: تجاربُ حدّ السيولة وتجاربُ حدّ
   * ‏اللدونة تُكتبان في جدولٍ واحد كما في ورقة المختبر، ويفرزهما عمودٌ واحد. وجدولان
   * ‏منفصلان في ورقةٍ واحدة يكسر قاعدة «صفٌّ لكلّ قراءة» التي يقوم عليها القارئ كلُّه.
   */
  rowSplit?: {
    /** ‏العمود الفارز. */
    columnKey: string;
    /** ‏القيمة كما تُكتب (بعد التطبيع: حروف صغيرة بلا مسافات) ← اسم المصفوفة. */
    map: Record<string, string>;
    /** ‏ما يُعرض للفنيّ حين يكتب قيمةً غير معروفة. */
    acceptedAr: string;
  };
  /**
   * ‏**ورقةٌ صفوفُها ليست عناصرَ المصفوفة بل أجزاءَ عناصرها.**
   *
   * ‏كشفُ قرص التحميل يُدوَّن هكذا في الورق: مرحلةُ تحميلٍ واحدة تحتها خمسُ قراءاتٍ زمنية
   * (0:30 · 1:00 · 2:00 · 3:00 · 6:00) ‏على عدّادَي هبوط. فالصفُّ فترةٌ، والمرحلةُ مجموعةُ
   * ‏صفوف. وتسطيحُها إلى صفٍّ لكلّ مرحلة يفقد القراءات الزمنية — وهي التي يُقرأ منها
   * ‏الاستقرار، وعليها يقوم حكمُ الكشف كلِّه.
   */
  rowNest?: {
    /** ‏العمود الذي يجمع الصفوف في مرحلةٍ واحدة (رقم المرحلة). */
    groupByKey: string;
    /** ‏أعمدةٌ تخصّ المرحلة كلَّها — تُؤخذ أوّلَ قيمةٍ غير فارغة في مجموعتها. */
    stageKeys: string[];
    /** ‏اسم مصفوفة الفترات داخل المرحلة. */
    childKey: string;
    /** ‏أعمدةُ العدّادات تُجمَع مصفوفةً واحدة داخل الفترة، بترتيبها. */
    arrayKey?: { key: string; from: string[] };
  };
  /** حقول تخصّ الكشف كلّه لا الصفّ الواحد (تُكتب فوق الجدول). */
  header: TemplateColumn[];
  columns: TemplateColumn[];
  headerExample: (string | number | null)[];
  exampleRows: (string | number | null)[][];
  /**
   * ‏**مصدرُ الصفوف المعبَّأة مثالًا** — يُطبع في الورقة نفسها. مثالٌ بلا مصدرٍ يُقرأ
   * ‏مرجعًا، ومثالٌ جوابُه منشورٌ يصير تجربةً يجرّبها الفنيّ بنفسه.
   */
  exampleSource: string;
};

/** ‏تطبيعُ قيمة العمود الفارز: حروفٌ صغيرة بلا مسافاتٍ ولا نقاط. */
export function splitTarget(sheet: TemplateSheet, value: unknown): string | null {
  if (!sheet.rowSplit) return sheet.rowsKey;
  const k = String(value ?? "").trim().toLowerCase().replace(/[\s.\-_]/g, "");
  return sheet.rowSplit.map[k] ?? null;
}

export const FIELD_DENSITY_SHEET: TemplateSheet = {
  id: "field_density",
  titleAr: "الكثافة الحقلية",
  testKey: "field_density",
  standard: "ASTM D1556 (مخروط رملي) · ASTM D6938 (نووي)",
  rowMeaningAr: "صفّ لكل نقطة اختبار في الكشف (حتى 12 نقطة).",
  rowsKey: "points",
  header: [
    { key: "description", labelAr: "وصف العمل", labelEn: "DESCRIPTION", required: true },
    { key: "location", labelAr: "الموقع", labelEn: "LOCATION", required: true },
    { key: "method", labelAr: "الطريقة", labelEn: "METHOD", standardSetting: true, hint: "sand_cone أو nuclear" },
    { key: "mdd_ref", labelAr: "الكثافة الجافة القصوى", labelEn: "MAX. DRY DENSITY", unit: "جم/سم³", required: true, hint: "من بروكتور معتمد. اتركه فارغًا واربط اختبار بروكتور من داخل النظام لتوثيق المصدر." },
    { key: "omc_ref", labelAr: "الرطوبة المثلى", labelEn: "OPT. MOISTURE", unit: "٪" },
    { key: "proctor_method", labelAr: "طريقة بروكتور المرجعية", labelEn: "PROCTOR METHOD" },
    { key: "required_rc_percent", labelAr: "أقل نسبة دك مطلوبة", labelEn: "SPECIFIED MIN. COMPACTION", unit: "٪", required: true },
    { key: "layer_thickness_cm", labelAr: "سمك الطبقة", labelEn: "LAYER THICKNESS", unit: "سم" },
  ],
  headerExample: [
    "دمك دفان القواعد - طبقة ثالثة",
    "رقم القطعة (184) رقم المخطط (4A) حي اجيال - الظهران",
    "sand_cone",
    1.8,
    6.5,
    "MODIFIED PROCTOR (ASTM D1557, METHOD D)",
    95,
    15,
  ],
  columns: [
    { key: "point_no", labelAr: "رقم النقطة", labelEn: "TEST NO.", required: true },
    { key: "layer_no", labelAr: "رقم الطبقة", labelEn: "LAYER NO." },
    { key: "material", labelAr: "المادة", labelEn: "MATERIAL" },
    { key: "wet_soil_g", labelAr: "وزن التربة الرطبة", labelEn: "WET SOIL WT.", unit: "جم", required: true },
    { key: "jar_cone_before_g", labelAr: "الوعاء+المخروط قبل", labelEn: "JAR + CONE BEFORE", unit: "جم", required: true },
    { key: "jar_cone_after_g", labelAr: "الوعاء+المخروط بعد", labelEn: "JAR + CONE AFTER", unit: "جم", required: true },
    { key: "cone_plate_sand_g", labelAr: "رمل المخروط والقاعدة", labelEn: "SAND IN CONE + PLATE", unit: "جم", required: true, hint: "من معايرة المخروط." },
    { key: "sand_density_g_cm3", labelAr: "كثافة الرمل", labelEn: "SAND BULK DENSITY", unit: "جم/سم³", required: true },
    { key: "can_no", labelAr: "رقم علبة الرطوبة", labelEn: "CAN NO." },
    { key: "wet_soil_can_g", labelAr: "تربة رطبة + علبة", labelEn: "WET SOIL + CAN", unit: "جم" },
    { key: "dry_soil_can_g", labelAr: "تربة جافة + علبة", labelEn: "DRY SOIL + CAN", unit: "جم" },
    { key: "can_g", labelAr: "وزن العلبة", labelEn: "CAN WT.", unit: "جم" },
    { key: "w_percent", labelAr: "الرطوبة (إدخال مباشر)", labelEn: "MOISTURE", unit: "٪", hint: "املأ إمّا أوزان العلبة الثلاثة، وإمّا هذا العمود. الرطوبة إلزامية — بدونها تصير الكثافة الجافة مساويةً للرطبة." },
    { key: "wet_density_g_cm3", labelAr: "الكثافة الرطبة (نووي)", labelEn: "WET DENSITY", unit: "جم/سم³", hint: "للجهاز النووي فقط." },
  ],
  exampleRows: [
    ["1", "3rd", "BASECOURSE", 2105, 6519, 3040, 1457, 1.67, "B-1", 129.6, 125.8, 30.2, null, null],
    ["2", "3rd", "BASECOURSE", 2131, 6455, 3070, 1457, 1.64, "B-2", 114.7, 111.5, 32.5, null, null],
    ["3", "3rd", "BASECOURSE", 2180, 6474, 3050, 1457, 1.64, "B-3", 114.7, 111.5, 32.5, null, null],
  ],
  exampleSource: "قراءات كشفكم الحقيقي (الكحيلي — 13/7/2026) كما هي، لتقارنوا الأعمدة بورقتكم.",
};

export const MOISTURE_SHEET: TemplateSheet = {
  id: "moisture",
  titleAr: "محتوى الرطوبة",
  testKey: "moisture",
  standard: "ASTM D2216",
  rowMeaningAr: "صفّ لكل قراءة (علبة).",
  rowsKey: "determinations",
  header: [
    { key: "method", labelAr: "طريقة التقرير", labelEn: "METHOD", standardSetting: true, hint: "A (تقريب 1٪) أو B (تقريب 0.1٪)" },
    { key: "oven_temp_c", labelAr: "حرارة الفرن", labelEn: "OVEN TEMP.", unit: "°م", standardSetting: true },
  ],
  headerExample: ["B", 110],
  columns: [
    { key: "container_id", labelAr: "رقم العلبة", labelEn: "CONTAINER No." },
    { key: "m_c", labelAr: "وزن العلبة الفارغة", labelEn: "MASS OF CONTAINER", unit: "جم", required: true },
    { key: "m_cws", labelAr: "العلبة + التربة الرطبة", labelEn: "CONTAINER + MOIST", unit: "جم", required: true },
    { key: "m_cs", labelAr: "العلبة + التربة الجافة", labelEn: "CONTAINER + DRY", unit: "جم", required: true },
  ],
  exampleRows: [
    ["B-1", 30.2, 129.6, 125.8],
    ["B-2", 32.5, 114.7, 111.5],
  ],
  exampleSource: "علبتا الرطوبة B-1 وB-2 من كشفكم نفسه (الكحيلي — 13/7/2026).",
};

export const PROCTOR_SHEET: TemplateSheet = {
  id: "proctor",
  titleAr: "بروكتور",
  testKey: "proctor",
  standard: "ASTM D698 / D1557",
  rowMeaningAr: "صفّ لكل نقطة دك.",
  rowsKey: "points",
  header: [
    { key: "method", labelAr: "الطريقة", labelEn: "METHOD", required: true, hint: 'مثال: "ASTM D1557 (D)"' },
    { key: "mold_mass_g", labelAr: "وزن القالب الفارغ", labelEn: "MOLD MASS", unit: "جم", required: true },
    { key: "gs", labelAr: "الوزن النوعي", labelEn: "SPECIFIC GRAVITY Gs" },
    { key: "required_rc_percent", labelAr: "أقل نسبة دك مطلوبة", labelEn: "SPECIFIED MIN. COMPACTION", unit: "٪" },
  ],
  headerExample: ["ASTM D1557 (D)", 4250, 2.7, 95],
  columns: [
    { key: "mold_soil_mass_g", labelAr: "القالب + التربة المدكوكة", labelEn: "MOLD + SOIL", unit: "جم", required: true },
    { key: "m_c", labelAr: "وزن علبة الرطوبة", labelEn: "CAN MASS", unit: "جم", required: true },
    { key: "m_cws", labelAr: "العلبة + التربة الرطبة", labelEn: "CAN + MOIST", unit: "جم", required: true },
    { key: "m_cs", labelAr: "العلبة + التربة الجافة", labelEn: "CAN + DRY", unit: "جم", required: true },
  ],
  exampleRows: [
    [8420, 30.1, 128.4, 124.9],
    [8610, 31.0, 131.2, 126.4],
    [8555, 30.5, 129.8, 124.1],
  ],
  // ‏يُقال كما هو: أرقامٌ معقولةُ الشكل لا قراءاتُ كشفٍ ولا مسألةٌ منشورة.
  exampleSource: "أرقامٌ توضيحيةٌ للشكل فقط — ليست قراءات كشف ولا مسألةً مرجعية. اكتب فوقها.",
};

/**
 * ‏**التدرّج الحبيبي.** مغلَّفُ المواصفة ليس في الورقة بقصد: هو حدُّ المشروع لا قراءةَ
 * ‏الفنيّ، وقد تُقارَن العيّنةُ الواحدة بأربعة مغلَّفات (النقل · الاستشاري · أرامكو)، وهذا
 * ‏لا يُكتب في جدول أعمدة. يُدخَل في النظام مرّةً ويُعاد استعماله.
 */
export const SIEVE_SHEET: TemplateSheet = {
  id: "sieve",
  titleAr: "التدرّج الحبيبي",
  testKey: "sieve",
  standard: "ASTM D6913 / C136",
  rowMeaningAr: "صفّ لكل منخل في الرصّة من الأكبر فتحةً إلى الأصغر، وآخرها القاع (Pan) بفتحة 0.",
  rowsKey: "sieves",
  header: [
    { key: "description", labelAr: "وصف العيّنة", labelEn: "DESCRIPTION", type: "text", required: true },
    { key: "location", labelAr: "الموقع / مصدر العيّنة", labelEn: "LOCATION", type: "text", required: true },
    {
      key: "mode", labelAr: "نوع المادة", labelEn: "MATERIAL TYPE", type: "text", required: true, standardSetting: true,
      hint: "soil (تربة) أو aggregate (ركام). ليست تسميةً فقط: تختلف بها حدودُ التحقّق وحسابُ النعومات — فلا تُترك فارغة.",
    },
    {
      key: "total_mass_g", labelAr: "وزن العيّنة الجافّة قبل النخل", labelEn: "TOTAL DRY MASS", unit: "جم",
      hint: "اتركه فارغًا إن لم يُوزن قبل النخل — يُجمع حينها من المحتجزات. وإن كُتب، قارَنه النظام بمجموع المحتجزات وأنذر إن تجاوز الفرق 0.3٪.",
    },
  ],
  headerExample: [
    "عيّنة تدرّج — مثال منشور",
    "University of Memphis CIVL-1101 worked example",
    "soil",
    617,
  ],
  columns: [
    { key: "label", labelAr: "اسم المنخل", labelEn: "SIEVE", type: "text", hint: 'كما يُكتب على المنخل: "No.4" · "3/8\\"" · "Pan".' },
    { key: "opening_mm", labelAr: "فتحة المنخل", labelEn: "OPENING", unit: "مم", type: "number", required: true, hint: "القاع (Pan) فتحته 0." },
    { key: "mass_retained_g", labelAr: "الوزن المحتجَز", labelEn: "MASS RETAINED", unit: "جم", type: "number", required: true },
  ],
  exampleRows: [
    ["No.4", 4.75, 28],
    ["No.10", 2.0, 42],
    ["No.20", 0.85, 48],
    ["No.40", 0.425, 128],
    ["No.60", 0.25, 221],
    ["No.100", 0.15, 86],
    ["No.200", 0.075, 40],
    ["Pan", 0, 24],
  ],
  exampleSource:
    "مسألة منشورة جوابها معلوم (University of Memphis CIVL-1101، عيّنة 617 جم): من يعبّئ بها يخرج بـ Cu = 2.94 و Cc = 1.21 والمار من 200 = 3.9٪.",
};

/**
 * ‏**حدود أتربرغ.** التجربتان في جدولٍ واحد كورقة المختبر، ويفرزهما عمود «نوع التجربة».
 *
 * ‏ونسبُ التدرّج (نعومات · رمل · حصى) ليست هنا: مصدرُها فحصُ التدرّج لا ورقةُ الحدود،
 * ‏وثلاثةُ أرقامٍ لا يجمعها 100٪ تقلب رمزَ التصنيف بصمت. يُدخلها الفنيّ في النظام حيث
 * ‏يُتحقَّق من مجموعها.
 */
export const ATTERBERG_SHEET: TemplateSheet = {
  id: "atterberg",
  titleAr: "حدود أتربرغ",
  testKey: "atterberg",
  standard: "ASTM D4318",
  rowMeaningAr: "صفّ لكل علبة: تجاربُ حدّ السيولة (LL) بعدد طرقاتها، وتجاربُ حدّ اللدونة (PL) بلا طرقات.",
  rowsKey: "ll_trials",
  rowSplit: {
    columnKey: "trial",
    map: {
      ll: "ll_trials", liquidlimit: "ll_trials", "حدالسيولة": "ll_trials", "سيولة": "ll_trials",
      pl: "pl_trials", plasticlimit: "pl_trials", "حداللدونة": "pl_trials", "لدونة": "pl_trials",
    },
    acceptedAr: "LL أو PL (ويُقبل «سيولة» و«لدونة»)",
  },
  header: [
    { key: "description", labelAr: "وصف العيّنة", labelEn: "DESCRIPTION", type: "text", required: true },
    { key: "location", labelAr: "الموقع / مصدر العيّنة", labelEn: "LOCATION", type: "text", required: true },
    {
      key: "ll_method", labelAr: "طريقة حدّ السيولة", labelEn: "LL METHOD", type: "text", required: true, standardSetting: true,
      hint: "A = متعدّد النقاط (ثلاث تجارب أو أكثر) · B = نقطة واحدة. الطريقة A هي المرجعية في D4318.",
    },
    {
      key: "organic", labelAr: "تربة عضوية؟", labelEn: "ORGANIC", type: "boolean", required: true,
      hint: "نعم / لا. تقلب رمزَ التصنيف بين CL وOL — فلا تُترك فارغة.",
    },
  ],
  headerExample: ["عيّنة حدود — مثال منشور", "مسألة مرجعية (ASTM D4318)", "A", "لا"],
  columns: [
    {
      key: "trial", labelAr: "نوع التجربة", labelEn: "TRIAL", type: "text", required: true,
      hint: "LL لتجربة حدّ السيولة · PL لتجربة حدّ اللدونة. صفٌّ بغيرهما لا يُستورد ويُقال لك.",
    },
    { key: "blows", labelAr: "عدد الطرقات", labelEn: "BLOWS", type: "number", hint: "لصفوف LL وحدها. يُترك فارغًا في صفوف PL." },
    { key: "m_c", labelAr: "وزن العلبة الفارغة", labelEn: "MASS OF CONTAINER", unit: "جم", type: "number", required: true },
    { key: "m_cws", labelAr: "العلبة + التربة الرطبة", labelEn: "CONTAINER + MOIST", unit: "جم", type: "number", required: true },
    { key: "m_cs", labelAr: "العلبة + التربة الجافة", labelEn: "CONTAINER + DRY", unit: "جم", type: "number", required: true },
  ],
  exampleRows: [
    ["LL", 15, 20.0, 61.7, 50.0],
    ["LL", 25, 20.0, 60.61, 50.0],
    ["LL", 35, 20.0, 59.9, 50.0],
    ["PL", null, 18.5, 45.34, 40.5],
    ["PL", null, 19.2, 47.26, 42.2],
  ],
  exampleSource:
    "مسألة D4318 مرجعية: نقاط السيولة (15، 39.0٪) و(25، 35.38٪) و(35، 33.0٪) وحدّ لدونة 22٪ — جوابها LL = 35 و PL = 22 و PI = 13. الأوزان أعلاه تُنتجها بالضبط.",
};

/** ‏**CBR.** جدولُ الاختراق كما في ورقة المختبر، والحملُ إمّا بالكيلونيوتن وإمّا بتدريج الحلقة. */
export const CBR_SHEET: TemplateSheet = {
  id: "cbr",
  titleAr: "نسبة تحمّل كاليفورنيا (CBR)",
  testKey: "cbr",
  standard: "ASTM D1883",
  rowMeaningAr: "صفّ لكل قراءة اختراق، ويبدأ الجدول بالاختراق 0. لا بدّ من قراءتَي 2.54 و5.08 مم.",
  rowsKey: "points",
  header: [
    { key: "description", labelAr: "وصف العيّنة", labelEn: "DESCRIPTION", type: "text", required: true },
    { key: "location", labelAr: "الموقع / مصدر العيّنة", labelEn: "LOCATION", type: "text", required: true },
    {
      key: "soaked", labelAr: "مغمورة؟", labelEn: "SOAKED", type: "boolean", required: true, mustBeAnswered: true,
      hint: "نعم / لا. **لا تُترك فارغة:** الفارغُ يُقرأ «غير مغمورة» ويُطبع على الكشف — و«CBR = 45٪» بلا حالتها الصحيحة تُقرأ قراءتين متناقضتين.",
    },
    { key: "swell_change_mm", labelAr: "تغيّر الارتفاع بالانتفاخ", labelEn: "SWELL ΔL", unit: "مم", type: "number", hint: "للعيّنة المغمورة وحدها (بعد 96 ساعة)." },
    { key: "specimen_height_mm", labelAr: "ارتفاع العيّنة الأصلي", labelEn: "SPECIMEN HEIGHT", unit: "مم", type: "number", standardSetting: true, hint: "قياسيّ 116.43 مم — يُترك فارغًا إن كان كذلك." },
    { key: "piston_area_mm2", labelAr: "مساحة المكبس", labelEn: "PISTON AREA", unit: "مم²", type: "number", standardSetting: true, hint: "قياسيّ 1935 مم² (3 بوصة²) — يُترك فارغًا إن كان كذلك." },
    {
      key: "ring_factor_kN_per_div", labelAr: "معامل حلقة القياس", labelEn: "RING FACTOR", unit: "ك.ن/تدريجة", type: "number", standardSetting: true,
      hint: "من شهادة معايرة الحلقة. يلزم إن كتبتَ التدريجات بدل الحمل.",
    },
    { key: "zero_offset_mm", labelAr: "تصحيح نقطة الصفر", labelEn: "ZERO OFFSET", unit: "مم", type: "number", standardSetting: true, hint: "إزاحةُ المماس عند تقعّر بداية المنحنى (D1883 §10). يُترك فارغًا إن لا تصحيح." },
  ],
  headerExample: ["عيّنة CBR — مثال منشور", "مسألة مرجعية (ASTM D1883)", "نعم", 2.33, 116.43, 1935, null, null],
  columns: [
    { key: "penetration_mm", labelAr: "الاختراق", labelEn: "PENETRATION", unit: "مم", type: "number", required: true },
    { key: "load_kN", labelAr: "الحمل", labelEn: "LOAD", unit: "ك.ن", type: "number", hint: "املأ إمّا هذا العمود وإمّا عمود التدريجات — لا كليهما." },
    { key: "ring_div", labelAr: "قراءة الحلقة", labelEn: "RING DIVISIONS", unit: "تدريجة", type: "number", hint: "تُحوَّل بمعامل الحلقة المكتوب في بيانات الكشف." },
  ],
  exampleRows: [
    [0, 0, null],
    [2.54, 6.00361, null],
    [5.08, 8.00482, null],
  ],
  exampleSource:
    "المسألة المرجعية لـ D1883 (مكبس 1935 مم²، إجهاد 450 رطل/بوصة² عند 0.1 بوصة و600 عند 0.2): جوابها CBR = 45.0٪ عند 0.1 بوصة و40.0٪ عند 0.2، وانتفاخ 2.0٪.",
};

/**
 * ‏**قرص التحميل.** الوحيدُ من أوراق الحقل الذي **بين أيدينا ورقتُه الأصلية من حمزة**،
 * ‏فأعمدتُه مطابَقةٌ عليها لا على تخميننا: مرحلةُ تحميلٍ تحتها قراءاتٌ زمنية على عدّادَين.
 *
 * ‏والصفُّ هنا **فترةٌ زمنية لا مرحلة** (`rowNest`): مرحلةٌ واحدة تجمعها صفوفُها برقمها،
 * ‏وهبوطُها متوسّطُ عدّاداتها في آخر فترة — وهي القراءة المستقرّة التي تعتمدها الورقة.
 * ‏وتسطيحُها صفًّا لكلّ مرحلة كان سيفقد الزمن كلَّه.
 *
 * ‏وشوطُ الرفع (التفريغ) يُكتب في الجدول نفسه بعمود «الشوط» — كما في الورقة الأصلية،
 * ‏لا في ورقةٍ ثانية.
 */
export const PLATE_LOAD_SHEET: TemplateSheet = {
  id: "plate_load",
  titleAr: "قرص التحميل",
  testKey: "plate_load",
  standard: "ASTM D1196",
  rowMeaningAr:
    "صفّ لكل قراءة زمنية داخل المرحلة (0:30 · 1:00 · 2:00 · 3:00 · 6:00). صفوفُ المرحلة الواحدة تحمل رقمَها نفسه، وهبوطُها متوسّطُ العدّادات في آخر فترة.",
  rowsKey: "stages",
  rowSplit: {
    columnKey: "cycle",
    map: {
      "تحميل": "stages", "حمل": "stages", load: "stages", loading: "stages",
      "تفريغ": "unload_stages", "رفع": "unload_stages", unload: "unload_stages", unloading: "unload_stages",
    },
    acceptedAr: "«تحميل» أو «تفريغ» (ويُقبل load وunload)",
  },
  rowNest: {
    groupByKey: "stage_no",
    stageKeys: ["pressure_mpa", "load_kN", "ring_div"],
    childKey: "intervals",
    arrayKey: { key: "gauges", from: ["gauge_1", "gauge_2", "gauge_3", "gauge_4"] },
  },
  header: [
    { key: "description", labelAr: "وصف العمل", labelEn: "DESCRIPTION", type: "text", required: true },
    { key: "location", labelAr: "الموقع", labelEn: "LOCATION", type: "text", required: true },
    { key: "point_no", labelAr: "رقم النقطة", labelEn: "POINT No.", type: "text" },
    { key: "plate_size_m", labelAr: "مقاس اللوحة", labelEn: "PLATE SIZE", unit: "م", type: "number", required: true, standardSetting: true, hint: "القطر للدائرية والضلع للمربّعة. القياسيّ 0.30 م." },
    { key: "plate_shape", labelAr: "شكل اللوحة", labelEn: "PLATE SHAPE", type: "text", standardSetting: true, hint: "circular (دائرية) أو square (مربّعة)." },
    { key: "gauge_count", labelAr: "عدد عدّادات الهبوط", labelEn: "GAUGES", type: "number", standardSetting: true, hint: "عادةً 2. يُقارَن بعدد الأعمدة المعبّأة." },
    {
      key: "jack_factor_kn_per_mpa", labelAr: "معامل الجاك", labelEn: "JACK FACTOR", unit: "ك.ن/ميجاباسكال", type: "number", standardSetting: true,
      hint: "لتحويل ضغط الجاك إلى حمل. اتركه فارغًا إن كتبتَ الحمل مباشرةً في عمود الحمل.",
    },
    { key: "jack_correction_kn", labelAr: "تصحيح الجاك", labelEn: "JACK CORRECTION", unit: "ك.ن", type: "number", standardSetting: true, hint: "يُطرح من الحمل لإظهار «القوة المصحّحة على اللوحة» كما في ورقتكم." },
    { key: "ring_factor_kN_per_div", labelAr: "معامل حلقة القياس", labelEn: "RING FACTOR", unit: "ك.ن/تدريجة", type: "number", standardSetting: true, hint: "من شهادة المعايرة. يلزم إن كتبتَ التدريجات." },
    { key: "procedure", labelAr: "إجراء التحميل", labelEn: "PROCEDURE", type: "text", standardSetting: true, hint: "slow (حملٌ مُثبَّت بقراءاتٍ زمنية) أو quick." },
    { key: "soil_desc", labelAr: "وصف التربة", labelEn: "TYPE OF SOIL", type: "text" },
    { key: "weather", labelAr: "حالة الجوّ", labelEn: "WEATHER", type: "text" },
    { key: "easting", labelAr: "الإحداثي الشرقي", labelEn: "EASTING", type: "text", hint: "يشترطه SAES-A-114 §5.2.1 في مشاريع أرامكو." },
    { key: "northing", labelAr: "الإحداثي الشمالي", labelEn: "NORTHING", type: "text" },
    { key: "test_depth_m", labelAr: "عمق الفحص", labelEn: "TEST DEPTH", unit: "م", type: "number" },
  ],
  headerExample: [
    "قرص تحميل — قراءات كشفكم JHDPRO-26-7-004 (علي العمري)",
    "اكتب موقع نقطة الفحص هنا",
    "1",
    0.3,
    "circular",
    2,
    null,
    0.05,
    null,
    "slow",
    "soil",
    "clear",
    null,
    null,
    null,
  ],
  columns: [
    { key: "cycle", labelAr: "الشوط", labelEn: "CYCLE", type: "text", required: true, hint: "«تحميل» لشوط التحميل، و«تفريغ» لشوط الرفع. صفٌّ بغيرهما لا يُستورد ويُقال لك." },
    { key: "stage_no", labelAr: "رقم المرحلة", labelEn: "STAGE No.", type: "text", required: true, hint: "صفوفُ المرحلة الواحدة تحمل الرقم نفسه — بها تُجمَع فتراتُها." },
    { key: "pressure_mpa", labelAr: "ضغط الجاك", labelEn: "JACK PRESSURE", unit: "ميجاباسكال", type: "number", hint: "يُكتب في صفوف المرحلة (يكفي أوّلها). يُحوَّل حملًا بمعامل الجاك." },
    { key: "load_kN", labelAr: "الحمل", labelEn: "LOAD", unit: "ك.ن", type: "number", hint: "إن كان الحمل مقروءًا مباشرةً من جدول معايرة الجاك — وهو أدقّ من التحويل الخطّي." },
    { key: "ring_div", labelAr: "قراءة الحلقة", labelEn: "RING DIV.", unit: "تدريجة", type: "number" },
    { key: "t_label", labelAr: "الزمن (كما يُكتب)", labelEn: "TIME", type: "text", hint: 'كما على الورقة: "0:30" · "6:00".' },
    { key: "t_min", labelAr: "الزمن بالدقائق", labelEn: "TIME (min)", unit: "دقيقة", type: "number", required: true, hint: "‏0:30 ⇐ 0.5 · 6:00 ⇐ 6. **به تُعرف القراءة المستقرّة** (الأكبر زمنًا)، فلا يُترك فارغًا." },
    { key: "gauge_1", labelAr: "العدّاد ١", labelEn: "GAUGE 1", unit: "مم", type: "number", required: true },
    { key: "gauge_2", labelAr: "العدّاد ٢", labelEn: "GAUGE 2", unit: "مم", type: "number" },
    { key: "gauge_3", labelAr: "العدّاد ٣", labelEn: "GAUGE 3", unit: "مم", type: "number" },
    { key: "gauge_4", labelAr: "العدّاد ٤", labelEn: "GAUGE 4", unit: "مم", type: "number" },
  ],
  exampleRows: [
    ["تحميل", "1", 5.0, 8.334, null, "6:00", 6, 3.03, 2.74, null, null],
    ["تحميل", "2", 10.0, 16.71, null, "6:00", 6, 3.8, 4.5, null, null],
    ["تحميل", "3", 15.0, 25.016, null, "6:00", 6, 5.32, 6.05, null, null],
    ["تحميل", "4", 20.0, 33.316, null, "6:00", 6, 7.6, 7.97, null, null],
    ["تحميل", "5", 25.0, 41.721, null, "6:00", 6, 8.5, 9.3, null, null],
    ["تفريغ", "6", 15.0, 25.016, null, "6:00", 6, 5.66, 6.44, null, null],
    ["تفريغ", "7", 10.0, 16.71, null, "6:00", 6, 4.0, 4.8, null, null],
    ["تفريغ", "8", 5.0, 8.334, null, "6:00", 6, 3.0, 3.66, null, null],
    ["تفريغ", "9", 0, 0, null, "6:00", 6, 0.55, 1.0, null, null],
  ],
  exampleSource:
    "قراءات كشفكم المُصدَر JHDPRO-26-7-004 (علي العمري — 13/7/2026): تسعُ مراحل بلوحة 30 سم وعدّادَين، وجوابها المطبوع على ورقتكم هبوط 8.90 مم عند 41.7 ك.ن ومعامل ردّ الفعل K = 66318 ك.ن/م³. واقتُصر هنا على القراءة المستقرّة (6:00) لكلّ مرحلة؛ اكتب فتراتك الخمس صفًّا صفًّا بنفس رقم المرحلة.",
};

export const TEMPLATE_SHEETS: TemplateSheet[] = [
  FIELD_DENSITY_SHEET,
  MOISTURE_SHEET,
  PROCTOR_SHEET,
  SIEVE_SHEET,
  ATTERBERG_SHEET,
  CBR_SHEET,
  PLATE_LOAD_SHEET,
];

/** صفّ المفاتيح الآلية داخل الملف — العنوان العربي للقراءة، وهذا الصفّ للمطابقة. */
export const MACHINE_KEY_ROW_LABEL = "المفتاح الآلي (لا تُعدّله)";
