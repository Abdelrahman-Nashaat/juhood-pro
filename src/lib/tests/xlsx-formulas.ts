/**
 * ‏ورقة «الحسابات» — **معادلات إكسل حيّة**، لا أرقامًا منسوخة.
 *
 * ‏لماذا وُجدت: طلبها م. حمزة نصًّا — «وفية نظام اكسل اقدر اشتغل المعادلات» (رسالة ٢٢)،
 * ‏وأعادها مع الرسوم والمرفقات (رسالة ٤٨). وكان تصديرُنا حتى الآن يكتب **القيم** فقط:
 * ‏ملفٌ يُفتح في إكسل ولا يَحسب شيئًا. فمن يغيّر وزنًا فيه لا يتغيّر عنده رقم.
 *
 * ‏ولها فائدة ثانية لا تقلّ: الخليّة التي **أخطأت في إكسل المختبر نفسه** — الكثافة الجافة
 * ‏التي كُتبت مساويةً للرطبة بلا القسمة على (1+w/100)، فرفعت نسبة دكٍّ راسبة إلى «مطابق» —
 * ‏هي هنا معادلةٌ ظاهرةٌ يقرؤها الفني بعينه. الصيغة تُرى، فتُراجَع.
 *
 * ‏وثالثة: هذه الورقة **شاهدٌ خارجيّ على محرّكنا**. إكسل (أو LibreOffice) يعيد الحساب
 * ‏بمحرّكه هو، فنقارن ناتجَه بناتجنا — `scripts/cross-check-excel/run.mts`. ولذلك:
 *
 * ⚠️ **لا تُكتب قيمةٌ مخزَّنة (`result`) مع أيّ معادلة.** لو كتبناها لقرأ الشاهدُ رقمَنا
 * ‏نحن ظانًّا أنه رقم إكسل، فيوافق نفسه ويُبلّغ اتّفاقًا كاذبًا. وبتركها فارغة، أيُّ قارئٍ
 * ‏لا يُعيد الحساب لا يُخرج رقمًا أصلًا — فيُكشَف بدل أن يمرّ. (`feedback-a-clean-tool-is-a-claim`)
 */

import type { TestKey } from "@/lib/types";

/** خليّة واحدة في صفّ: قياسٌ مُدخَل، أو معادلة، أو نصّ، أو فراغ. */
export type XlCell =
  | { v: number | null }
  | { f: string }
  | { t: string }
  | null;

/**
 * ‏مسارُ الحقل الخام الذي جاءت منه قيمةُ الصفّ.
 *
 * `array` ‏حاضرةٌ حين يكون كلُّ عمودٍ عنصرًا في مصفوفة (نقطة قياس · تجربة · منخل)،
 * ‏فالعمودُ `i` هو `raw[array][i][field]`. وغائبةٌ للقيم المفردة: `raw[field]`.
 */
export type XlSource = { array?: string; field: string };

export type XlRow = {
  /** مفتاح ثابت يُشار إليه من المعادلات عبر `{name}`. فريد داخل الورقة. */
  name: string;
  /** ‏مسارُ المصدر الخام — **بلا هذا لا تُحفظ الخليّة**. انظر `input()`. */
  src?: XlSource;
  labelAr: string;
  labelEn?: string;
  unit?: string;
  /** عدد الخانات العشرية المعروضة — الصفرُ الأخير معلومةُ دقّة لا زينة. */
  dp?: number;
  cells: XlCell[];
  /**
   * ‏قيمةُ محرّكنا لكل عمود — يقارنها الشاهد بما يُعيده إكسل.
   * ‏تُترك فارغة لصفٍّ لا يقابله حقلٌ محسوب عندنا.
   */
  expect?: (number | null)[];
  /** ‏سماحُ المقارنة المطلق لهذا الصفّ (محرّكنا يقرّب الوسائط؛ إكسل لا يقرّب). */
  tol?: number;
  /** ‏سماحٌ **نسبيّ** — للمقادير الكبيرة حيث يصير السماح المطلق بلا معنى (مثل K بـkN/m³). */
  relTol?: number;
  /** ‏صفٌّ عنوانٌ فاصل (بلا خلايا). */
  heading?: boolean;
};

export type XlSheet = {
  key: string;
  titleAr: string;
  /** ‏ترويسة الأعمدة (نقطة/تجربة/منخل…). */
  columns: string[];
  rows: XlRow[];
  /** ‏ملاحظاتٌ تُطبع أسفل الورقة (مواصفة، تحذير، تفسير). */
  notes?: string[];
};

/* ─────────────────────────── ‏أدوات صغيرة ─────────────────────────── */

const n = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** ‏كتلة الماء/الجاف من أوزان العلبة الثلاث — ASTM D2216 §11.1 Eq.(1). */
const W_FORMULA = "({m_cws}-{m_cs})/({m_cs}-{m_c})*100";

const arr = <T,>(len: number, f: (i: number) => T): T[] =>
  Array.from({ length: len }, (_, i) => f(i));

