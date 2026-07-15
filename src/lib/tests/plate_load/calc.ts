import { mean, roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { PlateLoadRaw, PltInterval } from "./schema";

const CITE_Q = "q=P/A; mean settlement; Ks=q/s at s=1.25 mm — IS 1888-1982 (reaffirmed) §4; DIN 18134 (modulus at reference settlement).";
const CITE_KMAX = "Sub Grade Modulus K = P/S (P = q_max kN/m², S = الهبوط المقابل بالمتر) — secant modulus بصيغة كشف المختبر وفق عرض ASTM D1196 / IS 1888 (Ks=q/s) — known answer: 590.2 kPa / 8.90 mm = 66318 kN/m³ (تقرير JHDPRO-26-7-004).";
const CITE_QULT = "q_ult by settlement criterion (s=fraction·plate width) or graphical (double-tangent/log-log); q_safe=q_ult/FS — IS 1888-1982; Terzaghi & Peck (settlement criterion).";
const CITE_SCALE = "Settlement scale: cohesionless S_f=S_p·[B_f(B_p+0.3)/(B_p(B_f+0.3))]² (general form), cohesive S_f=S_p·(B_f/B_p); Ks reciprocal — Terzaghi & Peck 1948 / Terzaghi 1955 (worked example 0.6→3.0 m: 5→9.3 mm).";
const CITE_RING = "Load = dial divisions × ring factor (kN/div) — linear proving-ring/load-cell calibration relation (enter the factor from the calibration certificate).";
const CITE_JACK = "Load = jack pressure (MPa) × jack calibration factor (kN/MPa); corrected force on plate = load − jack correction (kN) — linear jack-calibration relation (from the jack calibration certificate; per-stage manual load overrides the linear fit).";
const CITE_REBOUND = "Elastic (rebound) settlement = s(peak load) − s(after full unload); permanent = s(after full unload) — load–unload cycle, IS 1888 §4 / standard plate-load practice.";
const CITE_FOOTING = "S = 4·S₁/(1+D₁/D)² (معادلة نموذج كشف المختبر لتقدير هبوط الأساس) ≡ Terzaghi & Peck 1948 (cohesionless) S_f=S_p·[B_f(B_p+0.3)/(B_p(B_f+0.3))]² عند لوحة B_p=0.3م — worked: S₁=3.4mm, D₁=0.3م, D=3.0م → 4×3.4/1.21 = 11.24mm.";

/** أسماء أنواع القواعد في جدول تقدير الهبوط. */
export const FOOTING_TYPE_AR: Record<string, string> = {
  isolated: "قاعدة منفردة",
  strip: "قاعدة شريطية",
  raft: "لبشة",
};
export const FOOTING_TYPE_EN: Record<string, string> = {
  isolated: "Isolated",
  strip: "Strip",
  raft: "Raft",
};

/** Linear interpolation of y at target x over (x,y) points sorted by x. */
function interp(pts: { x: number; y: number }[], target: number): number | null {
  const s = [...pts].sort((a, b) => a.x - b.x);
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i], b = s[i + 1];
    if (target >= a.x && target <= b.x && b.x > a.x) return a.y + ((b.y - a.y) * (target - a.x)) / (b.x - a.x);
  }
  return null;
}

type ResolvedStage = {
  load_kN: number;
  s: number;
  gauges: (number | null)[] | null;
  pressure_mpa: number | null;
  intervals: { t_label: string | null; t_min: number; gauges: (number | null)[]; avg: number | null }[] | null;
};

const KG_CM2_TO_KPA = 98.0665;

