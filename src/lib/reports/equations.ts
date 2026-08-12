import type { TestKey } from "@/lib/types";

/**
 * الشروحات والمعادلات — the formula text + method explanation shown in every report
 * (explicit owner ask, msg 38; prototype `.fmb`). A `citation` in a calc module is NOT an
 * equation string, so the equations live here, curated from the Phase-4 primary-source
 * verification (`_spec_source/benchmark/phase4-verification-status.md`). The renderer also
 * lists the live per-field citations from the recompute, so refs always match what's certified.
 */
export type Equation = { label: string; expr: string; ref: string };

export const TEST_EQUATIONS: Record<TestKey, Equation[]> = {
  moisture: [
    { label: "كتلة الماء", expr: "M_w = M_cws − M_cs", ref: "ASTM D2216" },
    { label: "كتلة المادة الجافة", expr: "M_s = M_cs − M_c", ref: "ASTM D2216" },
    { label: "محتوى الرطوبة", expr: "w (%) = (M_w / M_s) × 100", ref: "ASTM D2216" },
  ],
  proctor: [
    { label: "الكثافة الجافة", expr: "ρd = ρt / (1 + w/100)", ref: "ASTM D698 / D1557" },
    { label: "خط انعدام الفراغات الهوائية (ZAV)", expr: "ρd,zav = (Gs · ρw) / (1 + (Gs · w)/100)", ref: "ASTM D698" },
    { label: "الكثافة العظمى والرطوبة المثلى", expr: "MDD, OMC = ذروة منحنى الدك (تقريب تربيعي least-squares)", ref: "ASTM D698 / D1557" },
    { label: "تصحيح الحصى الزائد", expr: "OMC_مصحّح = w_f·P_f/100 + w_c·P_c/100", ref: "ASTM D4718" },
  ],
  sieve: [
    { label: "النسبة المارّة", expr: "% المار = (الكتلة المارّة التراكمية / الكتلة الكلية) × 100", ref: "ASTM C136 / D6913" },
    { label: "معامل الانتظام", expr: "Cu = D60 / D10", ref: "ASTM D2487" },
    { label: "معامل التدرّج", expr: "Cc = (D30)² / (D10 × D60)", ref: "ASTM D2487" },
  ],
  atterberg: [
    { label: "حد السيولة (طريقة النقطة الواحدة)", expr: "LL = w_N × (N / 25)^0.121", ref: "ASTM D4318" },
    { label: "دليل اللدونة", expr: "PI = LL − PL", ref: "ASTM D4318" },
  ],
  field_density: [
    { label: "حجم الحفرة (المخروط الرملي)", expr: "V = M_رمل الحفرة / ρ_الرمل المعاير", ref: "ASTM D1556" },
    { label: "نسبة الرطوبة (أوزان العلبة)", expr: "w (%) = (M_رطب − M_جاف) / (M_جاف − M_علبة) × 100", ref: "ASTM D2216" },
    { label: "الكثافة الرطبة والجافة", expr: "ρt = M / V ,  ρd = ρt / (1 + w/100)", ref: "ASTM D1556" },
    { label: "نسبة الدمك", expr: "RC (%) = (ρd الحقلية / MDD المعملية) × 100", ref: "ASTM D1556 / D1557" },
  ],
  cbr: [
    { label: "نسبة تحمّل كاليفورنيا", expr: "CBR (%) = (الضغط المقاس / الضغط القياسي) × 100", ref: "ASTM D1883" },
    { label: "الضغوط القياسية المرجعية", expr: "1000 psi عند اختراق 2.54 مم · 1500 psi عند 5.08 مم", ref: "ASTM D1883" },
  ],
  plate_load: [
    { label: "حمل المرحلة من ضغط الجاك", expr: "P (kN) = ضغط الجاك (MPa) × معامل المعايرة − معامل التصحيح", ref: "شهادة معايرة الجاك" },
    { label: "معامل رد فعل التربة (صيغة الكشف)", expr: "K = P / S   (P أقصى إجهاد kN/m² ، S الهبوط المقابل بالمتر)", ref: "ASTM D1196 / IS 1888" },
    { label: "معامل رد الفعل عند الهبوط المرجعي", expr: "k_s = p / s   (عند هبوط s = 1.25 مم)", ref: "IS 1888 / DIN 18134" },
    { label: "قدرة التحمّل المسموحة", expr: "q_مسموح = q_قصوى / معامل الأمان (FS)", ref: "IS 1888" },
    { label: "تقدير هبوط الأساس الفعلي", expr: "S = 4·S₁ / (1 + D₁/D)²", ref: "نموذج المختبر ≡ Terzaghi & Peck (1948) عند لوحة 0.3م" },
    { label: "تصحيح هبوط القاعدة (تربة حبيبية)", expr: "S_f = S_p · [ B_f (B_p + 0.3) / B_p (B_f + 0.3) ]²", ref: "Terzaghi & Peck (1948)" },
  ],
  chemical: [
    { label: "نسبة الكبريتات (طريقة الوزن)", expr: "SO₄ (%) = 2.5 · M / (A · W)", ref: "ASTM C1580" },
    { label: "فئة التعرّض الكبريتي", expr: "S0–S3 حسب SO₄% في التربة (0.10 / 0.20 / 2.00 %)", ref: "ACI 318-19 · SBC 304 §4.3" },
  ],
  spt: [
    { label: "مقاومة الاختراق القياسية", expr: "N = ضربات الزيادة٢ + ضربات الزيادة٣  (الزيادة١ دقّة استقرار لا تُحتسب)", ref: "ASTM D1586" },
    { label: "الرفض والاختراق الجزئي", expr: "الرفض عند ٥٠ ضربة/زيادة أو ١٠٠ ضربة إجمالًا أو ١٠ ضربات بلا تقدّم ← يُبلَّغ «ضربات/مم»", ref: "ASTM D1586" },
    { label: "تصحيح الطاقة (تقديري)", expr: "N₆₀ = N · (ER/60) · C_B · C_S · C_R", ref: "Skempton (1986) · Youd et al. (2001) — خارج ASTM D1586" },
    { label: "تصحيح الإجهاد الحاصر (تقديري)", expr: "(N₁)₆₀ = N₆₀ · C_N ,  C_N = √(Pa/σ′v0) ≤ 1.7", ref: "Liao & Whitman (1986) — خارج ASTM D1586" },
    { label: "الإجهاد الرأسي الفعّال", expr: "σ′v0 = γ·z  (فوق منسوب المياه) ،  γ·z_w + (γ_sat − γ_w)·(z − z_w)  (تحته)", ref: "ميكانيكا التربة الأساسية (مبدأ تيرزاغي للإجهاد الفعّال)" },
  ],
};

export function equationsFor(testKey: string): Equation[] {
  return TEST_EQUATIONS[testKey as TestKey] ?? [];
}