/**
 * ‏صفُّ قياسٍ مُدخَل.
 *
 * ‏و`src` — **مسارُ الحقل الخام — يُصرَّح هنا في السطر الذي يقرأ القيمة**، لأنّه المكان
 * ‏الوحيد الذي يعرفه. وبلا تصريحٍ لا سبيل إلى العكس: `Placed` في `layout.ts` يحمل
 * `{row, cols}` ‏فقط، واسمُ الصفّ `mold` لا يدلّ على `mold_mass_g`. فاشتقاقُ المسار
 * ‏من الاسم تخمينٌ **يكتب الرقم في الحقل الخطأ بصمت** — أخطرُ ما يمكن أن يقع هنا.
 *
 * ‏**وغيابُه يعني: لا يُحفَظ.** وهو الاتّجاه الآمن: من نسي التصريح أقفل خانةً، ومن خمّن
 * ‏أفسد قياسًا. ولذلك تبقى بلا `src`:
 *  · `plate_load: p,s` — مبنيّان من `result.summary.curve`، أي **مخرجاتٌ محسوبة ومقرَّبة**.
 *    ‏حفظُهما يحوّل ناتجًا مشتقًّا إلى «قياسٍ أصليّ» في سجلٍّ معتمَد.
 *  · `cbr: std01,std02` — ثوابتُ المعيار (6.894757 · 10.342136 MPa) لا قراءات.
 *  · `cbr: area,zero` — لهما افتراضٌ (`?? 1935` · `?? 0`)، فالمعروضُ قد يكون افتراضًا
 *    ‏لا قيمةً مخزَّنة؛ وحفظُه **يُجمِّد افتراضًا واقعةً**.
 *  · `cbr: pen,load` — مصفوفتُهما `loaded` **مُرشَّحة** من `points`، فرقمُ العمود لا
 *    ‏يساوي فهرسَ العنصر في الخام. تحتاج خريطةَ فهارس لا مسارًا.
 */
function input(
  name: string,
  labelAr: string,
  labelEn: string,
  vals: (number | null)[],
  unit?: string,
  dp?: number,
  src?: XlSource,
): XlRow {
  return { name, labelAr, labelEn, unit, dp, src, cells: vals.map((v) => ({ v })) };
}

/** ‏صفُّ معادلة — نفس الصيغة لكل عمود. */
function formula(
  name: string,
  labelAr: string,
  labelEn: string,
  cols: number,
  f: string,
  opts: { unit?: string; dp?: number; expect?: (number | null)[]; tol?: number; relTol?: number } = {},
): XlRow {
  return {
    name, labelAr, labelEn, unit: opts.unit, dp: opts.dp,
    cells: arr(cols, () => ({ f })),
    expect: opts.expect, tol: opts.tol, relTol: opts.relTol,
  };
}

const heading = (name: string, labelAr: string): XlRow =>
  ({ name, labelAr, cells: [], heading: true });

/* ─────────────────────────── ‏الوحدات ─────────────────────────── */

type Built = { raw: Record<string, unknown>; result: { fields: { key: string; value: unknown }[]; summary: Record<string, unknown> } };

const fieldVal = (b: Built, key: string): number | null => {
  const f = b.result.fields.find((x) => x.key === key);
  return f ? n(f.value) : null;
};

/** ‏محتوى الرطوبة — ASTM D2216. */
function moistureSheet(b: Built): XlSheet {
  const dets = (b.raw.determinations ?? []) as Record<string, unknown>[];
  const c = dets.length;
  return {
    key: "moisture",
    titleAr: "محتوى الرطوبة — ASTM D2216",
    columns: dets.map((d, i) => String(d.container_id || `قراءة ${i + 1}`)),
    rows: [
      heading("h_in", "القياسات المُدخَلة"),
      input("m_c", "وزن العلبة الفارغة", "Container (M_c)", dets.map((d) => n(d.m_c)), "g", 2, { array: "determinations", field: "m_c" }),
      input("m_cws", "العلبة + التربة الرطبة", "Container + moist (M_cws)", dets.map((d) => n(d.m_cws)), "g", 2, { array: "determinations", field: "m_cws" }),
      input("m_cs", "العلبة + التربة الجافة", "Container + dry (M_cs)", dets.map((d) => n(d.m_cs)), "g", 2, { array: "determinations", field: "m_cs" }),
      heading("h_calc", "المحسوبات (معادلات حيّة)"),
      formula("m_w", "كتلة الماء", "Mass of water", c, "{m_cws}-{m_cs}", { unit: "g", dp: 2 }),
      formula("m_s", "كتلة المادة الجافة", "Mass of dry solids", c, "{m_cs}-{m_c}", { unit: "g", dp: 2 }),
      formula("w", "محتوى الرطوبة w", "Water content", c, W_FORMULA, {
        unit: "%", dp: 1, tol: 0.06,
        expect: arr(c, (i) => fieldVal(b, `w_${i + 1}`)),
      }),
    ],
    notes: ["ASTM D2216 §11.1 Eq.(1): w = (M_cws − M_cs)/(M_cs − M_c) × 100"],
  };
}

