import { roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { ChemicalRaw } from "./schema";

const CITE_C1580 = "Water-soluble sulfate P = 2.5·M/(A·W) % by mass — ASTM C1580 §9.1 (known answer M=24, A=10, W=30 → 0.20%).";
// The sulfate-in-soil exposure-CLASS breakpoints (0.10/0.20/2.00%) are IDENTICAL across ACI 318-19
// Table 19.3.1.1, SBC 304-2007 §4.3 Table 4.3.1, and SBC 304-2018 §19.3 (extract in _spec_source/
// saudi_codes/) → the class is certifiable. The PRESCRIPTIVE mix numbers (min cementitious content
// kg/m³, exact f′c MPa) are edition-dependent (SBC-2007: 30 MPa vs ACI-SI: 31 MPa), so we show only
// the stable cement-type + w/cm and defer the exact mix to the current code edition.
const CITE_ACI = "فئة التعرّض الكبريتي S0–S3 (العتبات 0.10/0.20/2.00٪) — ACI 318-19 Table 19.3.1.1 و SBC 304 §4.3 (متطابقة). نوع الأسمنت وw/cm قياسيان؛ المحتوى الأسمنتي الأدنى وf′c يُراجَعان وفق SBC 304-18 §19.3.";
const CITE_D2974 = "Organic matter = 100 − ash%; ash% = (C/B)×100 — ASTM D2974 Method C (440 °C).";
const CITE_CL = "الكلوريد الذائب في التربة (ASTM D4327/D512) — قياس. ٪Cl في التربة ليست حد ACI/SBC لكلوريد الخرسانة (٪ من وزن الأسمنت، ASTM C1218)؛ وفئة المتانة السعودية لكلوريد التربة تُراجَع وفق SBC 304-18.";
const CITE_SABKHA = "بيئة سبخة — SBC 304 §4.6: تتطلّب متطلبات متانة مشددة + حماية سطحية للخرسانة (القيم الدقيقة تُراجَع وفق إصدار SBC 304-18 / SBC 303).";

type SulfateClass = { cls: string; nameAr: string; wcm: number | null; cementAr: string };

// Sulfate-in-soil class — ACI 318-19 Table 19.3.1.1 == SBC 304 §4.3 (thresholds identical across editions).
// Only the stable cement-type + w/cm are surfaced; min cementitious content & exact f′c are edition-deferred.
function sulfateClass(pct: number): SulfateClass {
  if (pct < 0.1) return { cls: "S0", nameAr: "غير معرَّض", wcm: null, cementAr: "لا قيود على نوع الأسمنت" };
  if (pct < 0.2) return { cls: "S1", nameAr: "تعرّض معتدل", wcm: 0.5, cementAr: "النوع II (C150)" };
  if (pct <= 2.0) return { cls: "S2", nameAr: "تعرّض شديد", wcm: 0.45, cementAr: "النوع V (C150)" };
  return { cls: "S3", nameAr: "تعرّض شديد جدًا", wcm: 0.45, cementAr: "النوع V + بوزولان" };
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
      value: c.wcm == null ? "لا متطلبات خاصة" : `${c.cementAr} · w/cm ≤ ${c.wcm}`,
      trust: "A", citation: CITE_ACI,
      note: c.wcm == null ? undefined : "نوع الأسمنت وw/cm قياسيان (ACI 318-19/SBC 304 §4.3). المحتوى الأسمنتي الأدنى وf′c يُراجَعان وفق SBC 304-18 §19.3.",
    });
    passed = c.cls === "S0" || c.cls === "S1"; // informational: low aggressivity
    // Sabkha durability caution (SBC 304 §4.6) on severe/very-severe sulfate — advisory, no edition-fragile mix numbers.
    if (c.cls === "S2" || c.cls === "S3") {
      gates.push({ id: "sabkha", labelAr: "احتمال بيئة سبخة عدوانية — SBC 304 §4.6: متطلبات متانة مشددة + حماية سطحية للخرسانة (تُراجَع التفاصيل وفق SBC 304-18 / SBC 303)", severity: "warning", passed: false, detail: CITE_SABKHA });
    }
  }

  // Chloride: the MEASURED soil value (Tier A) + a qualitative corrosion note only. The Saudi soil-
  // chloride DURABILITY CLASS is deliberately NOT computed: the 2007 §4.4.2 soil-Cl table was
  // restructured in SBC 304-2018 to ACI's in-concrete Category C, so its prescriptive mix numbers are
  // likely superseded — deferred to the Hamza checklist rather than shown as actionable content.
  if (raw.chloride_pct != null) {
    const cl = roundTo(raw.chloride_pct, 3);
    fields.push({
      key: "chloride", labelAr: "الكلوريد الذائب في التربة Cl⁻", value: cl, unit: "% بالكتلة", trust: "A", citation: CITE_CL, certified: true,
      note: cl >= 0.1
        ? "مرتفع — خطر تآكل حديد التسليح؛ تُوصى بحماية إضافية. (مقياس تربة؛ فئة المتانة وفق SBC 304-18 قيد التأكيد، وليست حد كلوريد الخرسانة في ACI/SBC)"
        : "منخفض. (مقياس تربة؛ ليست حد كلوريد الخرسانة في ACI/SBC)",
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
    citations: { c1580: CITE_C1580, aci_sbc: CITE_ACI, d2974: CITE_D2974, chloride: CITE_CL, sabkha: CITE_SABKHA },
    note_sbc: "فئة التعرّض الكبريتي (S0–S3): عتباتها متطابقة بين ACI 318-19 وSBC 304 §4.3 ⇒ مُعتمدة. تفاصيل خلطة الخرسانة (المحتوى الأسمنتي الأدنى/f′c) ومتطلبات السبخة تُراجَع وفق SBC 304-18 §19. فئة المتانة لكلوريد التربة وحدود SBC 303 (القدرة التحمّلية/الهبوط/السبخة الجيوتقنية) مؤجَّلة حتى توفير النص الرسمي الحالي — انظر _spec_source/PHASE4-GO-LIVE-CHECKLIST.md.",
  };

  return { fields, summary, gates, passed };
}
