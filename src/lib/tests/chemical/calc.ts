import { roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { ChemicalRaw } from "./schema";

const CITE_C1580 = "Water-soluble sulfate P = 2.5·M/(A·W) % by mass — ASTM C1580 §9.1 (known answer M=24, A=10, W=30 → 0.20%).";
// Sulfate-in-soil exposure thresholds (0.10/0.20/2.00%) are IDENTICAL in ACI 318-19 Table 19.3.1.1
// and the official Saudi code SBC 304-2007 §4.3 Table 4.3.1 (extract: _spec_source/saudi_codes/).
// SBC additionally gives min cementitious content (kg/m³) and min f′c in MPa.
const CITE_ACI = "فئة التعرّض الكبريتي S0–S3 + نوع الأسمنت/w·cm/f′c — ACI 318-19 Table 19.3.1.1 و SBC 304-2007 §4.3 Table 4.3.1 (الكود السعودي؛ العتبات 0.10/0.20/2.00٪ متطابقة). يلزم تأكيد إصدار SBC 2018.";
const CITE_D2974 = "Organic matter = 100 − ash%; ash% = (C/B)×100 — ASTM D2974 Method C (440 °C).";
const CITE_CL = "الكلوريد الذائب في التربة (ASTM D4327/D512) — قياس. ملاحظة: ٪Cl في التربة ليست حد ACI/SBC لكلوريد الخرسانة (٪ من وزن الأسمنت، ASTM C1218).";
// Saudi-specific SOIL chloride aggressivity (ACI 318 has no equivalent soil-chloride table).
const CITE_SBC_CL = "تصنيف عدوانية الكلوريد في التربة — SBC 304-2007 §4.4.2 Table (السعودية): ≤0.05 مهمل، 0.05–0.1 معتدل، 0.1–0.5 شديد، >0.5 شديد جدًا.";
const CITE_SABKHA = "بيئة سبخة — SBC 304-2007 §4.6: متطلبات التعرّض الشديد جدًا مع w/cm ≤ 0.35 + حماية سطحية (تغليف/إيبوكسي).";

type SulfateClass = { cls: string; nameAr: string; wcm: number | null; fc_mpa: number | null; min_cem: number | null; cementAr: string };

// Sulfate-in-soil class — SBC 304-2007 §4.3 Table 4.3.1 (== ACI 318-19 thresholds).
function sulfateClass(pct: number): SulfateClass {
  if (pct < 0.1) return { cls: "S0", nameAr: "غير معرَّض", wcm: null, fc_mpa: null, min_cem: null, cementAr: "لا قيود على نوع الأسمنت" };
  if (pct < 0.2) return { cls: "S1", nameAr: "تعرّض معتدل", wcm: 0.5, fc_mpa: 28, min_cem: 330, cementAr: "النوع II (C150)" };
  if (pct <= 2.0) return { cls: "S2", nameAr: "تعرّض شديد", wcm: 0.45, fc_mpa: 30, min_cem: 350, cementAr: "النوع V (C150)" };
  return { cls: "S3", nameAr: "تعرّض شديد جدًا", wcm: 0.45, fc_mpa: 30, min_cem: 350, cementAr: "النوع V + بوزولان" };
}

// Soil chloride aggressivity — SBC 304-2007 §4.4.2 Table (Saudi-specific; Tier-B pending 2018-edition confirmation).
function chlorideSoilClass(pct: number): { cls: string; nameAr: string; req: string } {
  if (pct <= 0.05) return { cls: "negligible", nameAr: "مهمل", req: "لا متطلبات خاصة" };
  if (pct <= 0.1) return { cls: "moderate", nameAr: "معتدل", req: "w/cm ≤ 0.50 · ≥330 kg/m³ · f′c ≥28 MPa" };
  if (pct <= 0.5) return { cls: "severe", nameAr: "شديد", req: "النوع I · w/cm ≤ 0.45 · ≥350 kg/m³ · f′c ≥30 MPa" };
  return { cls: "very_severe", nameAr: "شديد جدًا", req: "النوع I + بوزولان · w/cm ≤ 0.40 · ≥370 kg/m³ · f′c ≥35 MPa" };
}

export function calcChemical(raw: ChemicalRaw): CalcResult {
  const gates: ValidityGate[] = [];
  const fields: ComputedField[] = [];

  // Sulfate
  let so4: number | null = null;
  if (raw.sulfate_mode === "c1580") {
    if (raw.c1580_M != null && raw.c1580_A && raw.c1580_W) so4 = (2.5 * raw.c1580_M) / (raw.c1580_A * raw.c1580_W);
    else gates.push({ id: "c1580", labelAr: "أدخل قيم C1580: التركيز M وحجم العيّنة A وكتلة التربة W", severity: "warning", passed: false });
  } else {
    so4 = raw.sulfate_pct ?? null;
  }
  let passed: boolean | null = null;
  if (so4 != null) {
    const so4r = roundTo(so4, 2);
    const c = sulfateClass(so4r);
    fields.push({ key: "so4", labelAr: "الكبريتات الذائبة SO₄", value: so4r, unit: "% بالكتلة", trust: "A", citation: CITE_C1580, certified: true });
    fields.push({ key: "so4_mgkg", labelAr: "الكبريتات", value: roundTo(so4r * 10000, 0), unit: "mg/kg", trust: "A", citation: CITE_C1580 });
    fields.push({ key: "exposure", labelAr: `فئة التعرّض الكبريتي (${c.nameAr})`, value: c.cls, trust: "A", citation: CITE_ACI, certified: true });
    fields.push({
      key: "cement", labelAr: "متطلبات الخرسانة (SBC 304 §4.3)",
      value: c.wcm == null ? "لا متطلبات خاصة" : `${c.cementAr} · w/cm ≤ ${c.wcm} · ≥${c.min_cem} kg/m³ · f′c ≥${c.fc_mpa} MPa`,
      trust: "A", citation: CITE_ACI,
    });
    passed = c.cls === "S0" || c.cls === "S1"; // informational: low aggressivity
    // Sabkha durability caution (SBC 304-2007 §4.6) on severe/very-severe sulfate.
    if (c.cls === "S2" || c.cls === "S3") {
      gates.push({ id: "sabkha", labelAr: "احتمال بيئة سبخة عدوانية — SBC 304 §4.6: متطلبات التعرّض الشديد جدًا، w/cm ≤ 0.35 + حماية سطحية (تغليف/إيبوكسي)", severity: "warning", passed: false, detail: CITE_SABKHA });
    }
  }

  // Chloride: measured soil value (Tier A) + Saudi-specific SBC-304 soil aggressivity class (Tier B).
  if (raw.chloride_pct != null) {
    const cl = roundTo(raw.chloride_pct, 3);
    const cc = chlorideSoilClass(cl);
    fields.push({
      key: "chloride", labelAr: "الكلوريد الذائب في التربة Cl⁻", value: cl, unit: "% بالكتلة", trust: "A", citation: CITE_CL, certified: true,
      note: cl >= 0.1 ? "خطر تآكل حديد التسليح — حماية إضافية مُوصى بها. (مقياس تربة، ليست حد ACI/SBC لكلوريد الخرسانة)" : "منخفض. (مقياس تربة، ليست حد ACI/SBC لكلوريد الخرسانة)",
    });
    fields.push({
      key: "chloride_class", labelAr: "عدوانية الكلوريد في التربة (SBC 304 §4.4.2)",
      value: cc.nameAr + (cc.cls !== "negligible" ? ` — ${cc.req}` : ""),
      trust: "B", citation: CITE_SBC_CL, note: "وفق SBC 304-2007؛ يلزم تأكيد إصدار 2018 قبل الاعتماد النهائي.",
    });
    if ((cc.cls === "severe" || cc.cls === "very_severe") && !gates.some((g) => g.id === "sabkha")) {
      gates.push({ id: "sabkha", labelAr: "احتمال بيئة سبخة عدوانية (كلوريد مرتفع) — SBC 304 §4.6: w/cm ≤ 0.35 + حماية سطحية", severity: "warning", passed: false, detail: CITE_SABKHA });
    }
  }

  // pH
  if (raw.ph != null) {
    const ph = roundTo(raw.ph, 1);
    fields.push({
      key: "ph", labelAr: `الأس الهيدروجيني pH (${raw.ph_medium === "cacl2" ? "CaCl₂" : "ماء"})`, value: ph, trust: "A",
      citation: "قياس مباشر بقطب معاير — ASTM D4972.", certified: true,
      note: ph < 6 ? "حمضي — خطر تآكل الخرسانة بالرشح" : ph > 8.5 ? "قاعدي" : "متعادل",
    });
  }

  // Organic matter (LOI)
  if (raw.organic_oven_dry_g && raw.organic_ash_g != null) {
    const ash = (raw.organic_ash_g / raw.organic_oven_dry_g) * 100;
    const om = 100 - ash;
    fields.push({ key: "organic", labelAr: "المادة العضوية (الفقد بالحرق)", value: roundTo(om, 1), unit: "%", trust: "A", citation: CITE_D2974, certified: true, note: om > 5 ? "مرتفع — قد يؤثر على القوة والمتانة" : om >= 2 ? "متوسط" : "منخفض" });
  }

  if (!fields.length) gates.push({ id: "empty", labelAr: "أدخل قيمة كيميائية واحدة على الأقل (كبريتات/كلوريد/pH/عضوية)", severity: "error", passed: false });

  const summary = {
    so4_pct: so4 == null ? null : roundTo(so4, 2),
    exposure_class: so4 == null ? null : sulfateClass(roundTo(so4, 2)).cls,
    chloride_pct: raw.chloride_pct == null ? null : roundTo(raw.chloride_pct, 3),
    chloride_class: raw.chloride_pct == null ? null : chlorideSoilClass(roundTo(raw.chloride_pct, 3)).cls,
    ph: raw.ph == null ? null : roundTo(raw.ph, 1),
    organic_pct: raw.organic_oven_dry_g && raw.organic_ash_g != null ? roundTo(100 - (raw.organic_ash_g / raw.organic_oven_dry_g) * 100, 1) : null,
    citations: { c1580: CITE_C1580, aci_sbc: CITE_ACI, d2974: CITE_D2974, chloride: CITE_CL, sbc_chloride: CITE_SBC_CL, sabkha: CITE_SABKHA },
    note_sbc: "فئة الكبريتات: ACI 318-19 مطابِقة لـ SBC 304-2007 §4.3 (العتبات 0.10/0.20/2.00٪ متطابقة) — مُعتمدة. عدوانية الكلوريد في التربة: SBC 304-2007 §4.4.2 — Tier-B (يلزم تأكيد إصدار SBC 2018). السبخة: تنبيه SBC 304 §4.6 (w/cm ≤ 0.35 + حماية). حدود SBC 303 للتربة (القدرة التحمّلية/الهبوط/تصنيف السبخة الجيوتقني) تبقى مؤجَّلة حتى توفير نص SBC 303 الرسمي.",
  };

  return { fields, summary, gates, passed };
}