/** ‏الكثافة الحقلية بالمخروط الرملي — ASTM D1556. سلسلةُ الخطأ الشهيرة كاملةً. */
function fieldDensitySheet(b: Built): XlSheet {
  const pts = (b.raw.points ?? []) as Record<string, unknown>[];
  const c = pts.length;
  const mdd = n(b.raw.mdd_ref);
  const nuclear = b.raw.method === "nuclear";
  const wFromCans = pts.map(
    (p) => n(p.wet_soil_can_g) != null && n(p.dry_soil_can_g) != null && n(p.can_g) != null,
  );
  // ‏لا تُخلط الطريقتان في صيغةٍ واحدة: عمودٌ بأوزان علبة يحسبها، وعمودٌ بإدخالٍ مباشر يُدخلها.
  const allCans = wFromCans.every(Boolean);

  const rows: XlRow[] = [
    heading("h_par", "المرجع والمعايير"),
    input("mdd", "الكثافة الجافة القصوى المرجعية (MDD)", "Max dry density (Proctor)", [mdd], "g/cm³", 3, { field: "mdd_ref" }),
    input("req", "أدنى نسبة دك مطلوبة", "Required RC", [n(b.raw.required_rc_percent)], "%", 1, { field: "required_rc_percent" }),
    heading("h_in", "القياسات المُدخَلة"),
  ];

  if (nuclear) {
    rows.push(input("rt", "الكثافة الرطبة (جهاز نووي)", "Wet density (nuclear)", pts.map((p) => n(p.wet_density_g_cm3)), "g/cm³", 3, { array: "points", field: "wet_density_g_cm3" }));
  } else {
    rows.push(
      input("jar_before", "الوعاء + المخروط قبل الاختبار", "Jar + cone before", pts.map((p) => n(p.jar_cone_before_g)), "g", 1, { array: "points", field: "jar_cone_before_g" }),
      input("jar_after", "الوعاء + المخروط بعد الاختبار", "Jar + cone after", pts.map((p) => n(p.jar_cone_after_g)), "g", 1, { array: "points", field: "jar_cone_after_g" }),
      input("cone_plate", "رمل المخروط + القاعدة (معايرة)", "Sand in cone + plate", pts.map((p) => n(p.cone_plate_sand_g)), "g", 1, { array: "points", field: "cone_plate_sand_g" }),
      input("sand_rho", "الكثافة المعايرة للرمل", "Sand bulk density", pts.map((p) => n(p.sand_density_g_cm3)), "g/cm³", 3, { array: "points", field: "sand_density_g_cm3" }),
      input("wet_soil", "وزن التربة الرطبة من الحفرة", "Wet soil from hole", pts.map((p) => n(p.wet_soil_g)), "g", 1, { array: "points", field: "wet_soil_g" }),
    );
  }

  if (allCans) {
    rows.push(
      input("m_cws", "العلبة + التربة الرطبة", "Can + moist", pts.map((p) => n(p.wet_soil_can_g)), "g", 2, { array: "points", field: "wet_soil_can_g" }),
      input("m_cs", "العلبة + التربة الجافة", "Can + dry", pts.map((p) => n(p.dry_soil_can_g)), "g", 2, { array: "points", field: "dry_soil_can_g" }),
      input("m_c", "وزن العلبة الفارغة", "Can", pts.map((p) => n(p.can_g)), "g", 2, { array: "points", field: "can_g" }),
    );
  }

  rows.push(heading("h_calc", "المحسوبات (معادلات حيّة)"));

  if (!nuclear) {
    rows.push(
      formula("sand_cone_hole", "الرمل في المخروط + الحفرة", "Sand in cone + hole", c, "{jar_before}-{jar_after}", { unit: "g", dp: 1 }),
      formula("sand_hole", "الرمل في الحفرة", "Sand in hole", c, "{sand_cone_hole}-{cone_plate}", { unit: "g", dp: 1 }),
      formula("vol", "حجم الحفرة", "Volume of hole", c, "{sand_hole}/{sand_rho}", { unit: "cm³", dp: 1 }),
      formula("rt", "الكثافة الرطبة ρt", "Wet density", c, "{wet_soil}/{vol}", {
        unit: "g/cm³", dp: 3, tol: 0.0006,
        expect: arr(c, (i) => fieldVal(b, `p${i + 1}_wet_density`)),
      }),
    );
  }

  rows.push(
    allCans
      ? formula("w", "نسبة الرطوبة w", "Water content", c, W_FORMULA, {
          unit: "%", dp: 1, tol: 0.06,
          expect: arr(c, (i) => fieldVal(b, `p${i + 1}_w`)),
        })
      : input("w", "نسبة الرطوبة w", "Water content", pts.map((p) => n(p.w_percent)), "%", 1, { array: "points", field: "w_percent" }),
    /*
     * ‏هذه هي الخليّة بعينها. في إكسل المختبر كانت `ρd = ρt` — بلا القسمة — فقفزت
     * ‏نسبة الدك من ٩٢٫٩٪ راسبة إلى ٩٦٫٦٪ «مطابق». هنا المعادلة مكشوفة على الورقة.
     */
    formula("rd", "الكثافة الجافة ρd = ρt/(1+w/100)", "Dry density", c, "{rt}/(1+{w}/100)", {
      unit: "g/cm³", dp: 3, tol: 0.0006,
      expect: arr(c, (i) => fieldVal(b, `p${i + 1}_dry_density`)),
    }),
  );

  if (mdd != null) {
    rows.push(
      formula("rc", "نسبة الدك النسبية RC", "Relative compaction", c, "{rd}/{$mdd}*100", {
        unit: "%", dp: 1, tol: 0.06,
        expect: arr(c, (i) => fieldVal(b, `p${i + 1}_rc`)),
      }),
    );
    if (n(b.raw.required_rc_percent) != null) {
      rows.push(formula("verdict", "الحكم", "Verdict", c, 'IF(ROUND({rc},1)>={$req},"مطابق","غير مطابق")'));
    }
  }

  return {
    key: "field_density",
    titleAr: `الكثافة الحقلية — ${nuclear ? "ASTM D6938 (نووي)" : "ASTM D1556 (المخروط الرملي)"}`,
    columns: pts.map((p, i) => `نقطة ${String(p.point_no || i + 1)}`),
    rows,
    notes: [
      "V = M_sand_in_hole / ρ_sand   ·   ρt = M_wet / V   ·   ρd = ρt/(1+w/100)   ·   RC = ρd/MDD × 100",
      "‏غيّر أيّ وزنٍ في الأعلى وسترى الكثافات ونسبة الدك تتغيّر — الخلايا معادلاتٌ لا أرقامًا منسوخة.",
    ],
  };
}

