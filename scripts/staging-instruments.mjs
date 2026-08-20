/**
 * ‏أجهزة بيئة الاختبار — مصدر واحد تقرؤه البذرة ويقرؤه فحصُ التغطية.
 *
 * ‏**لماذا ملفّ منفصل:** البذرة سكربت ذو أثرٍ جانبيّ (يتّصل ويكتب)، فلا يُستورَد في اختبار
 * ‏وحدة. والقائمة هنا بيانات محضة، فيقرؤها الطرفان بلا تشغيل شيء —
 * ‏`src/lib/tests/staging-instruments.test.ts` يثبت أنها تُشبع **كل** متطلّب معايرة في
 * ‏`REQUIRED_EQUIPMENT`، وأن كل فئة مذكورة هنا فئةٌ يعرفها المنتج.
 *
 * ‏**العيب الذي أنشأ هذا الملفّ:** البذرة الأولى كتبت الفئتين `spt` و`molds`، وليست أيّ
 * ‏منهما فئةً في `EQUIPMENT_CATEGORY_AR` ولا في أيّ متطلّب. النتيجة: صفحة الأجهزة تعرض
 * ‏المفتاح الإنجليزي خامًا، و**لا اختبار على staging يمكن أن يجتاز بوّابة المعايرة** ⇒ لا
 * ‏شهادة تُصدَر أبدًا، فتبقى رحلات الشهادة «متخطّاة» بسببٍ يبدو نقصَ بيانات وهو في الحقيقة
 * ‏عيبٌ في البذرة. فئة خاطئة لا تُنتج خطأً — تُنتج صمتًا.
 *
 * ‏الفئات مأخوذة حرفيًّا من `EQUIPMENT_CATEGORY_AR` في `src/lib/types.ts`.
 */

/** @typedef {{code: string, nameAr: string, category: string, serial: string, maker: string, model: string, requiresCalibration: boolean}} StagingInstrument */

/** @type {StagingInstrument[]} */
export const STAGING_INSTRUMENTS = [
  { code: "EQ-ST-01", nameAr: "ميزان حسّاس ٠٫٠١غ (بيئة اختبار)", category: "balance", serial: "SN-STG-001", maker: "مورّد بيئة الاختبار", model: "STG-BAL-2200", requiresCalibration: true },
  { code: "EQ-ST-02", nameAr: "مطرقة اختراق قياسي آلية (بيئة اختبار)", category: "spt_hammer", serial: "SN-STG-002", maker: "مورّد بيئة الاختبار", model: "STG-SPT-AUTO", requiresCalibration: true },
  // ‏الجهاز الوحيد بلا معايرة — «لا تتطلب معايرة» فرعٌ حقيقي في الشارات، ولولا وجوده هنا
  // ‏لبقي بلا تنفيذ في أي رحلة.
  { code: "EQ-ST-03", nameAr: "قوالب دكّ قياسية (بيئة اختبار)", category: "compaction_mold", serial: "SN-STG-003", maker: "مورّد بيئة الاختبار", model: "STG-MOLD-100", requiresCalibration: false },
  { code: "EQ-ST-04", nameAr: "آخذة مشقوقة قياسية (بيئة اختبار)", category: "split_spoon", serial: "SN-STG-004", maker: "مورّد بيئة الاختبار", model: "STG-SS-51", requiresCalibration: true },
  { code: "EQ-ST-05", nameAr: "جهاز المخروط الرملي (بيئة اختبار)", category: "sand_cone", serial: "SN-STG-005", maker: "مورّد بيئة الاختبار", model: "STG-SC-165", requiresCalibration: true },
  { code: "EQ-ST-06", nameAr: "فرن تجفيف ١١٠°م (بيئة اختبار)", category: "oven", serial: "SN-STG-006", maker: "مورّد بيئة الاختبار", model: "STG-OVN-110", requiresCalibration: true },
  { code: "EQ-ST-07", nameAr: "حلقة تحميل معايرة (بيئة اختبار)", category: "proving_ring", serial: "SN-STG-007", maker: "مورّد بيئة الاختبار", model: "STG-PR-50", requiresCalibration: true },
  { code: "EQ-ST-08", nameAr: "مجموعة مناخل قياسية (بيئة اختبار)", category: "sieve_set", serial: "SN-STG-008", maker: "مورّد بيئة الاختبار", model: "STG-SV-8", requiresCalibration: true },
];

/**
 * ‏فئاتٌ كانت في البذرة الأولى وليست فئات المنتج — تُصحَّح في مكانها لا تُترك، لأن الصفوف
 * ‏كُتبت فعلًا على staging وحارس `not exists (code)` في البذرة لا يُحدِّث الموجود.
 */
export const LEGACY_CATEGORY_FIXES = [
  { code: "EQ-ST-02", from: "spt", to: "spt_hammer" },
  { code: "EQ-ST-03", from: "molds", to: "compaction_mold" },
];
