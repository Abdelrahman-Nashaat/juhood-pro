import { roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { ChemicalRaw } from "./schema";

const CITE_C1580 = "Water-soluble sulfate P = 2.5·M/(A·W) % by mass — ASTM C1580 §9.1 (known answer M=24, A=10, W=30 → 0.20%).";
// The sulfate-in-soil exposure-CLASS breakpoints (0.10/0.20/2.00%) are IDENTICAL across ACI 318-19
// Table 19.3.1.1, SBC 304-2007 §4.3 Table 4.3.1, and SBC 304-2018 §19.3 → the class is certifiable.
// Verified against the OFFICIAL SBC 304-AR-2024 full text (2026-07, _spec_source/saudi_codes/):
// §19.3.2.1 defers the mix-requirements table by reference (ACI 318-19 structure) and does not
// republish it, so we still show only the stable cement-type + w/cm and point mix specifics at the
// referenced table; §19.3.4 limits chloride requirements to IN-CONCRETE exposure classes (no Saudi
// soil-chloride durability class exists in the 2024 code — the 2007 soil-Cl table is superseded).
const CITE_ACI = "فئة التعرّض الكبريتي S0–S3 (العتبات 0.10/0.20/2.00٪) — ACI 318-19 Table 19.3.1.1 و SBC 304 §4.3/§19.3 (متطابقة). نوع الأسمنت وw/cm قياسيان؛ المحتوى الأسمنتي الأدنى وf′c بحسب جدول متطلبات SBC 304-2024 §19.3.2.1 (بنية ACI 318-19).";
const CITE_D2974 = "Organic matter = 100 − ash%; ash% = (C/B)×100 — ASTM D2974 Method C (440 °C).";
const CITE_CL = "الكلوريد الذائب في التربة (ASTM D4327/D512) — قياس. ٪Cl في التربة ليست حد ACI/SBC لكلوريد الخرسانة (٪ من وزن الأسمنت، ASTM C1218)؛ ولا توجد في SBC 304-2024 فئة متانة لكلوريد التربة (§19.3.4 يخص كلوريد الخرسانة) — التقييم النوعي إرشادي.";
const CITE_SABKHA = "بيئة سبخة — SBC 303-2024 الباب 11 §11.5 (نص 2024 الرسمي): أسمنت مقاوم للكبريتات، محتوى أسمنتي ≥ 370 كجم/م³ للأساسات على السبخة، w/c ≤ 0.40 (تآكل) / 0.45 (كبريتات)، حديد تسليح مغلف بالإيبوكسي، وغطاء خرساني ≥ 75 مم؛ مع متطلبات ديمومة SBC 304. مستخلص التحقق: _spec_source/saudi_codes/SBC303-AR-2024.";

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

  // Sulfate.
  // Trust posture (Formula Trust Model): the C1580 auto-calc CONSTANT (2.5) could NOT be
  // independently confirmed against the primary ASTM C1580-20 text (only the variable definitions
  // are freely retrievable; the calculation clause is paywalled). An unconfirmed formula cannot
  // back a CERTIFIED value — so in c1580 auto-calc mode the SO₄% and the exposure class derived
  // from it are Tier B (uncertified) until Eng. Hamza confirms the constant against C1580-20.
  // DIRECT-entry mode is the lab's own measured %, independent of our formula → stays Tier A.
  // One-line flip (drop the mode check) once the constant is confirmed. See phase4-verification-status.md.
  const so4Certified = raw.sulfate_mode !== "c1580";
  const so4Trust: "A" | "B" = so4Certified ? "A" : "B";
  let so4: number | null = null;
  if (raw.sulfate_mode === "c1580") {
    if (raw.c1580_M != null && raw.c1580_A && raw.c1580_W) {
      so4 = (2.5 * raw.c1580_M) / (raw.c1580_A * raw.c1580_W);
      gates.push({ id: "c1580_constant", labelAr: "قيمة الكبريتات محسوبة تلقائيًا بمعادلة ASTM C1580 §9.1؛ ثابت المعادلة قيد التأكيد مقابل النص الرسمي C1580-20 — القيمة (والفئة المبنية عليها) تقديرية غير معتمدة حتى التأكيد. للاعتماد أدخل النسبة المقيسة مباشرة.", severity: "warning", passed: false });
    } else {
      gates.push({ id: "c1580", labelAr: "أدخل قيم C1580: التركيز M وحجم العيّنة A وكتلة التربة W", severity: "warning", passed: false });
    }
  } else {
    so4 = raw.sulfate_pct ?? null;
  }
  if (so4 != null) {
    const so4r = roundTo(so4, 2);
    const c = sulfateClass(so4r);
    // >5% by mass almost always means mg/kg (or gypsum-content %) was typed into the % field.
    if (so4 > 5) gates.push({ id: "so4_units", labelAr: `كبريتات ${so4r}% بالكتلة قيمة غير معتادة جدًا — إن كان القياس بوحدة mg/kg فالقيمة الصحيحة ${roundTo(so4 / 10000, 2)}% (القسمة على 10000)`, severity: "warning", passed: false });
    fields.push({ key: "so4", labelAr: "الكبريتات الذائبة SO₄", value: so4r, unit: "% بالكتلة", trust: so4Trust, citation: CITE_C1580, certified: so4Certified, note: so4Certified ? undefined : "تقديري — ثابت معادلة C1580 قيد التأكيد مقابل النص الرسمي (أدخل النسبة مباشرةً للاعتماد)" });
    // mg/kg from the unrounded % (rounding the % first loses up to ±50 mg/kg).
    fields.push({ key: "so4_mgkg", labelAr: "الكبريتات", value: roundTo(so4 * 10000, 0), unit: "mg/kg", trust: so4Trust, citation: CITE_C1580 });
    fields.push({ key: "exposure", labelAr: `فئة التعرّض الكبريتي (${c.nameAr})`, value: c.cls, trust: so4Trust, citation: CITE_ACI, certified: so4Certified, note: so4Certified ? undefined : "الفئة مبنية على قيمة كبريتات محسوبة تلقائيًا (C1580) قيد التأكيد — غير معتمدة حتى إدخال النسبة المقيسة مباشرةً" });
    fields.push({
      key: "cement", labelAr: "متطلبات الخرسانة (SBC 304 §4.3)",
      value: c.wcm == null ? "لا متطلبات خاصة" : `${c.cementAr} · w/cm ≤ ${c.wcm}`,
      trust: "A", citation: CITE_ACI,
      note: c.wcm == null ? undefined : "نوع الأسمنت وw/cm قياسيان (ACI 318-19/SBC 304 §19.3). المحتوى الأسمنتي الأدنى وf′c بحسب جدول SBC 304-2024 §19.3.2.1؛ ولأساسات السبخة انظر SBC 303-2024 §11.5 (≥ 370 كجم/م³).",
    });
    // Sabkha durability caution on severe/very-severe sulfate — ADVISORY (high sulfate is one of the
    // SBC 303-2024 §2 sabkha-suspicion indicators, not proof); the prescriptive numbers are now
    // verified from the official SBC 303-2024 Chapter 11 text.
    if (c.cls === "S2" || c.cls === "S3") {
      gates.push({ id: "sabkha", labelAr: "تركيز الكبريتات بمستوى S2/S3 — مؤشر بيئة سبخة محتملة: للأساسات على تربة سبخية يشترط SBC 303-2024 (الباب 11 §11.5) أسمنتًا مقاومًا للكبريتات، ومحتوى أسمنتيًا ≥ 370 كجم/م³، وw/c ≤ 0.40 (تآكل) / 0.45 (كبريتات)، وحديد تسليح مغلفًا بالإيبوكسي، وغطاءً خرسانيًا ≥ 75 مم", severity: "warning", passed: false, detail: CITE_SABKHA });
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
        ? "مرتفع — خطر تآكل حديد التسليح؛ تُوصى بحماية إضافية (لبيئات السبخة: SBC 303-2024 §11.5 — حديد مغلف بالإيبوكسي وغطاء ≥ 75 مم). (مقياس تربة؛ ليست حد كلوريد الخرسانة في ACI/SBC، ولا توجد فئة متانة لكلوريد التربة في SBC 304-2024)"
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
    if (raw.organic_ash_g > raw.organic_oven_dry_g) {
      // ash > oven-dry mass ⇒ negative organic content — physically impossible (swapped entry).
      gates.push({ id: "organic_mass", labelAr: "كتلة الرماد أكبر من كتلة العيّنة الجافة — مستحيل فيزيائيًا (راجع إدخال B وC في D2974)", severity: "error", passed: false });
    } else {
      const ash = (raw.organic_ash_g / raw.organic_oven_dry_g) * 100;
      const om = 100 - ash;
      fields.push({ key: "organic", labelAr: "المادة العضوية (الفقد بالحرق)", value: roundTo(om, 1), unit: "%", trust: "A", citation: CITE_D2974, certified: true, note: om > 5 ? "مرتفع — قد يؤثر على القوة والمتانة" : om >= 2 ? "متوسط" : "منخفض" });
    }
  }

  if (!fields.length) gates.push({ id: "empty", labelAr: "أدخل قيمة كيميائية واحدة على الأقل (كبريتات/كلوريد/pH/عضوية)", severity: "error", passed: false });

  const summary = {
    so4_pct: so4 == null ? null : roundTo(so4, 2),
    exposure_class: so4 == null ? null : sulfateClass(roundTo(so4, 2)).cls,
    chloride_pct: raw.chloride_pct == null ? null : roundTo(raw.chloride_pct, 3),
    ph: raw.ph == null ? null : roundTo(raw.ph, 1),
    organic_pct: raw.organic_oven_dry_g && raw.organic_ash_g != null && raw.organic_ash_g <= raw.organic_oven_dry_g ? roundTo(100 - (raw.organic_ash_g / raw.organic_oven_dry_g) * 100, 1) : null,
    citations: { c1580: CITE_C1580, aci_sbc: CITE_ACI, d2974: CITE_D2974, chloride: CITE_CL, sabkha: CITE_SABKHA },
    note_sbc: "فئة التعرّض الكبريتي (S0–S3): عتباتها متطابقة بين ACI 318-19 وSBC 304 §4.3/§19.3 ⇒ مُعتمدة. تحقّق من النص الرسمي 2024 (2026-07): SBC 304-AR-2024 §19.3.2.1 يحيل جدول متطلبات الخلطة بالمرجعية (بنية ACI 318-19) ولا يعيد نشره؛ و§19.3.4 يقصر حدود الكلوريد على الخرسانة — لا فئة متانة لكلوريد التربة في الكود الحالي. متطلبات السبخة مقنّنة في SBC 303-2024 الباب 11 §11.5 (أسمنت مقاوم للكبريتات، ≥ 370 كجم/م³، w/c ≤ 0.40/0.45، حديد مغلف بالإيبوكسي، غطاء ≥ 75 مم) — المستخلصات في _spec_source/saudi_codes/.",
  };

  // Aggressivity is a soil PROPERTY, not a project acceptance criterion — an S2/S3 measurement is a
  // correct result, not a "failed" test. passed=null keeps the public certificate free of a misleading
  // «غير مطابق» verdict (severity is already conveyed by the certified exposure class + sabkha gate).
  return { fields, summary, gates, passed: null };
}