/** ‏بروكتور — الكثافة الجافة لكل نقطة، وذروة المنحنى بـLINEST. */
function proctorSheet(b: Built): XlSheet {
  const pts = (b.raw.points ?? []) as Record<string, unknown>[];
  const c = pts.length;
  const V = n(b.raw.mold_volume_cm3);
  const mold = n(b.raw.mold_mass_g);
  const summary = b.result.summary as Record<string, unknown>;

  return {
    key: "proctor",
    titleAr: `الدك (بروكتور) — ${String(b.raw.method ?? "ASTM D698")}`,
    columns: arr(c, (i) => `نقطة ${i + 1}`),
    rows: [
      heading("h_par", "ثوابت القالب"),
      input("V", "حجم القالب المعايَر", "Calibrated mold volume", [V], "cm³", 1, { field: "mold_volume_cm3" }),
      /*
       * ‏وزنُ القالب الفارغ: تركُه فارغًا كان يُحتسب صفرًا، فيُحسب **وزن القالب تربةً**.
       * ‏وجودُه هنا خليّةً ظاهرة يجعل النسيان مرئيًّا لمن يفتح الملف.
       */
      input("mold", "وزن القالب الفارغ", "Empty mold mass", [mold], "g", 1, { field: "mold_mass_g" }),
      input("gs", "الوزن النوعي Gs", "Specific gravity", [n(b.raw.gs)], "", 2, { field: "gs" }),
      heading("h_in", "القياسات المُدخَلة"),
      input("mold_soil", "القالب + التربة المدكوكة", "Mold + compacted soil", pts.map((p) => n(p.mold_soil_mass_g)), "g", 1, { array: "points", field: "mold_soil_mass_g" }),
      input("m_cws", "العلبة + التربة الرطبة", "Can + moist", pts.map((p) => n(p.m_cws)), "g", 2, { array: "points", field: "m_cws" }),
      input("m_cs", "العلبة + التربة الجافة", "Can + dry", pts.map((p) => n(p.m_cs)), "g", 2, { array: "points", field: "m_cs" }),
      input("m_c", "وزن العلبة الفارغة", "Can", pts.map((p) => n(p.m_c)), "g", 2, { array: "points", field: "m_c" }),
      heading("h_calc", "المحسوبات (معادلات حيّة)"),
      formula("rt", "الكثافة الرطبة ρt = (M−القالب)/V", "Wet density", c, "({mold_soil}-{$mold})/{$V}", { unit: "g/cm³", dp: 3 }),
      formula("w", "نسبة الرطوبة w", "Water content", c, W_FORMULA, { unit: "%", dp: 1 }),
      formula("rd", "الكثافة الجافة ρd", "Dry density", c, "{rt}/(1+{w}/100)", {
        unit: "g/cm³", dp: 3, tol: 0.0006,
        /*
         * `summary.points` ‏تحوي **النقاط الصالحة وحدها**؛ فإن استُبعدت نقطةٌ اختلّت
         * ‏المحاذاة مع الأعمدة. عند الاختلاف تُترك المقارنة بلا `expect` — ولا تُزاح.
         */
        expect: ((summary.points ?? []) as Record<string, unknown>[]).length === c
          ? (summary.points as Record<string, unknown>[]).map((p) => n(p.rd))
          : undefined,
      }),
      formula("zav", "خط انعدام الهواء ρ_zav", "Zero-air-voids", c, "{$gs}/(1+{w}*{$gs}/100)", { unit: "g/cm³", dp: 3 }),
      heading("h_peak", "ذروة المنحنى (انحدار تربيعي — نفس طريقة المحرّك)"),
      /*
       * ‏صفّان **متجاوران** ثم LINEST على الكتلة: مع y صفًّا واحدًا يقرأ إكسل كلّ صفٍّ
       * ‏من x متغيّرًا مستقلًّا. وكانت المحاولة الأولى `{w:range}^{1,2}` فأعطت `#VALUE!`
       * ‏في كل خليّة — لا تعمل إلّا بإدخالٍ مصفوفيّ. والورقة كانت ستخرج للمالك بخمس
       * ‏خلايا خطأ لولا أنّ الشاهد رصدها «لم تُحسب».
       */
      formula("wfit", "w  (متغيّر الانحدار الأول)", "w (regressor 1)", c, "{w}", { unit: "%", dp: 3 }),
      formula("w2", "w²  (متغيّر الانحدار الثاني)", "w squared", c, "{wfit}^2", { dp: 3 }),
      // ‏LINEST يُرجع المعاملات بعكس ترتيب المتغيّرات: أولًا معامل w² ثم معامل w ثم الثابت.
      { name: "qa", labelAr: "معامل a  (لـw²)", labelEn: "quad a", dp: 6,
        cells: [{ f: "INDEX(LINEST({rd:range},{wfit~w2:block}),1,1)" }] },
      { name: "qb", labelAr: "معامل b  (لـw)", labelEn: "quad b", dp: 6,
        cells: [{ f: "INDEX(LINEST({rd:range},{wfit~w2:block}),1,2)" }] },
      { name: "qc", labelAr: "الثابت c", labelEn: "quad c", dp: 6,
        cells: [{ f: "INDEX(LINEST({rd:range},{wfit~w2:block}),1,3)" }] },
      { name: "omc", labelAr: "الرطوبة المثلى OMC = −b/(2a)", labelEn: "Optimum moisture", unit: "%", dp: 1,
        cells: [{ f: "-{qb}/(2*{qa})" }], expect: [n(summary.omc)], tol: 0.06 },
      { name: "mdd", labelAr: "الكثافة الجافة القصوى MDD = c − b²/(4a)", labelEn: "Max dry density", unit: "g/cm³", dp: 3,
        cells: [{ f: "{qc}-{qb}^2/(4*{qa})" }], expect: [n(summary.mdd)], tol: 0.0006 },
    ],
    notes: [
      "ρt = (M_mold+soil − M_mold)/V   ·   ρd = ρt/(1+w/100)   ·   MDD/OMC = ذروة الانحدار التربيعي",
      "‏الذروة تُحسب هنا بـLINEST، وهي نفس المعادلات الطبيعية التي يحلّها محرّك التطبيق.",
    ],
  };
}

