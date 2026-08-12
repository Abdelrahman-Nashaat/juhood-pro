import { roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { SptRaw, SptInterval } from "./schema";

// ── Tier A — تعريفات ASTM D1586 نفسها ────────────────────────────────────────
const CITE_N =
  "N = مجموع ضربات الزيادتين الثانية والثالثة (٣٠٠ مم الأخيرة) من دقّ ٤٥٠ مم على ثلاث زيادات ١٥٠ مم؛ " +
  "الزيادة الأولى دقّة استقرار (seating drive) لا تدخل في N — ASTM D1586 (تعريف مقاومة الاختراق القياسية).";
const CITE_REFUSAL =
  "الرفض (refusal): ٥٠ ضربة خلال أي زيادة ١٥٠ مم واحدة، أو ١٠٠ ضربة إجمالًا، أو ١٠ ضربات متتالية بلا تقدّم للآخذة؛ " +
  "يُبلَّغ عندها بالاختراق الجزئي بصيغة «ضربات/مم» — ASTM D1586.";
const CITE_DIMS =
  "الآخذة المشقوقة القياسية: قطر خارجي ٥١ مم وقطر داخلي ٣٥ مم؛ المطرقة ٦٣٫٥ كجم بسقوط حرّ ٧٦٢ مم — ASTM D1586.";

// ── Tier B — ليست في D1586؛ كل معامل بمصدره المستقل ─────────────────────────
const CITE_N60 =
  "N60 = N · C_E · C_B · C_S · C_R حيث C_E = ER/60 — Skempton (1986)؛ جداول المعاملات كما اعتمدها " +
  "Youd et al. (2001) NCEER/NSF workshop. غير واردة في ASTM D1586 ⇒ Tier B.";
const CITE_CR =
  "C_R (طول القضبان): >١٠ م = 1.00 · ٦–١٠ م = 0.95 · ٤–٦ م = 0.85 · ٣–٤ م = 0.75 — Youd et al. (2001).";
const CITE_CB =
  "C_B (قطر الجسّة): ٦٥–١١٥ مم = 1.00 · ١٥٠ مم = 1.05 · ٢٠٠ مم = 1.15 — Youd et al. (2001).";
const CITE_CS =
  "C_S (الآخذة): قياسية ببطانة = 1.00 · بلا بطانة = 1.20 (مدى ١٫١–١٫٣) — Youd et al. (2001).";
const CITE_N160 =
  "(N1)60 = N60 · C_N، C_N = √(Pa/σ'v0) ≤ 1.7 مع Pa = ١٠٠ kPa — Liao & Whitman (1986) كما اعتمدها Youd et al. (2001). Tier B.";
const CITE_DR =
  "أوصاف الكثافة النسبية للتربة الحبيبية بدلالة N: ٠–٤ سائبة جدًا · ٤–١٠ سائبة · ١٠–٣٠ متوسطة · ٣٠–٥٠ كثيفة · >٥٠ كثيفة جدًا — Terzaghi & Peck (1948). وصف تصنيفي تقريبي، ليس في D1586 ⇒ Tier B.";
const CITE_CONSIST =
  "أوصاف قوام التربة المتماسكة بدلالة N: <٢ لينة جدًا · ٢–٤ لينة · ٤–٨ متوسطة · ٨–١٥ قاسية · ١٥–٣٠ قاسية جدًا · >٣٠ صلبة — Terzaghi & Peck (1948). ⇒ Tier B.";

/** الكود السعودي — مؤشّر اشتباه سبخة (تحذير استرشادي، ليس قيمة معتمدة). */
const SBC_SABKHA_NOTE =
  "SBC 303-AR-2024 §2 يعدّ التربة اللينة جدًا بعدد ضربات SPT في نطاق ٠–٨ (وفق ASTM D1586) أحد مؤشّرات " +
  "الاشتباه بالتربة السبخية — مع تغيّر الأملاح وارتفاع محتواها والتباين الجانبي/الرأسي الكبير.";

const SEATING_MM = 150;
const PA_KPA = 100;

export type SptIntervalResult = {
  depth_from_m: number;
  depth_to_m: number;
  /** N الخام حين اكتمل الاختراق؛ null عند الرفض قبل إتمام ٤٥٠ مم. */
  n_value: number | null;
  /** التمثيل المعتمد للتبليغ: "23" أو "50/75mm" عند الرفض. */
  n_display: string;
  refusal: boolean;
  refusal_reason_ar: string | null;
  total_blows: number;
  /** اختراق الزيادتين ٢+٣ فعليًّا (مم) — ٣٠٠ عند الاكتمال. */
  driven_mm: number;
  rod_length_m: number;
  recovery_pct: number | null;
  n60: number | null;
  n1_60: number | null;
  cn: number | null;
  sigma_v0_eff_kpa: number | null;
  description_ar: string | null;
  uscs: string | null;
  consistency_ar: string | null;
};

/** C_R — طول القضبان (Youd et al. 2001). */
function rodFactor(rodM: number): number {
  if (rodM > 10) return 1.0;
  if (rodM >= 6) return 0.95;
  if (rodM >= 4) return 0.85;
  return 0.75;
}

/** C_B — قطر الجسّة (Youd et al. 2001). غياب القطر ⇒ محايد. */
function boreFactor(dMm: number | null | undefined): number {
  if (dMm == null) return 1.0;
  if (dMm <= 115) return 1.0;
  if (dMm <= 150) return 1.05;
  return 1.15;
}

/** C_S — البطانة (Youd et al. 2001). */
function samplerFactor(liner: SptRaw["sampler_liner"]): number {
  return liner === "without_liner" ? 1.2 : 1.0;
}

function granularAr(n: number): string {
  if (n < 4) return "سائبة جدًا";
  if (n < 10) return "سائبة";
  if (n < 30) return "متوسطة الكثافة";
  if (n <= 50) return "كثيفة";
  return "كثيفة جدًا";
}
function cohesiveAr(n: number): string {
  if (n < 2) return "لينة جدًا";
  if (n < 4) return "لينة";
  if (n < 8) return "متوسطة القوام";
  if (n < 15) return "قاسية";
  if (n < 30) return "قاسية جدًا";
  return "صلبة";
}

/** الإجهاد الرأسي الفعّال عند عمق z، بالتكامل عبر منسوب المياه. */
function effectiveStress(
  z: number,
  gamma: number | null | undefined,
  gammaSat: number | null | undefined,
  wt: number | null | undefined,
): number | null {
  if (gamma == null) return null;
  const gs = gammaSat ?? gamma;
  if (wt == null || z <= wt) return gamma * z;
  return gamma * wt + (gs - 9.81) * (z - wt);
}

export function calcSpt(raw: SptRaw): CalcResult {
  const gates: ValidityGate[] = [];
  const er = raw.energy_ratio_pct ?? null;

  // ── بوّابات مطابقة الجهاز لـ D1586 (Tier A — أبعاد منصوصة) ──
  if (raw.sampler_od_mm != null && Math.abs(raw.sampler_od_mm - 51) > 1.5) {
    gates.push({ id: "sampler_od", labelAr: `القطر الخارجي للآخذة ${raw.sampler_od_mm} مم يخالف الآخذة القياسية (٥١ مم) — ASTM D1586`, severity: "error", passed: false });
  }
  if (raw.sampler_id_mm != null && Math.abs(raw.sampler_id_mm - 35) > 1.5) {
    gates.push({ id: "sampler_id", labelAr: `القطر الداخلي للآخذة ${raw.sampler_id_mm} مم يخالف الآخذة القياسية (٣٥ مم) — ASTM D1586`, severity: "error", passed: false });
  }
  if (raw.hammer_mass_kg != null && Math.abs(raw.hammer_mass_kg - 63.5) > 0.5) {
    gates.push({ id: "hammer_mass", labelAr: `كتلة المطرقة ${raw.hammer_mass_kg} كجم تخالف المنصوص (٦٣٫٥ كجم) — ASTM D1586`, severity: "error", passed: false });
  }
  if (raw.hammer_drop_mm != null && Math.abs(raw.hammer_drop_mm - 762) > 15) {
    gates.push({ id: "hammer_drop", labelAr: `مسافة سقوط المطرقة ${raw.hammer_drop_mm} مم تخالف المنصوص (٧٦٢ مم) — ASTM D1586`, severity: "error", passed: false });
  }
  if (er == null) {
    gates.push({
      id: "energy_ratio",
      labelAr: "لم تُعلَن نسبة طاقة المطرقة ER% ⇒ لا يُحسب N60 ولا (N1)60. أدخلها من قياس/معايرة المطرقة المستخدمة.",
      severity: "warning",
      passed: false,
    });
  }

  const results: SptIntervalResult[] = [];

  for (let i = 0; i < raw.intervals.length; i++) {
    const iv: SptInterval = raw.intervals[i];
    const label = `الفترة ${i + 1} (${iv.depth_from_m} م)`;
    const incs = [iv.inc1, iv.inc2, iv.inc3];
    const blows = incs.map((c) => c?.blows ?? null);
    // اختراق افتراضي ١٥٠ مم لكل زيادة أُدخلت ضرباتها ولم يُسجَّل لها اختراق أقل.
    const pens = incs.map((c, k) => (c?.pen_mm != null ? c.pen_mm : blows[k] != null ? SEATING_MM : 0));

    const totalBlows = blows.reduce<number>((a, b) => a + (b ?? 0), 0);
    // D1586 يوقف التجربة بمجرّد بلوغ ٥٠ ضربة **داخل** أي زيادة ١٥٠ مم — بصرف النظر عن اكتمال
    // اختراق تلك الزيادة. كان الشرط هنا يشترط زيادةً ناقصة معها، فيخالف نصّ CITE_REFUSAL نفسه.
    const incHit50 = blows.some((b) => (b ?? 0) >= 50);
    const noAdvance = incs.some((c, k) => (blows[k] ?? 0) >= 10 && (c?.pen_mm ?? SEATING_MM) === 0);
    const incomplete = pens.some((p, k) => blows[k] != null && p < SEATING_MM);

    let refusal = false;
    let reason: string | null = null;
    if (noAdvance) { refusal = true; reason = "١٠ ضربات أو أكثر بلا تقدّم للآخذة"; }
    else if (incHit50) { refusal = true; reason = "٥٠ ضربة خلال زيادة ١٥٠ مم واحدة"; }
    else if (totalBlows >= 100) { refusal = true; reason = "١٠٠ ضربة إجمالًا"; }
    else if (incomplete) { refusal = true; reason = "لم يكتمل الاختراق المطلوب للزيادة"; }

    // N = زيادة ٢ + زيادة ٣، ولا يُعرَّف إلا إذا اكتملت كلتاهما ١٥٠ مم.
    const inc2Full = blows[1] != null && pens[1] >= SEATING_MM;
    const inc3Full = blows[2] != null && pens[2] >= SEATING_MM;
    const nValue = inc2Full && inc3Full ? (blows[1] as number) + (blows[2] as number) : null;
    const drivenMm = (inc2Full ? SEATING_MM : pens[1]) + (inc3Full ? SEATING_MM : pens[2]);

    // صيغة التبليغ عند الاختراق الجزئي: "50/75mm" (ضربات الزيادة المتوقّفة / اختراقها).
    let display: string;
    if (nValue != null && !refusal) {
      display = String(nValue);
    } else {
      const stopIdx = pens.findIndex((p, k) => blows[k] != null && p < SEATING_MM);
      if (stopIdx >= 0) display = `${blows[stopIdx] ?? 0}/${roundTo(pens[stopIdx], 0)}mm`;
      else if (nValue != null) display = String(nValue);
      else display = `${totalBlows}/${roundTo(pens.reduce((a, b) => a + b, 0), 0)}mm`;
    }

    // بوّابة النقص تُفتح فقط حين تكون الفترة **ناقصة بلا سبب**: لا N ولا رفض.
    // عند الرفض توقف D1586 الدقّ بنفسها، فالزيادة غير المدقوقة نتيجةٌ لا نقصُ إدخال — وكان
    // اشتراطها يعطّل «إكمال الإدخال» لكل جسّة تصل الرفض، وهو الغالب على الطبقات الصخرية هنا.
    if (nValue == null && !refusal) {
      gates.push({
        id: `iv${i}_blows`,
        labelAr: `${label}: أدخل ضربات الزيادتين الثانية والثالثة — منهما تُحسب N. وإن توقّف الدقّ فسجّل الاختراق الفعلي بالمليمتر ليُبلَّغ رفضًا.`,
        severity: "error",
        passed: false,
      });
    }

    const depthTo = iv.depth_to_m ?? roundTo(iv.depth_from_m + 0.45, 2);
    const rodLen = iv.rod_length_m ?? depthTo;

    // ── Tier B: التصحيحات ──
    let n60: number | null = null;
    let n160: number | null = null;
    let cn: number | null = null;
    let sig: number | null = null;
    if (nValue != null && er != null) {
      const ce = er / 60;
      n60 = roundTo(nValue * ce * boreFactor(raw.borehole_diameter_mm) * samplerFactor(raw.sampler_liner) * rodFactor(rodLen), 1);
      const zMid = (iv.depth_from_m + depthTo) / 2;
      sig = effectiveStress(zMid, raw.unit_weight_kn_m3, raw.sat_unit_weight_kn_m3, raw.water_table_m);
      if (sig != null && sig > 0) {
        cn = roundTo(Math.min(Math.sqrt(PA_KPA / sig), 1.7), 3);
        n160 = roundTo(n60 * cn, 1);
        sig = roundTo(sig, 1);
      }
    }

    const behavior = iv.soil_behavior ?? null;
    const consistency =
      nValue == null ? null : behavior === "cohesive" ? cohesiveAr(nValue) : behavior === "granular" ? granularAr(nValue) : null;

    results.push({
      depth_from_m: iv.depth_from_m,
      depth_to_m: depthTo,
      n_value: nValue,
      n_display: display,
      refusal,
      refusal_reason_ar: reason,
      total_blows: totalBlows,
      driven_mm: drivenMm,
      rod_length_m: rodLen,
      recovery_pct: iv.recovery_mm != null ? roundTo((iv.recovery_mm / 450) * 100, 1) : null,
      n60,
      n1_60: n160,
      cn,
      sigma_v0_eff_kpa: sig,
      description_ar: iv.description_ar?.trim() || null,
      uscs: iv.uscs?.trim() || null,
      consistency_ar: consistency,
    });
  }

  // ── ترتيب الأعماق ──
  for (let i = 1; i < results.length; i++) {
    if (results[i].depth_from_m < results[i - 1].depth_from_m) {
      gates.push({ id: "depth_order", labelAr: "أعماق الفترات غير مرتّبة تصاعديًّا — راجع كشف الجسّة", severity: "warning", passed: false });
      break;
    }
  }

  const withN = results.filter((r) => r.n_value != null);
  const nValues = withN.map((r) => r.n_value as number);
  const minN = nValues.length ? Math.min(...nValues) : null;
  const maxN = nValues.length ? Math.max(...nValues) : null;
  const deepest = results.length ? Math.max(...results.map((r) => r.depth_to_m)) : null;
  const refusalDepth = results.find((r) => r.refusal)?.depth_from_m ?? null;

  // ── تحذير الكود السعودي: اشتباه سبخة عند التربة اللينة جدًا (N ٠–٨) ──
  const softCount = nValues.filter((n) => n <= 8).length;
  if (softCount > 0) {
    gates.push({
      id: "sbc_sabkha_watch",
      labelAr: `${softCount} فترة بقيمة N ≤ ٨ (تربة لينة جدًا). ${SBC_SABKHA_NOTE} يُنظر في فحوص الأملاح والكبريتات والكلوريدات قبل التوصية بالتأسيس.`,
      severity: "info",
      // `info + passed:true` يعني في ValidityGates «فحصٌ مرّ بلا ما يُقال» فيُخفى. وهذه ملاحظة
      // على المهندس أن يراها، لا فحص ناجح — فتُعلَن `passed:false` لتُعرَض بنبرة استرشادية.
      passed: false,
    });
  }

  const fields: ComputedField[] = [
    {
      key: "intervals_count",
      labelAr: "عدد فترات الاختراق",
      labelEn: "SPT intervals",
      value: results.length,
      trust: "A",
      citation: CITE_N,
    },
    {
      key: "n_min",
      labelAr: "أدنى قيمة N",
      labelEn: "Minimum N",
      value: minN,
      trust: "A",
      citation: CITE_N,
      certified: true,
    },
    {
      key: "n_max",
      labelAr: "أعلى قيمة N",
      labelEn: "Maximum N",
      value: maxN,
      trust: "A",
      citation: CITE_N,
      certified: true,
    },
    {
      key: "max_depth_m",
      labelAr: "أقصى عمق اختراق",
      labelEn: "Max tested depth",
      value: deepest,
      unit: "م",
      trust: "A",
      citation: CITE_N,
      certified: true,
    },
    {
      key: "refusal_depth_m",
      labelAr: "عمق أول رفض",
      labelEn: "First refusal depth",
      value: refusalDepth,
      unit: "م",
      trust: "A",
      citation: CITE_REFUSAL,
      // الرفض واقعة يعرّفها D1586 نفسها كما يعرّف N — ولجسّة بلغت الصخر مبكرًا فإن عمق الرفض
      // هو النتيجة المُعتمَدة الوحيدة ذات المعنى، إذ لا N لأي فترة. و`certifiedFields` يُسقط
      // القيمة الفارغة، فلا يظهر البند على شهادة جسّة لم تصل رفضًا.
      certified: true,
    },
  ];

  if (er != null) {
    const n60s = results.map((r) => r.n60).filter((v): v is number => v != null);
    fields.push({
      key: "n60_mean",
      labelAr: "متوسط N60",
      labelEn: "Mean N60",
      value: n60s.length ? roundTo(n60s.reduce((a, b) => a + b, 0) / n60s.length, 1) : null,
      trust: "B",
      citation: `${CITE_N60} ${CITE_CR} ${CITE_CB} ${CITE_CS}`,
      note: `ER المُعلنة = ${er}%`,
    });
    const n160s = results.map((r) => r.n1_60).filter((v): v is number => v != null);
    if (n160s.length) {
      fields.push({
        key: "n1_60_mean",
        labelAr: "متوسط (N1)60",
        labelEn: "Mean (N1)60",
        value: roundTo(n160s.reduce((a, b) => a + b, 0) / n160s.length, 1),
        trust: "B",
        citation: CITE_N160,
      });
    }
  }

  const summary: Record<string, unknown> = {
    standard: raw.standard,
    intervals: results,
    n_min: minN,
    n_max: maxN,
    max_depth_m: deepest,
    refusal_depth_m: refusalDepth,
    energy_ratio_pct: er,
    water_table_m: raw.water_table_m ?? null,
    hammer_type: raw.hammer_type ?? null,
    drilling_method: raw.drilling_method ?? null,
    // مرجعية العرض: أي جدول/رسم يقرأ من هنا بدل إعادة الحساب.
    citations: { n: CITE_N, refusal: CITE_REFUSAL, dims: CITE_DIMS, n60: CITE_N60, n1_60: CITE_N160, dr: CITE_DR, consistency: CITE_CONSIST },
  };

  return {
    fields,
    summary,
    gates,
    passed: null, // SPT فحص توصيفي — لا مطابقة/عدم مطابقة ذاتية
  };
}
