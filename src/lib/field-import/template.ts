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
 * الأمثلة ليست مخترعة: هي القراءات الحقيقية من كشف الكحيلي (2026-07-13) كما هي في قاعدة
 * البيانات، ليتعرّف عليها المختبر فورًا ويرى أن الأعمدة تطابق ورقته.
 */

export type TemplateColumn = {
  /** المفتاح الآلي — مسار الحقل داخل `raw_inputs`. هو ما يقرؤه المستورد. */
  key: string;
  labelAr: string;
  labelEn?: string;
  unit?: string;
  required?: boolean;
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
  /** حقول تخصّ الكشف كلّه لا الصفّ الواحد (تُكتب فوق الجدول). */
  header: TemplateColumn[];
  columns: TemplateColumn[];
  headerExample: (string | number | null)[];
  exampleRows: (string | number | null)[][];
};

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
    { key: "method", labelAr: "الطريقة", labelEn: "METHOD", hint: "sand_cone أو nuclear" },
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
};

export const MOISTURE_SHEET: TemplateSheet = {
  id: "moisture",
  titleAr: "محتوى الرطوبة",
  testKey: "moisture",
  standard: "ASTM D2216",
  rowMeaningAr: "صفّ لكل قراءة (علبة).",
  rowsKey: "determinations",
  header: [
    { key: "method", labelAr: "طريقة التقرير", labelEn: "METHOD", hint: "A (تقريب 1٪) أو B (تقريب 0.1٪)" },
    { key: "oven_temp_c", labelAr: "حرارة الفرن", labelEn: "OVEN TEMP.", unit: "°م" },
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
};

export const TEMPLATE_SHEETS: TemplateSheet[] = [FIELD_DENSITY_SHEET, MOISTURE_SHEET, PROCTOR_SHEET];

/** صفّ المفاتيح الآلية داخل الملف — العنوان العربي للقراءة، وهذا الصفّ للمطابقة. */
export const MACHINE_KEY_ROW_LABEL = "المفتاح الآلي (لا تُعدّله)";