/** ‏حدود أتربرغ — منحنى السيولة ثم PI. */
function atterbergSheet(b: Built): XlSheet {
  const ll = (b.raw.ll_trials ?? []) as Record<string, unknown>[];
  const pl = (b.raw.pl_trials ?? []) as Record<string, unknown>[];
  const multipoint = (b.raw.ll_method ?? "A") === "A";
  const cols = Math.max(ll.length, pl.length);

  const rows: XlRow[] = [
    heading("h_ll", "تجارب حد السيولة (LL)"),
    input("blows", "عدد الضربات N", "Blows", ll.map((t) => n(t.blows)), "", 0, { array: "ll_trials", field: "blows" }),
    input("l_cws", "العلبة + الرطبة", "Can + moist", ll.map((t) => n(t.m_cws)), "g", 2, { array: "ll_trials", field: "m_cws" }),
    input("l_cs", "العلبة + الجافة", "Can + dry", ll.map((t) => n(t.m_cs)), "g", 2, { array: "ll_trials", field: "m_cs" }),
    input("l_c", "العلبة الفارغة", "Can", ll.map((t) => n(t.m_c)), "g", 2, { array: "ll_trials", field: "m_c" }),
    formula("lw", "رطوبة التجربة w", "Trial water content", ll.length,
      "({l_cws}-{l_cs})/({l_cs}-{l_c})*100", { unit: "%", dp: 2 }),
  ];

  if (multipoint) {
    rows.push(
      formula("logN", "log₁₀(N)  (عمود مساعد)", "log10(N)", ll.length, "LOG10({blows})", { dp: 4 }),
      { name: "ll", labelAr: "حد السيولة LL = القيمة عند ٢٥ ضربة", labelEn: "Liquid limit", unit: "%", dp: 0,
        cells: [{ f: "ROUND(SLOPE({lw:range},{logN:range})*LOG10(25)+INTERCEPT({lw:range},{logN:range}),0)" }],
        expect: [fieldVal(b, "ll")], tol: 0 },
    );
  } else {
    rows.push(
      formula("ll1", "LL من النقطة الواحدة = w·(N/25)^0.121", "One-point LL", ll.length,
        "{lw}*({blows}/25)^0.121", { unit: "%", dp: 2 }),
      { name: "ll", labelAr: "حد السيولة LL (متوسط مقرَّب)", labelEn: "Liquid limit", unit: "%", dp: 0,
        cells: [{ f: "ROUND(AVERAGE({ll1:range}),0)" }], expect: [fieldVal(b, "ll")], tol: 0 },
    );
  }

  rows.push(
    heading("h_pl", "تجارب حد اللدونة (PL)"),
    input("p_cws", "العلبة + الرطبة", "Can + moist", pl.map((t) => n(t.m_cws)), "g", 2, { array: "pl_trials", field: "m_cws" }),
    input("p_cs", "العلبة + الجافة", "Can + dry", pl.map((t) => n(t.m_cs)), "g", 2, { array: "pl_trials", field: "m_cs" }),
    input("p_c", "العلبة الفارغة", "Can", pl.map((t) => n(t.m_c)), "g", 2, { array: "pl_trials", field: "m_c" }),
    formula("pw", "رطوبة التجربة w", "Trial water content", pl.length,
      "({p_cws}-{p_cs})/({p_cs}-{p_c})*100", { unit: "%", dp: 2 }),
    { name: "pl", labelAr: "حد اللدونة PL (متوسط مقرَّب)", labelEn: "Plastic limit", unit: "%", dp: 0,
      cells: [{ f: "ROUND(AVERAGE({pw:range}),0)" }], expect: [fieldVal(b, "pl")], tol: 0 },
    heading("h_pi", "معامل اللدونة"),
    { name: "pi", labelAr: "معامل اللدونة PI = LL − PL", labelEn: "Plasticity index", unit: "%", dp: 0,
      cells: [{ f: 'IF({pl}>={ll},"NP",{ll}-{pl})' }],
      expect: [fieldVal(b, "pi")], tol: 0 },
  );

  return {
    key: "atterberg",
    titleAr: "حدود أتربرغ — ASTM D4318",
    columns: arr(cols, (i) => `تجربة ${i + 1}`),
    rows,
    notes: [
      "‏D4318 §12: LL هي قيمة المنحنى عند ٢٥ ضربة   ·   §18: PI = LL − PL بأعدادٍ صحيحة، وNP إذا PL ≥ LL.",
    ],
  };
}

