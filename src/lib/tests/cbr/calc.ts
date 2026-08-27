import { roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { CbrRaw } from "./schema";

const CITE_CBR = "stress=load/piston_area (1935 mm²); CBR=corrected_stress/standard_stress×100 (1000 psi @0.1in, 1500 psi @0.2in) — ASTM D1883 §9.2 / AASHTO T193 (worked example 45.0%/40.0%).";
const CITE_SWELL = "Swell% = ΔL/H₀×100, H₀=116.43 mm — AASHTO T193 §8.4 Eq.(1).";

const STD_STRESS_01 = 6.894757; // 1000 psi in MPa
const STD_STRESS_02 = 10.342136; // 1500 psi in MPa

/** Stress (MPa) at a target corrected penetration by linear interpolation. */
function stressAt(pts: { p: number; s: number }[], target: number): number | null {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (target >= a.p && target <= b.p && b.p > a.p) return a.s + ((b.s - a.s) * (target - a.p)) / (b.p - a.p);
  }
  return null;
}

export function calcCbr(raw: CbrRaw): CalcResult {
  const gates: ValidityGate[] = [];
  const area = raw.piston_area_mm2;
  const factor = raw.ring_factor_kN_per_div ?? null;

  // Effective load per point: an explicit kN wins; else proving-ring divisions × the
  // calibrated ring factor (removes the hand-multiplication step of the paper field sheet).
  const anyRing = raw.points.some((p) => p.ring_div != null);
  const loaded = raw.points.map((p, i) => {
    const viaRing = p.ring_div != null && factor != null ? p.ring_div * factor : null;
    const load = p.load_kN ?? viaRing;
    if (load == null) {
      gates.push({ id: `pt_${i}_load`, labelAr: `النقطة ${i + 1}: أدخل الحمل (kN) مباشرة أو قراءة حلقة القياس مع معامل الحلقة (kN/قسم)`, severity: "error", passed: false });
    }
    return { penetration_mm: p.penetration_mm, load_kN: load };
  });
  if (anyRing && factor != null) {
    gates.push({ id: "ring", labelAr: `حُوّلت قراءات حلقة القياس إلى أحمال: الحمل = القراءة × ${factor} kN/قسم (من شهادة معايرة الحلقة)`, severity: "info", passed: true });
  }

  // corrected penetration (mm) vs piston stress (MPa)
  const pts = loaded
    .filter((x): x is { penetration_mm: number; load_kN: number } => x.load_kN != null)
    .map((p) => ({ p: p.penetration_mm - raw.zero_offset_mm, s: (p.load_kN * 1000) / area }))
    .filter((x) => x.p >= -1e-9)
    .sort((a, b) => a.p - b.p);

  const s01 = stressAt(pts, 2.54);
  const s02 = stressAt(pts, 5.08);
  const cbr01 = s01 == null ? null : (s01 / STD_STRESS_01) * 100;
  const cbr02 = s02 == null ? null : (s02 / STD_STRESS_02) * 100;

  if (cbr01 == null) gates.push({ id: "pen01", labelAr: "لا تغطي القراءات اختراق 2.54 مم (0.1 بوصة)", severity: "error", passed: false });
  // D1883 §9 / T193: the reported CBR is the 0.1-in value, UNLESS 0.2-in is greater AND a rerun
  // confirms it — then the 0.2-in value governs. Without confirmation the result is not reportable.
  let governing: number | null = cbr01;
  let governingAt: "0.1" | "0.2" = "0.1";
  if (cbr01 != null && cbr02 != null && cbr02 > cbr01) {
    if (raw.rerun_confirmed) {
      governing = cbr02;
      governingAt = "0.2";
      gates.push({ id: "rerun", labelAr: "CBR عند 0.2 بوصة أكبر من 0.1 بوصة وتأكّد بإعادة الاختبار — اعتُمدت قيمة 0.2 بوصة (D1883 §9)", severity: "info", passed: true });
    } else {
      gates.push({ id: "rerun", labelAr: "CBR عند 0.2 بوصة أكبر من 0.1 بوصة — يتطلب D1883 §9 إعادة الاختبار؛ إن أكّدت الإعادة النتيجة فعّل «تأكيد إعادة الاختبار» لاعتماد قيمة 0.2 بوصة", severity: "error", passed: false });
    }
  }

  // Swell
  let swell: number | null = null;
  if (raw.soaked && raw.swell_change_mm != null) swell = (raw.swell_change_mm / raw.specimen_height_mm) * 100;
  /*
   * ‏**عيّنةٌ مغمورةٌ بلا انتفاخ: الكشف يخرج ناقصًا ولا شيء يقول ذلك.**
   *
   * ‏الحقلُ الفارغ يُحذف من الكشف — وهي قاعدةٌ صحيحة تمنع اختراع قيمة. لكنّها هنا تُنتج
   * ‏ورقةً تقول «SOAKED / مغمورة» ثمّ لا تذكر انتفاخًا، فيقرؤها المستلم «مغمورةٌ ولم
   * ‏تنتفخ» لا «مغمورةٌ ولم يُقَس انتفاخها». والانتفاخُ يُقاس **قبل** الاختراق في إجراء
   * ‏الغمر نفسه، فغيابُه مع اختراقٍ تمّ إغفالُ تدوينٍ لا واقعةُ قياس.
   *
   * ‏وإنذارٌ لا خطأ: الفنيّ قد يستورد ورقةَ الحقل قبل أن يُدوّن القراءة، فمنعُ الحفظ
   * ‏يوقف عملًا صحيحًا. أمّا المهندسُ المعتمِد فيراه في لوحة البوابات قبل أن يوقّع.
   */
  if (raw.soaked && raw.swell_change_mm == null) {
    gates.push({
      id: "swell_missing",
      labelAr: "العيّنة مغمورة ولم يُسجَّل تغيّر الارتفاع — الكشف يخرج بلا نسبة انتفاخ، وهي من نتائج إجراء الغمر (AASHTO T193 §8.4)",
      severity: "warning",
      passed: false,
    });
  }

  const fields: ComputedField[] = [
    { key: "cbr_0_1", labelAr: "CBR عند 0.1 بوصة (2.54 مم)", value: cbr01 == null ? null : roundTo(cbr01, 1), unit: "%", trust: "A", citation: CITE_CBR, certified: true },
    { key: "cbr_0_2", labelAr: "CBR عند 0.2 بوصة (5.08 مم)", value: cbr02 == null ? null : roundTo(cbr02, 1), unit: "%", trust: "A", citation: CITE_CBR },
    { key: "cbr", labelAr: governingAt === "0.2" ? "CBR المعتمد (عند 0.2 بوصة بعد إعادة الاختبار)" : "CBR المعتمد (عند 0.1 بوصة)", value: governing == null ? null : roundTo(governing, 1), unit: "%", trust: "A", citation: CITE_CBR, certified: true },
  ];
  if (swell != null) fields.push({ key: "swell", labelAr: "الانتفاخ (Swell)", value: roundTo(swell, 2), unit: "%", trust: "A", citation: CITE_SWELL, certified: true });

  const summary = {
    standard: raw.standard, piston_area_mm2: area, zero_offset_mm: raw.zero_offset_mm,
    ring_factor_kN_per_div: factor,
    cbr_0_1: cbr01 == null ? null : roundTo(cbr01, 1),
    cbr_0_2: cbr02 == null ? null : roundTo(cbr02, 1),
    cbr: governing == null ? null : roundTo(governing, 1),
    governing_at_in: governingAt,
    swell: swell == null ? null : roundTo(swell, 2),
    /*
     * ‏حالة العيّنة — واقعة تشغيلية توجب ASTM D1883 ذكرها في التقرير، وكانت في `raw`
     * ‏وحدها فلا يبلغها الكشف. و«CBR = 45%» تُقرأ قراءتين مختلفتين تمامًا: مغمورةً
     * ‏تعني الأسوأ المتوقَّع بعد التشبّع، وغير مغمورة تعني حالةً جافّة قد لا تتكرّر.
     * ‏رقمٌ بلا حالته ليس ناقصًا فحسب — بل قابلٌ لأن يُبنى عليه خطأ.
     */
    soaked: raw.soaked,
    curve: pts.map((x) => ({ penetration_mm: roundTo(x.p, 3), stress_mpa: roundTo(x.s, 4) })),
    citations: { cbr: CITE_CBR, swell: CITE_SWELL },
  };

  return { fields, summary, gates, passed: null };
}
