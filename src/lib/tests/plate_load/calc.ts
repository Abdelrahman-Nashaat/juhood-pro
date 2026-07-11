import { mean, roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { PlateLoadRaw } from "./schema";

const CITE_Q = "q=P/A; mean settlement; Ks=q/s at s=1.25 mm — IS 1888-1982 (reaffirmed) §4; DIN 18134 (modulus at reference settlement).";
const CITE_QULT = "q_ult by settlement criterion (s=fraction·plate width) or graphical (double-tangent/log-log); q_safe=q_ult/FS — IS 1888-1982; Terzaghi & Peck (settlement criterion).";
const CITE_SCALE = "Settlement scale: cohesionless S_f=S_p·[B_f(B_p+0.3)/(B_p(B_f+0.3))]² (general form), cohesive S_f=S_p·(B_f/B_p); Ks reciprocal — Terzaghi & Peck 1948 / Terzaghi 1955 (worked example 0.6→3.0 m: 5→9.3 mm).";
const CITE_RING = "Load = dial divisions × ring factor (kN/div) — linear proving-ring/load-cell calibration relation (enter the factor from the calibration certificate).";
const CITE_REBOUND = "Elastic (rebound) settlement = s(peak load) − s(after full unload); permanent = s(after full unload) — load–unload cycle, IS 1888 §4 / standard plate-load practice.";

/** Linear interpolation of y at target x over (x,y) points sorted by x. */
function interp(pts: { x: number; y: number }[], target: number): number | null {
  const s = [...pts].sort((a, b) => a.x - b.x);
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i], b = s[i + 1];
    if (target >= a.x && target <= b.x && b.x > a.x) return a.y + ((b.y - a.y) * (target - a.x)) / (b.x - a.x);
  }
  return null;
}

type ResolvedStage = { load_kN: number; s: number; gauges: (number | null)[] | null };