/** ‏قرص التحميل — معامل رد الفعل K = P/S. */
function plateLoadSheet(b: Built): XlSheet {
  const summary = b.result.summary as Record<string, unknown>;
  /*
   * ‏المفتاح `curve` — لا `stages` ولا `points`. كتبتُ الاسمين الأخيرين تخمينًا أوّلَ مرّة
   * ‏فكانت الورقة تعود فارغة، أي **لا ورقةَ معادلاتٍ أصلًا في تصدير قرص التحميل** بصمت.
   * ‏وهي الوحدةُ نفسها التي فاتها `dpFromLabel` في الجولة الماضية للسبب نفسه: إصلاحٌ
   * ‏يُختبر على ورقةٍ ولا يُختبر على أختها. ولذلك صار لها الآن حالةٌ في الشاهد واختبار.
   */
  const curve = (summary.curve ?? []) as { q: number | null; s: number | null }[];
  const c = curve.length;
  if (!c) return { key: "plate_load", titleAr: "قرص التحميل", columns: [], rows: [] };

  const ksMax = n(summary.ks_max);
  // ‏K المُبلَّغ هو عند أقصى حمل — أي آخر مرحلةٍ في المنحنى الصاعد.
  const expectK = arr(c, (i) => (i === c - 1 ? ksMax : null));

  return {
    key: "plate_load",
    titleAr: "قرص التحميل — ASTM D1196",
    columns: arr(c, (i) => `مرحلة ${i + 1}`),
    rows: [
      heading("h_in", "المنحنى المقاس"),
      input("p", "الإجهاد المطبَّق q", "Applied stress", curve.map((x) => n(x.q)), "kN/m²", 1),
      input("s", "الهبوط المتوسط S", "Average settlement", curve.map((x) => n(x.s)), "mm", 2),
      heading("h_calc", "المحسوبات (معادلات حيّة)"),
      // ‏الهبوط بالمليمتر والإجهاد بالكيلونيوتن/م² ⇒ القسمة على (S/1000) تعطي kN/m³.
      formula("k", "معامل رد الفعل K = q/S", "Modulus of subgrade reaction", c,
        'IF({s}=0,"—",{p}/({s}/1000))', {
          unit: "kN/m³", dp: 2, relTol: 0.005, expect: expectK,
        }),
    ],
    notes: [
      "K = q / S — ASTM D1196.  ‏الوحدات: q بـkN/m² وS بالمليمتر ⇒ K بـkN/m³.",
      "‏القيمة المعتمدة في التقرير هي K عند أقصى حمل — أي المرحلة الأخيرة.",
    ],
  };
}

