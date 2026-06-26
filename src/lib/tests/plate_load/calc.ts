import { roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { PlateLoadRaw } from "./schema";

const CITE_Q = "q=P/A; mean settlement; Ks=q/s at s=1.25 mm — IS 1888 / Structville.";
const CITE_QULT = "q_ult by settlement criterion (s=fraction·plate) or graphical (double-tangent/log-log); q_safe=q_ult/FS — IS 1888 / TheConstructor.";
const CITE_SCALE = "Settlement scale: cohesionless S_f=S_p·[B_f(B_p+0.3)/(B_p(B_f+0.3))]² (general form), cohesive S_f=S_p·(B_f/B_p); Ks reciprocal — Terzaghi & Peck 1948 / Terzaghi 1955 (worked example 0.6→3.0 m: 5→9.3 mm).";

/** Linear interpolation of y at target x over (x,y) points sorted by x. */
function interp(pts: { x: number; y: number }[], target: number): number | null {
  const s = [...pts].sort((a, b) => a.x - b.x);
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i], b = s[i + 1];
    if (target >= a.x && target <= b.x && b.x > a.x) return a.y + ((b.y - a.y) * (target - a.x)) / (b.x - a.x);
  }
  return null;
}

export function calcPlateLoad(raw: PlateLoadRaw): CalcResult {
  const gates: ValidityGate[] = [];
  const Bp = raw.plate_size_m;
  const area = raw.plate_shape === "circular" ? Math.PI * (Bp / 2) ** 2 : Bp * Bp; // m²

  const stages = raw.stages.map((st) => ({ q: st.load_kN / area, s: st.settlement_mm })); // q in kPa
  const qVsS = stages.map((x) => ({ x: x.s, y: x.q }));
  const sVsQ = stages.map((x) => ({ x: x.q, y: x.s }));

  // Modulus of subgrade reaction at reference settlement
  const qRef = interp(qVsS, raw.ref_settlement_mm);
  const ks = qRef == null ? null : qRef / (raw.ref_settlement_mm / 1000); // kN/m³
  if (ks == null) gates.push({ id: "ks", labelAr: `لا تصل القراءات إلى هبوط مرجعي ${raw.ref_settlement_mm} مم لحساب معامل رد فعل التربة Ks`, severity: "warning", passed: false });

  // Ultimate bearing capacity
  let qUlt: number | null = null;
  if (raw.ultimate_method === "manual") {
    qUlt = raw.q_ult_manual_kpa ?? null;
  } else {
    const failS = raw.failure_settlement_fraction * Bp * 1000; // mm
    qUlt = interp(qVsS, failS);
    if (qUlt == null) gates.push({ id: "qult", labelAr: `لم تصل القراءات إلى هبوط الانهيار (${roundTo(failS, 1)} مم = ${raw.failure_settlement_fraction}·قطر اللوحة) — استخدم طريقة رسومية يدوية`, severity: "warning", passed: false });
  }
  const qAllow = qUlt == null ? null : qUlt / raw.fs;

  // Scale corrections to the prototype foundation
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

  // Compliance
  let passed: boolean | null = null;
  if (qAllow != null && raw.design_pressure_kpa) passed = qAllow >= raw.design_pressure_kpa;
  if (sfFoundation != null && raw.design_settlement_mm) {
    const settleOk = sfFoundation <= raw.design_settlement_mm;
    passed = passed == null ? settleOk : passed && settleOk;
  }

  const fields: ComputedField[] = [
    { key: "ks", labelAr: `معامل رد فعل التربة Ks (عند ${raw.ref_settlement_mm} مم)`, value: ks == null ? null : roundTo(ks, 0), unit: "kN/m³", trust: "A", citation: CITE_Q, certified: true },
    { key: "q_ult", labelAr: "قدرة التحمل القصوى q_ult", value: qUlt == null ? null : roundTo(qUlt, 1), unit: "kN/m²", trust: "A", citation: CITE_QULT, certified: true },
    { key: "q_allow", labelAr: `قدرة التحمل الآمنة q_safe (FS=${raw.fs})`, value: qAllow == null ? null : roundTo(qAllow, 1), unit: "kN/m²", trust: "A", citation: CITE_QULT, certified: true },
  ];
  if (sfFoundation != null) fields.push({ key: "sf_foundation", labelAr: "هبوط الأساس المُصحَّح (Sf)", value: roundTo(sfFoundation, 1), unit: "mm", trust: "A", citation: CITE_SCALE, certified: true, note: passed == null ? undefined : passed ? undefined : "تحقق من حد الهبوط المسموح" });
  if (ksFoundation != null) fields.push({ key: "ks_foundation", labelAr: "Ks المُصحَّح للأساس", value: roundTo(ksFoundation, 0), unit: "kN/m³", trust: "A", citation: CITE_SCALE });

  const summary = {
    plate_area_m2: roundTo(area, 4), soil_type: raw.soil_type, fs: raw.fs,
    ks: ks == null ? null : roundTo(ks, 0), q_ult: qUlt == null ? null : roundTo(qUlt, 1), q_allow: qAllow == null ? null : roundTo(qAllow, 1),
    sf_foundation_mm: sfFoundation == null ? null : roundTo(sfFoundation, 1),
    ks_foundation: ksFoundation == null ? null : roundTo(ksFoundation, 0),
    curve: stages.map((x) => ({ q: roundTo(x.q, 1), s: roundTo(x.s, 2) })),
    citations: { q: CITE_Q, qult: CITE_QULT, scale: CITE_SCALE },
  };

  return { fields, summary, gates, passed };
}
