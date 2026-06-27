import { mean, pct, roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { MoistureRaw } from "./schema";

// Primary-source citation for the Tier-A water-content formula (see verified-formulas.md).
const CITATION =
  "ASTM D2216 §11.1 Eq.(1): w = (M_cws−M_cs)/(M_cs−M_c)×100 — verified vs D2216-98 full text + GeoEngineer/IIIT-H/GlobalSpec cross-checks.";

// ASTM D2216 §8.2 — minimum moist-specimen mass (g) vs. max particle size (mm), by method.
const MIN_MASS_TABLE: { size: number; A: number; B: number }[] = [
  { size: 2.0, A: 20, B: 20 },
  { size: 4.75, A: 20, B: 100 },
  { size: 9.5, A: 50, B: 500 },
  { size: 19.0, A: 250, B: 2500 },
  { size: 37.5, A: 1000, B: 10000 },
  { size: 75.0, A: 5000, B: 50000 },
];

function minSpecimenMass(maxSize: number, method: "A" | "B"): number {
  const row = MIN_MASS_TABLE.find((r) => maxSize <= r.size) ?? MIN_MASS_TABLE[MIN_MASS_TABLE.length - 1];
  return method === "A" ? row.A : row.B;
}

export function calcMoisture(raw: MoistureRaw): CalcResult {
  const method = raw.method ?? "B";
  const decimals = method === "A" ? 0 : 1; // report to nearest 1% (A) or 0.1% (B)
  const gates: ValidityGate[] = [];

  const dets = raw.determinations.map((d, i) => {
    const m_w = d.m_cws - d.m_cs; // mass of water
    const m_s = d.m_cs - d.m_c;   // mass of dry solids
    const moist = d.m_cws - d.m_c; // moist specimen mass
    const w = m_s > 0 ? pct(m_w, m_s) : NaN;
    if (!(m_s > 0)) {
      gates.push({ id: `det_${i}_ms`, labelAr: `القراءة ${i + 1}: كتلة المادة الجافة يجب أن تكون موجبة (M_cs > M_c)`, severity: "error", passed: false });
    }
    if (m_w < 0) {
      gates.push({ id: `det_${i}_mw`, labelAr: `القراءة ${i + 1}: كتلة الماء سالبة (M_cws < M_cs) — راجع القراءات`, severity: "error", passed: false });
    }
    return { ...d, m_w, m_s, moist, w };
  });

  const validW = dets.map((d) => d.w).filter((x) => Number.isFinite(x));
  const wAvgRaw = validW.length ? mean(validW) : NaN;
  const wAvg = roundTo(wAvgRaw, decimals);
  const spread = validW.length > 1 ? roundTo(Math.max(...validW) - Math.min(...validW), decimals + 1) : 0;

  // Specimen-mass adequacy (ASTM D2216 §8.2)
  if (raw.max_particle_size_mm) {
    const req = minSpecimenMass(raw.max_particle_size_mm, method);
    dets.forEach((d, i) => {
      if (d.moist > 0 && d.moist < req) {
        gates.push({
          id: `det_${i}_mass`,
          labelAr: `القراءة ${i + 1}: كتلة العينة (${roundTo(d.moist, 1)} g) أقل من الحد الأدنى (${req} g) للطريقة ${method} وحجم الحبيبات ${raw.max_particle_size_mm} mm`,
          severity: "warning",
          passed: false,
          detail: "ASTM D2216 §8.2 — يُسمح بكتلة أقل مع التنويه (§12.1.3).",
        });
      }
    });
  } else {
    gates.push({ id: "max_size", labelAr: "لم يُحدَّد أقصى حجم حبيبات — تعذّر التحقق من كفاية كتلة العينة (ASTM D2216 §8.2)", severity: "info", passed: true });
  }

  // Oven temperature — standard 110 ± 5 °C; ASTM D2216 also PERMITS ~60 °C to limit gypsum
  // dehydration / organic decomposition. This matters in KSA: Dammam sabkha & gypseous soils
  // should be dried at 60 °C, so 60 °C is a VALID reduced temperature here, not an anomaly.
  const t = raw.oven_temp_c;
  if (Number.isFinite(t)) {
    if (Math.abs(t - 110) <= 5) {
      gates.push({ id: "oven_gypsum", labelAr: "تنبيه: للتربة الجبسية/السبخة/العضوية يسمح ASTM D2216 بالتجفيف على 60°م لتقليل فقد ماء تبلور الجبس", severity: "info", passed: true, detail: "ASTM D2216 — gypseous/sabkha/organic soils may be dried at 60 °C." });
    } else if (Math.abs(t - 60) <= 5) {
      gates.push({ id: "oven", labelAr: `درجة حرارة الفرن ${t}°م — تجفيف مُخفَّض مقبول للتربة الجبسية/السبخة/العضوية (ASTM D2216)`, severity: "info", passed: true });
    } else {
      gates.push({ id: "oven", labelAr: `درجة حرارة الفرن ${t}°م خارج النطاق القياسي 110±5°م (وليست 60°م للتربة الجبسية) — راجِع ASTM D2216`, severity: "warning", passed: false });
    }
  }
  gates.push({ id: "constant_mass", labelAr: "تأكّد من التجفيف حتى ثبات الكتلة — لا يمكن التحقق منه حسابيًا", severity: "info", passed: true });

  const fields: ComputedField[] = [];
  dets.forEach((d, i) => {
    fields.push({
      key: `w_${i + 1}`,
      labelAr: `محتوى الرطوبة — القراءة ${i + 1}`,
      labelEn: `Water content #${i + 1}`,
      value: Number.isFinite(d.w) ? roundTo(d.w, decimals) : null,
      unit: "%",
      trust: "A",
      citation: CITATION,
    });
  });
  fields.push({
    key: "w",
    labelAr: "محتوى الرطوبة (المتوسط)",
    labelEn: "Water content (avg)",
    value: Number.isFinite(wAvg) ? wAvg : null,
    unit: "%",
    trust: "A",
    citation: CITATION,
    certified: true,
  });
  if (validW.length > 1) {
    fields.push({
      key: "spread",
      labelAr: "مدى التشتّت بين القراءات",
      labelEn: "Replicate spread",
      value: spread,
      unit: "%",
      trust: "A",
      citation: CITATION,
      certified: false,
      note: "مؤشر ضبط جودة (لا حدّ قياسي في D2216).",
    });
  }

  const summary = {
    method,
    w: Number.isFinite(wAvg) ? wAvg : null,
    w_unrounded: Number.isFinite(wAvgRaw) ? wAvgRaw : null,
    replicate_spread: spread,
    n: validW.length,
    determinations: dets.map((d) => ({
      container_id: d.container_id || null,
      m_c: d.m_c, m_cws: d.m_cws, m_cs: d.m_cs,
      m_w: d.m_w, m_s: d.m_s,
      w: Number.isFinite(d.w) ? roundTo(d.w, decimals) : null,
    })),
  };

  return { fields, summary, gates, passed: null }; // moisture has no intrinsic pass/fail
}