/** ‏التحليل المنخلي — المار التراكمي. */
function sieveSheet(b: Built): XlSheet {
  const sieves = (b.raw.sieves ?? []) as Record<string, unknown>[];
  const c = sieves.length;
  const total = n(b.raw.total_mass_g);
  // ‏صفٌّ يُرسَم ولا يُقارَن يبدو كصفٍّ متّفق. المار التراكمي يقابله `pct_passing` عندنا.
  const table = ((b.result.summary.table ?? []) as Record<string, unknown>[]);

  return {
    key: "sieve",
    titleAr: "التحليل المنخلي — ASTM D6913",
    columns: sieves.map((s, i) => String(s.label || `${n(s.opening_mm) ?? i} mm`)),
    rows: [
      heading("h_par", "الكتلة الكليّة"),
      /*
       * ‏صفٌّ مبنيٌّ يدًا لأنّ خليّتَه إمّا قيمةٌ مُدخَلة أو معادلةُ مجموع. و`src` يخصّ
       * ‏الحالة الأولى وحدَها — والثانيةُ معادلةٌ لا تُحفظ أصلًا. (‏أمسك الجردُ غيابَه هنا:
       * ‏صفٌّ لا يمرّ من `input()` كان سيفلت من التصريح.)
       */
      { name: "total", labelAr: "الكتلة الكليّة للعيّنة", labelEn: "Total sample mass", unit: "g", dp: 1,
        src: { field: "total_mass_g" },
        cells: [total != null ? { v: total } : { f: "SUM({ret:range})" }] },
      heading("h_in", "القياسات"),
      input("open", "فتحة المنخل", "Sieve opening", sieves.map((s) => n(s.opening_mm)), "mm", 3, { array: "sieves", field: "opening_mm" }),
      input("ret", "الوزن المحتجَز", "Mass retained", sieves.map((s) => n(s.mass_retained_g)), "g", 1, { array: "sieves", field: "mass_retained_g" }),
      heading("h_calc", "المحسوبات (معادلات حيّة)"),
      formula("pret", "% المحتجَز", "% retained", c, "{ret}/{$total}*100", { unit: "%", dp: 2 }),
      // ‏التراكمي: مجموع المحتجَز حتى هذا المنخل — مرجعٌ ممتدٌّ من أول عمود إلى العمود الحالي.
      formula("cum", "% المحتجَز التراكمي", "Cumulative % retained", c, "SUM({pret:upto})", { unit: "%", dp: 2 }),
      formula("pass", "% المار", "% passing", c, "100-{cum}", {
        unit: "%", dp: 1, tol: 0.011,
        expect: table.map((t) => n(t.pct_passing)),
      }),
    ],
    notes: [
      "% ‏المار = 100 − مجموع النِسَب المحتجَزة حتى هذا المنخل.  ‏الترتيب من الأكبر فتحةً إلى الأصغر.",
    ],
  };
}

/** CBR — ‏إجهاد المكبس عند كل اختراق، ثم النسبة إلى الإجهاد القياسي. */
function cbrSheet(b: Built): XlSheet {
  const pts = (b.raw.points ?? []) as Record<string, unknown>[];
  const loaded = pts.filter((p) => n(p.load_kN) != null);
  const c = loaded.length;
  if (c < 2) return { key: "cbr", titleAr: "CBR", columns: [], rows: [] };
  const area = n(b.raw.piston_area_mm2) ?? 1935;
  const zero = n(b.raw.zero_offset_mm) ?? 0;
  const summary = b.result.summary as Record<string, unknown>;

  return {
    key: "cbr",
    titleAr: "نسبة تحمّل كاليفورنيا CBR — ASTM D1883",
    columns: loaded.map((p) => `${n(p.penetration_mm) ?? "—"} mm`),
    rows: [
      heading("h_par", "ثوابت المكبس والمعايير"),
      input("area", "مساحة المكبس", "Piston area", [area], "mm²", 0),
      input("zero", "تصحيح نقطة الصفر", "Zero offset", [zero], "mm", 2),
      // ‏1000 psi و1500 psi بالميجاباسكال — ASTM D1883 §9.2.
      input("std01", "الإجهاد القياسي عند 2.54 مم", "Standard stress @0.1in", [6.894757], "MPa", 6),
      input("std02", "الإجهاد القياسي عند 5.08 مم", "Standard stress @0.2in", [10.342136], "MPa", 6),
      heading("h_in", "القياسات المُدخَلة"),
      input("pen", "الاختراق المقروء", "Penetration", loaded.map((p) => n(p.penetration_mm)), "mm", 2),
      input("load", "الحمل", "Load", loaded.map((p) => n(p.load_kN)), "kN", 3),
      heading("h_calc", "المحسوبات (معادلات حيّة)"),
      formula("pcorr", "الاختراق المصحَّح", "Corrected penetration", c, "{pen}-{$zero}", { unit: "mm", dp: 2 }),
      formula("stress", "إجهاد المكبس", "Piston stress", c, "{load}*1000/{$area}", { unit: "MPa", dp: 4 }),
      formula("cbrp", "CBR عند هذا الاختراق", "CBR at this penetration", c,
        'IF({pcorr}<=2.6,{stress}/{$std01}*100,IF({pcorr}<=5.2,{stress}/{$std02}*100,"—"))',
        { unit: "%", dp: 1 }),
      heading("h_out", "القيم المُبلَّغة"),
      { name: "cbr01", labelAr: "CBR عند 2.54 مم (0.1 بوصة)", labelEn: "CBR @0.1in", unit: "%", dp: 1,
        /*
         * ‏استيفاءٌ خطّي **محلّي** بين النقطتين المحيطتين بـ2.54 — لا انحدارٌ على المنحنى كلّه.
         * ‏وكانت المحاولة الأولى `FORECAST(2.54, كل الإجهادات, كل الاختراقات)`: انحدارٌ
         * ‏على النقاط الست فأعطى ٤٢٫١٪ بدل ٤٥٫٠٪. لم يكن خطأً في إكسل — بل في صيغتي أنا،
         * ‏ورصده المحرّكان معًا. MATCH ‏يجد النقطة السابقة، وOFFSET يقتطع زوجًا، وMIN
         * ‏يمنع تجاوزَ آخر عمود.
         */
        cells: [{ f: `FORECAST(2.54,OFFSET({$stress},0,MIN(MATCH(2.54,{pcorr:range},1),${c - 1})-1,1,2),OFFSET({$pcorr},0,MIN(MATCH(2.54,{pcorr:range},1),${c - 1})-1,1,2))/{$std01}*100` }],
        expect: [n(summary.cbr_0_1)], relTol: 0.005 },
    ],
    notes: [
      "‏إجهاد المكبس = الحمل(kN)×1000 / المساحة(mm²)   ·   CBR = الإجهاد ÷ الإجهاد القياسي × 100.",
      "‏الإجهاد القياسي: 6.894757 MPa (1000 psi) عند 0.1 بوصة و10.342136 MPa (1500 psi) عند 0.2 بوصة — ASTM D1883 §9.2.",
      "‏القيمة المعتمدة هي عند 0.1 بوصة، إلّا أن تكون 0.2 أكبر ويُعاد الاختبار مؤكِّدًا — وذلك حكمٌ يبقى في التطبيق.",
    ],
  };
}