export function calcPlateLoad(raw: PlateLoadRaw): CalcResult {
  const gates: ValidityGate[] = [];
  const Bp = raw.plate_size_m;
  const area = raw.plate_shape === "circular" ? Math.PI * (Bp / 2) ** 2 : Bp * Bp; // m²
  const factor = raw.ring_factor_kN_per_div ?? null;

  // ── Resolve load + settlement per stage (direct values, or ring divisions / gauge means) ──
  const anyRing = raw.stages.some((st) => st.ring_div != null) || (raw.unload_stages ?? []).some((st) => st.ring_div != null);
  const resolveLoad = (st: { load_kN?: number | null; ring_div?: number | null }, label: string): number | null => {
    const viaRing = st.ring_div != null && factor != null ? st.ring_div * factor : null;
    const load = st.load_kN ?? viaRing;
    if (load == null) gates.push({ id: `${label}_load`, labelAr: `${label === "u" ? "مرحلة رفع" : "مرحلة"}: أدخل الحمل (kN) أو قراءة الحلقة مع معامل الحلقة`, severity: "error", passed: false });
    return load;
  };
  const resolveSettlement = (st: { settlement_mm?: number | null; gauge_readings_mm?: (number | null)[] | null }, label: string): { s: number | null; gauges: (number | null)[] | null } => {
    const reads = (st.gauge_readings_mm ?? []).filter((g): g is number => g != null && Number.isFinite(g));
    if (reads.length) return { s: mean(reads), gauges: st.gauge_readings_mm ?? null };
    if (st.settlement_mm != null) return { s: st.settlement_mm, gauges: null };
    gates.push({ id: `${label}_s`, labelAr: `${label === "u" ? "مرحلة رفع" : "مرحلة"}: أدخل الهبوط (مم) أو قراءات مقاييس الهبوط`, severity: "error", passed: false });
    return { s: null, gauges: null };
  };

  const stagesR: ResolvedStage[] = [];
  raw.stages.forEach((st, i) => {
    const load = resolveLoad(st, `st_${i}`);
    const { s, gauges } = resolveSettlement(st, `st_${i}`);
    if (load != null && s != null) stagesR.push({ load_kN: load, s, gauges });
  });
  if (anyRing && factor != null) {
    gates.push({ id: "ring", labelAr: `حُوّلت قراءات الحلقة إلى أحمال: الحمل = القراءة × ${factor} kN/قسم (من شهادة المعايرة)`, severity: "info", passed: true });
  }
  if (anyRing && raw.ring_capacity_kN && factor != null) {
    const maxLoad = Math.max(0, ...stagesR.map((x) => x.load_kN));
    if (maxLoad > raw.ring_capacity_kN) gates.push({ id: "ring_capacity", labelAr: `أقصى حمل (${roundTo(maxLoad, 1)} kN) يتجاوز سعة الحلقة/الخلية (${raw.ring_capacity_kN} kN) — راجع القراءات`, severity: "warning", passed: false });
  }
  // Consistency: declared gauge count vs entered readings
  if (raw.gauge_count && raw.gauge_count > 1) {
    const bad = raw.stages.findIndex((st) => (st.gauge_readings_mm ?? []).filter((g) => g != null).length > 0 && (st.gauge_readings_mm ?? []).filter((g) => g != null).length < 2);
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
  if (raw.unload_stages?.length) {
    const uR: { load_kN: number; s: number }[] = [];
    raw.unload_stages.forEach((st, i) => {
      const load = resolveLoad(st, `u_${i}`);
      const { s } = resolveSettlement(st, `u_${i}`);
      if (load != null && s != null) uR.push({ load_kN: load, s });
    });
    for (const u of uR) unloadCurve.push({ q: u.load_kN / area, s: u.s });
    const sPeak = stagesR.length ? Math.max(...stagesR.map((x) => x.s)) : null;
    const final = uR.length ? uR[uR.length - 1] : null;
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

  // ── Compliance — evaluated on the REPORTED (rounded) values so the verdict always
  // matches the certified numbers (same policy as proctor RC / field_density). ──
  let passed: boolean | null = null;
  if (qAllow != null && raw.design_pressure_kpa) passed = roundTo(qAllow, 1) >= raw.design_pressure_kpa;
  if (sfFoundation != null && raw.design_settlement_mm) {
    const settleOk = roundTo(sfFoundation, 1) <= raw.design_settlement_mm;
    passed = passed == null ? settleOk : passed && settleOk;
  }

  const fields: ComputedField[] = [
    { key: "ks", labelAr: `معامل رد فعل التربة Ks (عند ${raw.ref_settlement_mm} مم)`, value: ks == null ? null : roundTo(ks, 0), unit: "kN/m³", trust: "A", citation: CITE_Q, certified: true },
    { key: "q_ult", labelAr: "قدرة التحمل القصوى q_ult", value: qUlt == null ? null : roundTo(qUlt, 1), unit: "kN/m²", trust: "A", citation: CITE_QULT, certified: true },
    { key: "q_allow", labelAr: `قدرة التحمل الآمنة q_safe (FS=${raw.fs})`, value: qAllow == null ? null : roundTo(qAllow, 1), unit: "kN/m²", trust: "A", citation: CITE_QULT, certified: true },
  ];
  if (elastic != null) fields.push({ key: "elastic_settlement", labelAr: "الهبوط المرن (الارتداد)", value: roundTo(elastic, 2), unit: "mm", trust: "A", citation: CITE_REBOUND, certified: true });
  if (permanent != null) fields.push({ key: "permanent_settlement", labelAr: "الهبوط الدائم بعد الرفع", value: roundTo(permanent, 2), unit: "mm", trust: "A", citation: CITE_REBOUND, certified: true });
  if (sfFoundation != null) fields.push({ key: "sf_foundation", labelAr: "هبوط الأساس المُصحَّح (Sf)", value: roundTo(sfFoundation, 1), unit: "mm", trust: "A", citation: CITE_SCALE, certified: true, note: passed == null ? undefined : passed ? undefined : "تحقق من حد الهبوط المسموح" });
  if (ksFoundation != null) fields.push({ key: "ks_foundation", labelAr: "Ks المُصحَّح للأساس", value: roundTo(ksFoundation, 0), unit: "kN/m³", trust: "A", citation: CITE_SCALE });

  // Settlement–time series per stage (slow procedure), for the report chart + archive.
  const timeSeries = raw.stages
    .map((st, i) => ({
      stage: i + 1,
      q: stagesR[i] ? roundTo(stagesR[i].load_kN / area, 1) : null,
      readings: (st.time_settlement ?? []).map((r) => ({ t_min: r.t_min, s_mm: roundTo(r.s_mm, 2) })),
    }))
    .filter((x) => x.readings.length > 0);

  const summary = {
    plate_area_m2: roundTo(area, 4), soil_type: raw.soil_type, fs: raw.fs,
    procedure: raw.procedure, gauge_count: raw.gauge_count ?? null,
    ring_factor_kN_per_div: factor, ring_capacity_kN: raw.ring_capacity_kN ?? null,
    ks: ks == null ? null : roundTo(ks, 0), q_ult: qUlt == null ? null : roundTo(qUlt, 1), q_allow: qAllow == null ? null : roundTo(qAllow, 1),
    elastic_settlement_mm: elastic == null ? null : roundTo(elastic, 2),
    permanent_settlement_mm: permanent == null ? null : roundTo(permanent, 2),
    sf_foundation_mm: sfFoundation == null ? null : roundTo(sfFoundation, 1),
    ks_foundation: ksFoundation == null ? null : roundTo(ksFoundation, 0),
    curve: stages.map((x) => ({ q: roundTo(x.q, 1), s: roundTo(x.s, 2) })),
    unload_curve: unloadCurve.map((x) => ({ q: roundTo(x.q, 1), s: roundTo(x.s, 2) })),
    time_series: timeSeries,
    gauges: stagesR.map((x) => x.gauges),
    citations: { q: CITE_Q, qult: CITE_QULT, scale: CITE_SCALE, ring: CITE_RING, rebound: CITE_REBOUND },
  };

  return { fields, summary, gates, passed };
}
