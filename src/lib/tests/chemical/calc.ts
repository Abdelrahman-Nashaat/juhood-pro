import { roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { ChemicalRaw } from "./schema";

const CITE_C1580 = "Water-soluble sulfate P = 2.5·M/(A·W) % by mass — ASTM C1580 §9.1 (known answer M=24, A=10, W=30 → 0.20%).";
const CITE_ACI = "Sulfate exposure class S0–S3 + cement/w·cm/f′c — ACI 318-19 Table 19.3.1.1 / 19.3.2.1 (reproduced w/ ACI permission, NRMCA Concrete International, May 2023).";
const CITE_D2974 = "Organic matter = 100 − ash%; ash% = (C/B)×100 — ASTM D2974 Method C (440 °C).";
const CITE_CL = "Soil water-soluble chloride (ASTM D4327/D512). NOTE: soil Cl% is NOT the ACI 318 concrete chloride limit (% of cementitious, ASTM C1218).";

type SulfateClass = { cls: string; nameAr: string; wcm: number | null; fc_psi: number; cementAr: string };

function sulfateClass(pct: number): SulfateClass {
  if (pct < 0.1) return { cls: "S0", nameAr: "غير معرَّض", wcm: null, fc_psi: 2500, cementAr: "لا قيود على نوع الأسمنت" };
  if (pct < 0.2) return { cls: "S1", nameAr: "تعرّض معتدل", wcm: 0.5, fc_psi: 4000, cementAr: "النوع II (C150) أو (MS)" };
  if (pct <= 2.0) return { cls: "S2", nameAr: "تعرّض شديد", wcm: 0.45, fc_psi: 4500, cementAr: "النوع V (C150) أو (HS)" };
  return { cls: "S3", nameAr: "تعرّض شديد جدًا", wcm: 0.45, fc_psi: 4500, cementAr: "النوع V + بوزولان/خبث (أو w/cm=0.40، f′c=5000)" };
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
    fields.push({ key: "cement", labelAr: "متطلبات الخرسانة", value: `${c.cementAr} · w/cm ≤ ${c.wcm ?? "—"} · f′c ≥ ${c.fc_psi} psi`, trust: "A", citation: CITE_ACI });
    passed = c.cls === "S0" || c.cls === "S1"; // informational: low aggressivity
  }

  // Chloride (soil property)
  if (raw.chloride_pct != null) {
    const cl = roundTo(raw.chloride_pct, 3);
    fields.push({
      key: "chloride", labelAr: "الكلوريد الذائب في التربة Cl⁻", value: cl, unit: "% بالكتلة", trust: "A", citation: CITE_CL, certified: true,
      note: cl >= 0.1 ? "خطر تآكل حديد التسليح — يُنصح بحماية إضافية. (ليست حد ACI للخرسانة)" : "منخفض. (مقياس تربة وليس حد ACI للخرسانة)",
    });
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
    ph: raw.ph == null ? null : roundTo(raw.ph, 1),
    organic_pct: raw.organic_oven_dry_g && raw.organic_ash_g != null ? roundTo(100 - (raw.organic_ash_g / raw.organic_oven_dry_g) * 100, 1) : null,
    citations: { c1580: CITE_C1580, aci: CITE_ACI, d2974: CITE_D2974, chloride: CITE_CL },
    note_sbc: "حدود SBC 304/303 (السعودية) للسبخة والكلوريدات لم تُؤكَّد من نص الكود الرسمي بعد — تُراجع قبل الاعتماد النهائي في بيئة الخليج/السبخة.",
  };

  return { fields, summary, gates, passed };
}