/** ‏التحليل الكيميائي — المادة العضوية بالفقد بالحرق (D2974). */
function chemicalSheet(b: Built): XlSheet {
  const dry = n(b.raw.organic_oven_dry_g);
  const ash = n(b.raw.organic_ash_g);
  // ‏الكبريتات والكلوريد وpH تُدخَل مقيسةً مباشرة: لا معادلةَ لها، ووضعُ خانةٍ لها هنا
  // ‏يوهم بحسابٍ لا يجري. فالورقة تُبنى للفقد بالحرق وحده — أو لا تُبنى.
  if (dry == null || ash == null) return { key: "chemical", titleAr: "التحليل الكيميائي", columns: [], rows: [] };
  const om = b.result.fields.find((f) => f.key === "organic");

  return {
    key: "chemical",
    titleAr: "المادة العضوية بالفقد بالحرق — ASTM D2974",
    columns: ["العيّنة"],
    rows: [
      heading("h_in", "القياسات المُدخَلة"),
      input("dry", "كتلة العيّنة المجفَّفة بالفرن (B)", "Oven-dry mass", [dry], "g", 2, { field: "organic_oven_dry_g" }),
      input("ash", "كتلة الرماد بعد الحرق (C)", "Ash mass", [ash], "g", 2, { field: "organic_ash_g" }),
      heading("h_calc", "المحسوبات (معادلات حيّة)"),
      formula("ashpct", "نسبة الرماد", "Ash content", 1, "{ash}/{dry}*100", { unit: "%", dp: 2 }),
      formula("om", "المادة العضوية = 100 − الرماد", "Organic matter", 1, "100-{ashpct}", {
        unit: "%", dp: 1, tol: 0.06, expect: [om ? n(om.value) : null],
      }),
    ],
    notes: ["ASTM D2974: ‏المادة العضوية % = 100 − (C/B)×100."],
  };
}

const BUILDERS: Partial<Record<TestKey, (b: Built) => XlSheet>> = {
  moisture: moistureSheet,
  field_density: fieldDensitySheet,
  proctor: proctorSheet,
  atterberg: atterbergSheet,
  plate_load: plateLoadSheet,
  sieve: sieveSheet,
  cbr: cbrSheet,
  chemical: chemicalSheet,
};

/**
 * ‏تبني ورقة الحسابات لاختبارٍ ما، أو `null` إن لم تكن للوحدة ورقةٌ بعد.
 * ‏`null` ولا ورقةٌ فارغة: ورقةٌ بلا معادلات تُوهم أنّ ما فيها محسوب.
 */
export function buildFormulaSheet(
  testKey: string,
  raw: unknown,
  result: { fields: { key: string; value: unknown }[]; summary: unknown },
): XlSheet | null {
  const build = BUILDERS[testKey as TestKey];
  if (!build) return null;
  if (raw == null || typeof raw !== "object") return null;
  try {
    const sheet = build({
      raw: raw as Record<string, unknown>,
      result: {
        fields: result.fields,
        summary: (result.summary ?? {}) as Record<string, unknown>,
      },
    });
    return sheet.columns.length && sheet.rows.some((r) => !r.heading) ? sheet : null;
  } catch {
    // ‏شكلٌ خامٌ غير متوقَّع لا يُسقط التصدير كلّه — تُحذف الورقة وتبقى بقيّة الملف.
    return null;
  }
}

export const FORMULA_SHEET_KEYS = Object.keys(BUILDERS) as TestKey[];