export function calcPlateLoad(raw: PlateLoadRaw): CalcResult {
  const gates: ValidityGate[] = [];
  const Bp = raw.plate_size_m;
  const area = raw.plate_shape === "circular" ? Math.PI * (Bp / 2) ** 2 : Bp * Bp; // m²
  const factor = raw.ring_factor_kN_per_div ?? null;
  const jackF = raw.jack_factor_kn_per_mpa ?? null;
  const jackCorr = raw.jack_correction_kn ?? 0;

  // ── Resolve load + settlement per stage (direct kN, jack pressure × factor, or ring divisions) ──
  const anyRing = raw.stages.some((st) => st.ring_div != null) || (raw.unload_stages ?? []).some((st) => st.ring_div != null);
  const anyPressure = raw.stages.some((st) => st.pressure_mpa != null) || (raw.unload_stages ?? []).some((st) => st.pressure_mpa != null);
  const resolveLoad = (st: { load_kN?: number | null; ring_div?: number | null; pressure_mpa?: number | null }, label: string): number | null => {
    const viaRing = st.ring_div != null && factor != null ? st.ring_div * factor : null;
    const viaJack = st.pressure_mpa != null && jackF != null ? st.pressure_mpa * jackF : null;
    const load = st.load_kN ?? viaRing ?? viaJack;
    if (load == null) gates.push({ id: `${label}_load`, labelAr: `${label.startsWith("u") ? "مرحلة رفع" : "مرحلة"}: أدخل الحمل (kN)، أو ضغط الجاك (MPa) مع معامل الجاك، أو قراءة الحلقة مع معاملها`, severity: "error", passed: false });
    return load;
  };
  /** آخر فترة زمنية (الأكبر زمنًا) ذات قراءات — القراءة المستقرة التي تعتمدها الورقة. */
  const lastInterval = (ivs: PltInterval[] | null | undefined) => {
    const withReads = (ivs ?? []).filter((r) => r.gauges.some((g) => g != null));
    if (!withReads.length) return null;
    return withReads.reduce((a, b) => (b.t_min >= a.t_min ? b : a));
  };
  const resolveSettlement = (
    st: { settlement_mm?: number | null; gauge_readings_mm?: (number | null)[] | null; intervals?: PltInterval[] | null },
    label: string,
  ): { s: number | null; gauges: (number | null)[] | null } => {
    const last = lastInterval(st.intervals);
    if (last) {
      const reads = last.gauges.filter((g): g is number => g != null && Number.isFinite(g));
      return { s: mean(reads), gauges: last.gauges };
    }
    const reads = (st.gauge_readings_mm ?? []).filter((g): g is number => g != null && Number.isFinite(g));
    if (reads.length) return { s: mean(reads), gauges: st.gauge_readings_mm ?? null };
    if (st.settlement_mm != null) return { s: st.settlement_mm, gauges: null };
    gates.push({ id: `${label}_s`, labelAr: `${label.startsWith("u") ? "مرحلة رفع" : "مرحلة"}: أدخل الهبوط (مم) أو قراءات مقاييس الهبوط`, severity: "error", passed: false });
    return { s: null, gauges: null };
  };
  const detailIntervals = (ivs: PltInterval[] | null | undefined) =>
    ivs?.length
      ? ivs.map((r) => {
          const reads = r.gauges.filter((g): g is number => g != null && Number.isFinite(g));
          return { t_label: r.t_label?.trim() || null, t_min: r.t_min, gauges: r.gauges, avg: reads.length ? roundTo(mean(reads), 2) : null };
        })
      : null;

  const stagesR: ResolvedStage[] = [];
  raw.stages.forEach((st, i) => {
    const load = resolveLoad(st, `st_${i}`);
    const { s, gauges } = resolveSettlement(st, `st_${i}`);
    if (load != null && s != null) {
      stagesR.push({ load_kN: load, s, gauges, pressure_mpa: st.pressure_mpa ?? null, intervals: detailIntervals(st.intervals) });
    }
  });
  if (anyRing && factor != null) {
    gates.push({ id: "ring", labelAr: `حُوّلت قراءات الحلقة إلى أحمال: الحمل = القراءة × ${factor} kN/قسم (من شهادة المعايرة)`, severity: "info", passed: true });
  }
  if (anyPressure && jackF != null && raw.stages.some((st) => st.load_kN == null && st.pressure_mpa != null)) {
    gates.push({ id: "jack", labelAr: `حُوّل ضغط الجاك إلى أحمال: الحمل = الضغط × ${jackF} kN/MPa (معايرة خطية — عدّل حمل أي مرحلة يدويًا من جدول معايرة الجاك عند اللزوم)`, severity: "info", passed: true });
  }
  if (anyRing && raw.ring_capacity_kN && factor != null) {
    const maxLoad = Math.max(0, ...stagesR.map((x) => x.load_kN));
    if (maxLoad > raw.ring_capacity_kN) gates.push({ id: "ring_capacity", labelAr: `أقصى حمل (${roundTo(maxLoad, 1)} kN) يتجاوز سعة الحلقة/الخلية (${raw.ring_capacity_kN} kN) — راجع القراءات`, severity: "warning", passed: false });
  }
  // Consistency: declared gauge count vs entered readings
  if (raw.gauge_count && raw.gauge_count > 1) {
    const countOf = (st: { gauge_readings_mm?: (number | null)[] | null; intervals?: PltInterval[] | null }) => {
      const last = lastInterval(st.intervals);
      const arr = last ? last.gauges : st.gauge_readings_mm ?? [];
      return (arr ?? []).filter((g) => g != null).length;
    };
    const bad = raw.stages.findIndex((st) => countOf(st) > 0 && countOf(st) < 2);
    if (bad >= 0) gates.push({ id: "gauges_partial", labelAr: `المرحلة ${bad + 1}: أقل من قراءتي مقياس — المتوسط قد لا يمثل ميل اللوحة`, severity: "warning", passed: false });
  }

  const stages = stagesR.map((st) => ({ q: st.load_kN / area, s: st.s })); // q in kPa
  // Gauges are zeroed after seating, so the corrected curve passes through the origin by
  // definition — include (0,0) so targets below the first recorded stage still interpolate.
  const qVsS = [{ x: 0, y: 0 }, ...stages.map((x) => ({ x: x.s, y: x.q }))];
  const sVsQ = [{ x: 0, y: 0 }, ...stages.map((x) => ({ x: x.q, y: x.s }))];

  // ── Modulus of subgrade reaction at reference settlement ──
  const qRef = interp(qVsS, raw.ref_settlement_mm);
  const ks = qRef == null ? null : qRef / (raw.ref_settlement_mm / 1000); // kN/m³
  if (ks == null) gates.push({ id: "ks", labelAr: `لا تصل القراءات إلى هبوط مرجعي ${raw.ref_settlement_mm} مم لحساب معامل رد فعل التربة Ks`, severity: "warning", passed: false });

  // ── Sub Grade Modulus بصيغة كشف المختبر: K = P/S عند أقصى حمل (S بالمتر) ──
  const peak = stages.length ? stages.reduce((a, b) => (b.q >= a.q ? b : a), stages[0]) : null;
  const ksMax = peak && peak.s > 0 ? peak.q / (peak.s / 1000) : null;
  if (peak && peak.s <= 0) gates.push({ id: "ks_max", labelAr: "الهبوط عند أقصى حمل صفر — لا يمكن حساب K = P/S", severity: "warning", passed: false });
  const maxLoadKN = peak ? peak.q * area : null;

  // ── Ultimate bearing capacity ──
  let qUlt: number | null = null;
  if (raw.ultimate_method === "manual") {
    qUlt = raw.q_ult_manual_kpa ?? null;
    if (qUlt == null) gates.push({ id: "qult_manual", labelAr: "اخترت الطريقة الرسومية اليدوية دون إدخال q_ult — أدخل القيمة من الرسم (المماس المزدوج / log-log) أو بدّل إلى معيار الهبوط", severity: "error", passed: false });
  } else {
    const failS = raw.failure_settlement_fraction * Bp * 1000; // mm
    qUlt = interp(qVsS, failS);
    if (qUlt == null) gates.push({ id: "qult", labelAr: `لم تصل القراءات إلى هبوط الانهيار (${roundTo(failS, 1)} مم = ${raw.failure_settlement_fraction}·قطر اللوحة) — استخدم طريقة رسومية يدوية`, severity: "warning", passed: false });
  }
  const qAllow = qUlt == null ? null : qUlt / raw.fs;

  // ── Unloading cycle → elastic / permanent settlement split ──
  let elastic: number | null = null, permanent: number | null = null;
  const unloadCurve: { q: number; s: number }[] = [];
  const unloadR: ResolvedStage[] = [];
  if (raw.unload_stages?.length) {
    raw.unload_stages.forEach((st, i) => {
      const load = resolveLoad(st, `u_${i}`);
      const { s, gauges } = resolveSettlement(st, `u_${i}`);
      if (load != null && s != null) {
        unloadR.push({ load_kN: load, s, gauges, pressure_mpa: st.pressure_mpa ?? null, intervals: detailIntervals(st.intervals) });
      }
    });
    for (const u of unloadR) unloadCurve.push({ q: u.load_kN / area, s: u.s });
    const sPeak = stagesR.length ? Math.max(...stagesR.map((x) => x.s)) : null;
    const final = unloadR.length ? unloadR[unloadR.length - 1] : null;
    if (sPeak != null && final != null) {
      if (final.load_kN > 1e-9) {
        gates.push({ id: "unload_final", labelAr: "دورة الرفع لا تنتهي عند حمل صفري — الهبوط الدائم يُقاس بعد الرفع الكامل", severity: "warning", passed: false });
      }
      permanent = final.s;
      elastic = Math.max(0, sPeak - final.s);
    }
  }

  // ── Scale corrections to the prototype foundation ──
  let sfFoundation: number | null = null, ksFoundation: number | null = null;
  const Bf = raw.foundation_width_m ?? null;
  if (Bf && Bf > 0) {
    if (raw.design_pressure_kpa) {
      const sp = interp(sVsQ, raw.design_pressure_kpa);
      if (sp != null) {
        sfFoundation = raw.soil_type === "cohesionless"
          ? sp * ((Bf * (Bp + 0.3)) / (Bp * (Bf + 0.3))) ** 2
          : sp * (Bf / Bp);
      }
    }
    if (ks != null) {
      ksFoundation = raw.soil_type === "cohesionless"
        ? ks * ((Bf + Bp) / (2 * Bf)) ** 2
        : ks * (Bp / Bf);
    }
  }

  // ── جدول تقدير هبوط الأساس الفعلي (صفحة 3 من نموذج المختبر): S = 4S₁/(1+D₁/D)² ──
  const footingResults = (raw.footing_checks ?? []).map((fc, i) => {
    const qb = fc.bearing_kg_cm2 * KG_CM2_TO_KPA;
    const s1 = fc.s1_manual_mm ?? interp(sVsQ, qb);
    const allowable = fc.allowable_mm ?? (fc.footing_type === "raft" ? 50 : 25);
    let s: number | null = null, safe: boolean | null = null;
    if (s1 != null) {
      s = (4 * s1) / (1 + Bp / fc.footing_dim_m) ** 2;
      safe = roundTo(s, 2) <= allowable;
    } else {
      gates.push({ id: `footing_${i}_s1`, labelAr: `جدول القواعد ${i + 1}: إجهاد التشغيل ${roundTo(qb, 1)} kN/m² خارج نطاق منحنى التحميل — أدخل هبوط اللوحة S₁ يدويًا`, severity: "warning", passed: false });
    }
    return {
      footing_type: fc.footing_type,
      bearing_kg_cm2: fc.bearing_kg_cm2,
      bearing_kpa: roundTo(qb, 1),
      footing_dim_m: fc.footing_dim_m,
      s1_mm: s1 == null ? null : roundTo(s1, 2),
      s1_source: fc.s1_manual_mm != null ? ("manual" as const) : ("curve" as const),
      settlement_mm: s == null ? null : roundTo(s, 2),
      allowable_mm: allowable,
      safe,
    };
  });
  if (footingResults.length && Math.abs(Bp - 0.3) > 1e-9) {
    gates.push({ id: "footing_bp", labelAr: "معادلة تقدير هبوط الأساس S=4S₁/(1+D₁/D)² تكافئ معادلة Terzaghi & Peck للتربة الحبيبية عند لوحة 0.3م تحديدًا — قطر اللوحة هنا مختلف فراجع النتيجة أو استخدم تصحيح Bf العام", severity: "warning", passed: false });
  }

  // ── Compliance — evaluated on the REPORTED (rounded) values so the verdict always
  // matches the certified numbers (same policy as proctor RC / field_density). ──
  let passed: boolean | null = null;
  if (qAllow != null && raw.design_pressure_kpa) passed = roundTo(qAllow, 1) >= raw.design_pressure_kpa;
  if (sfFoundation != null && raw.design_settlement_mm) {
    const settleOk = roundTo(sfFoundation, 1) <= raw.design_settlement_mm;
    passed = passed == null ? settleOk : passed && settleOk;
  }

  const fields: ComputedField[] = [
    { key: "ks_max", labelAr: "معامل رد فعل التربة K = P/S (عند أقصى حمل)", value: ksMax == null ? null : roundTo(ksMax, 2), unit: "kN/m³", trust: "A", citation: CITE_KMAX, certified: true },
    { key: "max_settlement", labelAr: peak ? `أقصى هبوط (عند حمل ${roundTo(maxLoadKN ?? 0, 1)} kN)` : "أقصى هبوط", value: peak == null ? null : roundTo(peak.s, 2), unit: "mm", trust: "A", citation: CITE_Q, certified: true },
    { key: "ks", labelAr: `معامل رد فعل التربة Ks (عند ${raw.ref_settlement_mm} مم)`, value: ks == null ? null : roundTo(ks, 0), unit: "kN/m³", trust: "A", citation: CITE_Q, certified: true },
    { key: "q_ult", labelAr: "قدرة التحمل القصوى q_ult", value: qUlt == null ? null : roundTo(qUlt, 1), unit: "kN/m²", trust: "A", citation: CITE_QULT, certified: true },
    { key: "q_allow", labelAr: `قدرة التحمل الآمنة q_safe (FS=${raw.fs})`, value: qAllow == null ? null : roundTo(qAllow, 1), unit: "kN/m²", trust: "A", citation: CITE_QULT, certified: true },
  ];
  if (elastic != null) fields.push({ key: "elastic_settlement", labelAr: "الهبوط المرن (الارتداد)", value: roundTo(elastic, 2), unit: "mm", trust: "A", citation: CITE_REBOUND, certified: true });
  if (permanent != null) fields.push({ key: "permanent_settlement", labelAr: "الهبوط الدائم بعد الرفع", value: roundTo(permanent, 2), unit: "mm", trust: "A", citation: CITE_REBOUND, certified: true });
  if (sfFoundation != null) fields.push({ key: "sf_foundation", labelAr: "هبوط الأساس المُصحَّح (Sf)", value: roundTo(sfFoundation, 1), unit: "mm", trust: "A", citation: CITE_SCALE, certified: true, note: passed == null ? undefined : passed ? undefined : "تحقق من حد الهبوط المسموح" });
  if (ksFoundation != null) fields.push({ key: "ks_foundation", labelAr: "Ks المُصحَّح للأساس", value: roundTo(ksFoundation, 0), unit: "kN/m³", trust: "A", citation: CITE_SCALE });
  footingResults.forEach((fr, i) => {
    if (fr.settlement_mm == null) return;
    fields.push({
      key: `footing_${i + 1}`,
      labelAr: `هبوط الأساس الفعلي — ${FOOTING_TYPE_AR[fr.footing_type]} (D=${fr.footing_dim_m}م عند ${fr.bearing_kg_cm2} kg/cm²)`,
      value: fr.settlement_mm, unit: "mm", trust: "A", citation: CITE_FOOTING, certified: true,
      note: fr.safe == null ? undefined : fr.safe ? `آمن (المسموح ${fr.allowable_mm} مم)` : `غير آمن (المسموح ${fr.allowable_mm} مم)`,
    });
  });

  // Settlement–time series per stage (slow procedure or interval readings), for the report chart + archive.
  const timeSeries = raw.stages
    .map((st, i) => {
      const fromIntervals = (st.intervals ?? [])
        .map((r) => {
          const reads = r.gauges.filter((g): g is number => g != null && Number.isFinite(g));
          return reads.length ? { t_min: r.t_min, s_mm: roundTo(mean(reads), 2) } : null;
        })
        .filter((x): x is { t_min: number; s_mm: number } => x !== null);
      const readings = fromIntervals.length
        ? fromIntervals
        : (st.time_settlement ?? []).map((r) => ({ t_min: r.t_min, s_mm: roundTo(r.s_mm, 2) }));
      return { stage: i + 1, q: stagesR[i] ? roundTo(stagesR[i].load_kN / area, 1) : null, readings };
    })
    .filter((x) => x.readings.length > 0);

  const corrected = (load: number) => Math.max(0, load - jackCorr);
  const stageDetail = (list: ResolvedStage[]) =>
    list.map((st) => ({
      pressure_mpa: st.pressure_mpa,
      load_kN: roundTo(st.load_kN, 2),
      corrected_kN: roundTo(corrected(st.load_kN), 2),
      q: roundTo(st.load_kN / area, 1),
      s: roundTo(st.s, 2),
      gauges: st.gauges,
      intervals: st.intervals,
    }));

  const summary = {
    plate_area_m2: roundTo(area, 4), plate_size_m: Bp, soil_type: raw.soil_type, fs: raw.fs,
    procedure: raw.procedure, gauge_count: raw.gauge_count ?? null,
    ring_factor_kN_per_div: factor, ring_capacity_kN: raw.ring_capacity_kN ?? null,
    jack_factor_kn_per_mpa: jackF, jack_correction_kn: raw.jack_correction_kn ?? null,
    ks: ks == null ? null : roundTo(ks, 0), q_ult: qUlt == null ? null : roundTo(qUlt, 1), q_allow: qAllow == null ? null : roundTo(qAllow, 1),
    ks_max: ksMax == null ? null : roundTo(ksMax, 2),
    max_stress_kpa: peak == null ? null : roundTo(peak.q, 1),
    max_load_kN: maxLoadKN == null ? null : roundTo(maxLoadKN, 1),
    max_settlement_mm: peak == null ? null : roundTo(peak.s, 2),
    elastic_settlement_mm: elastic == null ? null : roundTo(elastic, 2),
    permanent_settlement_mm: permanent == null ? null : roundTo(permanent, 2),
    sf_foundation_mm: sfFoundation == null ? null : roundTo(sfFoundation, 1),
    ks_foundation: ksFoundation == null ? null : roundTo(ksFoundation, 0),
    curve: stages.map((x) => ({ q: roundTo(x.q, 1), s: roundTo(x.s, 2) })),
    unload_curve: unloadCurve.map((x) => ({ q: roundTo(x.q, 1), s: roundTo(x.s, 2) })),
    stage_detail: stageDetail(stagesR),
    unload_detail: stageDetail(unloadR),
    footing_results: footingResults,
    time_series: timeSeries,
    gauges: stagesR.map((x) => x.gauges),
    point_no: raw.point_no?.trim() || null,
    easting: raw.easting?.trim() || null,
    northing: raw.northing?.trim() || null,
    weather: raw.weather?.trim() || null,
    soil_desc: raw.soil_desc?.trim() || null,
    location: raw.location?.trim() || null,
    citations: { q: CITE_Q, k_max: CITE_KMAX, qult: CITE_QULT, scale: CITE_SCALE, ring: CITE_RING, jack: CITE_JACK, rebound: CITE_REBOUND, footing: CITE_FOOTING },
  };

  return { fields, summary, gates, passed };
}
