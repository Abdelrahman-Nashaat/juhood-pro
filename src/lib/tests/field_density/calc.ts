import { pct, roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { FieldDensityRaw, FieldDensityPoint } from "./schema";

const CITE_FD = "Sand cone: V_hole=M_sand_in_hole/ρ_sand; ρt=M_wet/V; ρd=ρt/(1+w/100) — ASTM D1556 (worked example w=9.1%, ρt=2.118, ρd=1.941).";
const CITE_RC = "Relative compaction RC = ρd,field/MDD ×100 — standard QC / USDA-NRCS ETN-4.";
const CITE_OMC = "‏رطوبة الدك داخل ±تسامح حول OMC المحددة بـASTM D1557 — SAES-A-114 §6.3.2.7 (إصدار 28/4/2004، ±3%).";
const CITE_W = "ASTM D2216 §11.1 Eq.(1): w = (M_cws−M_cs)/(M_cs−M_c)×100 — نفس المعادلة المتحقَّق منها في وحدة الرطوبة.";

/** نتيجة نقطة واحدة — تُطبع كعمود في كشف الكثافة الحقلية. */
export type FieldDensityPointResult = {
  point_no: string;
  layer_no: string | null;
  material: string | null;
  // أصداء ورقة الكشف (لطباعة الكشف كما هو):
  wet_soil_g: number | null;
  jar_cone_before_g: number | null;
  jar_cone_after_g: number | null;
  cone_plate_sand_g: number | null;
  sand_density_g_cm3: number | null;
  can_no: string | null;
  wet_soil_can_g: number | null;
  dry_soil_can_g: number | null;
  can_g: number | null;
  // المشتقات:
  sand_cone_hole_g: number | null; // SAND IN CONE + HOLE = قبل − بعد
  sand_in_hole_g: number | null;   // SAND IN HOLE = السابق − رمل المخروط+القاعدة
  volume_cm3: number | null;
  wet_density: number | null;
  w_percent: number | null;
  w_source: "cans" | "direct" | null;
  dry_density: number | null;
  rc: number | null;
  passed: boolean | null;
  /** ‏موضع النقطة — يُطبع على الكشف حين يُملأ (`SAES-A-114 §5.2.1`). */
  easting: number | null;
  northing: number | null;
  elevation_m: number | null;
  /** ‏انحراف الرطوبة عن المثلى (w − OMC)، بإشارته: الجافّ سالب والرطب موجب. */
  w_dev: number | null;
  /** ‏حكمُ الرطوبة وحده. `null` = لم تشترطه المواصفة أو نقص مُدخَل. */
  w_passed: boolean | null;
};

export function calcFieldDensity(raw: FieldDensityRaw): CalcResult {
  const gates: ValidityGate[] = [];
  const mdd = raw.mdd_ref ?? null;
  const required = raw.required_rc_percent ?? null;
  const omc = raw.omc_ref ?? null;
  const wTol = raw.moisture_tolerance_percent ?? null;
  // ‏الشرط يُقيَّم فقط حين تُذكر المواصفة **و**تُعرف الرطوبة المثلى. وسماحٌ بلا OMC
  // ‏لا معنى له، فيُقال ذلك بدل أن يُبتلع فيبدو الشرط مطبَّقًا وهو معطَّل.
  const wCheck = wTol != null && omc != null;
  if (wTol != null && omc == null) {
    gates.push({ id: "w_tol_no_omc", labelAr: `اشتُرط سماح رطوبة ±${wTol}% ولا توجد رطوبة مثلى (OMC) مرجعية — اربط اختبار بروكتور أو أدخل OMC، وإلا فالشرط غير مُقيَّم`, severity: "warning", passed: false });
  }
  const d3 = (v: number | null) => (v == null ? null : roundTo(v, 3));
  const d1 = (v: number | null) => (v == null ? null : roundTo(v, 1));

  const results: FieldDensityPointResult[] = raw.points.map((p: FieldDensityPoint, i: number) => {
    const n = p.point_no?.trim() || String(i + 1);
    const tag = raw.points.length > 1 ? ` — نقطة ${n}` : "";
    let wet: number | null = null;
    let volume: number | null = null;
    let sandConeHole: number | null = null;
    let sandInHole: number | null = null;

    if (raw.method === "nuclear") {
      wet = p.wet_density_g_cm3 ?? null;
      if (wet == null) gates.push({ id: `p${i + 1}_nuclear`, labelAr: `أدخل الكثافة الرطبة المقيسة بالجهاز النووي${tag}`, severity: "error", passed: false });
    } else {
      const missing = p.jar_cone_before_g == null || p.jar_cone_after_g == null || p.cone_plate_sand_g == null;
      if (missing) {
        gates.push({ id: `p${i + 1}_sand_readings`, labelAr: `أكمل أوزان المخروط الرملي (الوعاء قبل/بعد + رمل المخروط والقاعدة)${tag}`, severity: "error", passed: false });
      } else {
        sandConeHole = p.jar_cone_before_g! - p.jar_cone_after_g!;
        sandInHole = sandConeHole - p.cone_plate_sand_g!;
        if (sandInHole <= 0) gates.push({ id: `p${i + 1}_sand_used`, labelAr: `كتلة الرمل في الحفرة غير موجبة — راجع قراءات الرمل ووزن المخروط${tag}`, severity: "error", passed: false });
      }
      const rhoSand = p.sand_density_g_cm3 ?? 0;
      if (rhoSand <= 0) gates.push({ id: `p${i + 1}_sand_density`, labelAr: `أدخل الكثافة المعايرة للرمل${tag}`, severity: "error", passed: false });
      if (!(p.wet_soil_g && p.wet_soil_g > 0)) {
        gates.push({ id: `p${i + 1}_wet_mass`, labelAr: `أدخل كتلة التربة الرطبة المستخرجة من الحفرة${tag}`, severity: "error", passed: false });
      }
      if (rhoSand > 0 && sandInHole != null && sandInHole > 0) {
        volume = sandInHole / rhoSand;
        if (p.wet_soil_g && volume > 0) wet = p.wet_soil_g / volume;
      }
    }

    // الرطوبة: أوزان العلبة أولوية (D2216)، وإلا الإدخال المباشر.
    let w: number | null = null;
    let wSource: "cans" | "direct" | null = null;
    if (p.wet_soil_can_g != null && p.dry_soil_can_g != null && p.can_g != null) {
      const dryNet = p.dry_soil_can_g - p.can_g;
      const water = p.wet_soil_can_g - p.dry_soil_can_g;
      if (dryNet <= 0) gates.push({ id: `p${i + 1}_can_dry`, labelAr: `وزن التربة الجافة مع العلبة يجب أن يتجاوز وزن العلبة الفارغة${tag}`, severity: "error", passed: false });
      else if (water < 0) gates.push({ id: `p${i + 1}_can_wet`, labelAr: `الوزن الرطب مع العلبة أقل من الجاف — راجع أوزان علبة الرطوبة${tag}`, severity: "error", passed: false });
      else { w = pct(water, dryNet); wSource = "cans"; }
    } else if (p.w_percent != null) {
      w = p.w_percent;
      wSource = "direct";
    }

    // معقولية الرطوبة: w المنسية (0) تجعل ρd = ρt بصمت وقد تقلب حكم RC إلى نجاح زائف.
    if (w === 0) gates.push({ id: `p${i + 1}_w_zero`, labelAr: `نسبة الرطوبة 0% غير واقعية ميدانيًا — أدخل الرطوبة الفعلية${tag} (بدونها الكثافة الجافة = الرطبة)`, severity: "warning", passed: false });
    else if (w != null && w > 50) gates.push({ id: `p${i + 1}_w_high`, labelAr: `نسبة الرطوبة ${roundTo(w, 1)}% مرتفعة جدًا لأعمال الدك${tag} — تأكد من القيمة (خطأ عشري شائع: 9.1 تُكتب 91)`, severity: "warning", passed: false });

    const dry = wet != null && w != null ? wet / (1 + w / 100) : null;
    const rc = dry != null && mdd ? pct(dry, mdd) : null;
    let rcPassed: boolean | null = null;
    if (rc != null && required) rcPassed = roundTo(rc, 1) >= required;

    // ‏المعيار الثاني: رطوبة الدك حول المثلى. كان `omc_ref` يُطبع ولا يُقاس.
    const wDev = wCheck && w != null ? w - omc! : null;
    const wPassed = wDev == null ? null : Math.abs(roundTo(wDev, 1)) <= wTol!;
    if (wPassed === false) {
      gates.push({
        id: `p${i + 1}_w_tol`,
        labelAr: `رطوبة الدك ${roundTo(w!, 1)}%${tag} خارج المدى المسموح ${roundTo(omc! - wTol!, 1)}–${roundTo(omc! + wTol!, 1)}% (OMC ${omc} ±${wTol})`,
        severity: "error",
        passed: false,
      });
    }
    const pPassed: boolean | null =
      rcPassed == null && wPassed == null ? null : rcPassed !== false && wPassed !== false;
    if (rc != null && roundTo(rc, 1) > 110) gates.push({ id: `p${i + 1}_rc_high`, labelAr: `نسبة الدك ${roundTo(rc, 1)}%${tag} تتجاوز الحد الفيزيائي المعتاد (~105–110%) — راجع MDD المرجعية أو قياسات الكثافة`, severity: "warning", passed: false });

    return {
      point_no: n,
      layer_no: p.layer_no?.trim() || null,
      material: p.material?.trim() || null,
      wet_soil_g: p.wet_soil_g ?? null,
      jar_cone_before_g: p.jar_cone_before_g ?? null,
      jar_cone_after_g: p.jar_cone_after_g ?? null,
      cone_plate_sand_g: p.cone_plate_sand_g ?? null,
      sand_density_g_cm3: p.sand_density_g_cm3 ?? null,
      can_no: p.can_no?.trim() || null,
      wet_soil_can_g: p.wet_soil_can_g ?? null,
      dry_soil_can_g: p.dry_soil_can_g ?? null,
      can_g: p.can_g ?? null,
      sand_cone_hole_g: d1(sandConeHole),
      sand_in_hole_g: d1(sandInHole),
      volume_cm3: d1(volume),
      wet_density: d3(wet),
      w_percent: d1(w),
      w_source: wSource,
      dry_density: d3(dry),
      rc: d1(rc),
      passed: pPassed,
      easting: p.easting ?? null,
      northing: p.northing ?? null,
      elevation_m: p.elevation_m ?? null,
      w_dev: d1(wDev),
      w_passed: wPassed,
    };
  });

  if (mdd == null) gates.push({ id: "mdd", labelAr: "لم تُربط كثافة بروكتور القصوى (MDD) — لا يمكن حساب نسبة الدك", severity: "warning", passed: false });
  else if (mdd < 1.0 || mdd > 2.5) gates.push({ id: "mdd_range", labelAr: `MDD المُدخلة (${mdd}) خارج النطاق المعتاد للتربة 1.0–2.5 g/cm³ — تأكد من القيمة والوحدة`, severity: "warning", passed: false });

  // نسبة الدك كلّها معلّقة على رقم واحد: MDD. حين يُكتب يدويًّا لا شيء يقابله بمصدره،
  // وهذا بالضبط ما وقع في تقرير المختبر الحقيقي (3rd layer, alkuhaili, 13/7/2026): كتلة
  // بروكتور المرجعية أعلنت MDD = 2.2 جم/سم³ بينما احتُسبت نسبة الدك على 1.80 — وبـ2.2
  // تهبط النقاط الثلاث من «96.6/96.8/97.0 مطابق» إلى ما دون 80% أي رسوب تامّ. الربط
  // بالاختبار المرجعي يجعل الرقمين واحدًا بحكم البناء، ويفعّل حارس المصدر في طبقة الحفظ.
  const mddManual = mdd != null && !raw.mdd_source_test_id;
  if (mddManual) {
    gates.push({
      id: "mdd_manual",
      labelAr: `الكثافة الجافة القصوى (${mdd}) مُدخلة يدويًا وغير مربوطة باختبار بروكتور معتمد. نسبة الدك بأكملها مبنية على هذا الرقم — اربطه بالاختبار المرجعي ليُتحقَّق منه آليًا عند كل حفظ.`,
      severity: "warning",
      passed: false,
    });
  }

  // الحكم الكلي: كل النقاط التي حُسبت لها RC يجب أن تنجح؛ اكتمال ناقص = بلا حكم (تحجبه بوابات الخطأ).
  const rcs = results.filter((r) => r.rc != null);
  let passed: boolean | null = null;
  if (required && rcs.length) {
    if (rcs.some((r) => r.passed === false)) passed = false;
    else if (rcs.length === results.length && rcs.every((r) => r.passed === true)) passed = true;
  }
  // ‏ورسوبٌ في الرطوبة يُسقِط الحكم ولو نجحت الكثافة: مادّةٌ دُكّت خارج مدى الرطوبة
  // ‏قد تبلغ الكثافة المطلوبة لحظتَها ثمّ تهبط لاحقًا — ولذلك اشترطتها المواصفة أصلًا.
  if (results.some((r) => r.w_passed === false)) passed = false;
  const minRc = rcs.length ? Math.min(...rcs.map((r) => r.rc!)) : null;

  const multi = results.length > 1;
  const fields: ComputedField[] = [];
  results.forEach((r, i) => {
    const tag = multi ? ` — نقطة ${r.point_no}` : "";
    fields.push({ key: `p${i + 1}_wet_density`, labelAr: `الكثافة الرطبة ρt${tag}`, value: r.wet_density, unit: "g/cm³", trust: "A", citation: CITE_FD });
    fields.push({ key: `p${i + 1}_w`, labelAr: `نسبة الرطوبة w${tag}`, value: r.w_percent, unit: "%", trust: "A", citation: r.w_source === "cans" ? CITE_W : CITE_FD });
    fields.push({ key: `p${i + 1}_dry_density`, labelAr: `الكثافة الجافة الميدانية ρd${tag}`, value: r.dry_density, unit: "g/cm³", trust: "A", citation: CITE_FD, certified: true });
    if (r.w_dev != null) {
      fields.push({
        key: `p${i + 1}_w_dev`, labelAr: `انحراف الرطوبة عن المثلى${tag}`, value: r.w_dev, unit: "%",
        trust: "A", citation: CITE_OMC, certified: true,
        note: r.w_passed == null ? undefined : r.w_passed ? `داخل ±${wTol}%` : `خارج ±${wTol}%`,
      });
    }
    if (r.rc != null) fields.push({ key: `p${i + 1}_rc`, labelAr: `نسبة الدك النسبية (RC)${tag}`, value: r.rc, unit: "%", trust: "A", citation: CITE_RC, certified: true, note: r.passed == null ? undefined : r.passed ? "مطابق" : "غير مطابق للحد المطلوب" });
  });
  if (multi && minRc != null && rcs.length === results.length) {
    fields.push({ key: "min_rc", labelAr: "أدنى نسبة دك بين النقاط", value: roundTo(minRc, 1), unit: "%", trust: "A", citation: CITE_RC, certified: true, note: passed == null ? undefined : passed ? "جميع النقاط مطابقة" : "توجد نقاط غير مطابقة" });
  }

  const summary = {
    method: raw.method,
    description: raw.description?.trim() || null,
    location: raw.location?.trim() || null,
    points: results,
    mdd_ref: mdd,
    omc_ref: raw.omc_ref ?? null,
    proctor_method: raw.proctor_method?.trim() || null,
    mdd_source_test_id: raw.mdd_source_test_id ?? null,
    /** يُطبع على الكشف: هل MDD مربوطة باختبار معتمد أم مكتوبة يدويًا؟ */
    mdd_manual: mddManual,
    required_rc: required,
    moisture_tolerance: wTol,
    moisture_window: wCheck ? [roundTo(omc! - wTol!, 1), roundTo(omc! + wTol!, 1)] : null,
    layer_thickness_cm: raw.layer_thickness_cm ?? null,
    min_rc: minRc == null ? null : roundTo(minRc, 1),
    citations: { density: CITE_FD, rc: CITE_RC, moisture: CITE_W, omc_window: CITE_OMC },
  };

  return { fields, summary, gates, passed };
}
