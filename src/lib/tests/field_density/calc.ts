import { pct, roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { FieldDensityRaw } from "./schema";

const CITE_FD = "Sand cone: V_hole=M_sand_in_hole/ρ_sand; ρt=M_wet/V; ρd=ρt/(1+w/100) — ASTM D1556 (worked example w=9.1%, ρt=2.118, ρd=1.941).";
const CITE_RC = "Relative compaction RC = ρd,field/MDD ×100 — standard QC / USDA-NRCS ETN-4.";

export function calcFieldDensity(raw: FieldDensityRaw): CalcResult {
  const gates: ValidityGate[] = [];
  let wet: number | null = null;
  let volume: number | null = null;

  if (raw.method === "nuclear") {
    wet = raw.wet_density_g_cm3 ?? null;
    if (wet == null) gates.push({ id: "nuclear", labelAr: "أدخل الكثافة الرطبة المقيسة بالجهاز النووي", severity: "error", passed: false });
  } else {
    const used = (raw.sand_before_g ?? 0) - (raw.sand_after_g ?? 0);
    const inHole = used - (raw.cone_sand_mass_g ?? 0);
    const rhoSand = raw.sand_density_g_cm3 ?? 0;
    if (rhoSand <= 0) gates.push({ id: "sand_density", labelAr: "أدخل الكثافة المعايرة للرمل", severity: "error", passed: false });
    if (inHole <= 0) gates.push({ id: "sand_used", labelAr: "كتلة الرمل في الحفرة غير موجبة — راجع قراءات الرمل ووزن المخروط", severity: "error", passed: false });
    if (!(raw.wet_soil_mass_g && raw.wet_soil_mass_g > 0)) {
      gates.push({ id: "wet_mass", labelAr: "أدخل كتلة التربة الرطبة المستخرجة من الحفرة", severity: "error", passed: false });
    }
    if (rhoSand > 0 && inHole > 0) {
      volume = inHole / rhoSand;
      if (raw.wet_soil_mass_g && volume > 0) wet = raw.wet_soil_mass_g / volume;
    }
  }

  // Moisture plausibility: a forgotten w (0) silently makes ρd = ρt and can flip the RC
  // verdict to a false PASS — the classic QC slip this test exists to catch.
  if (raw.w_percent === 0) gates.push({ id: "w_zero", labelAr: "نسبة الرطوبة 0% غير واقعية ميدانيًا — أدخل الرطوبة الفعلية للعينة (بدونها الكثافة الجافة = الرطبة)", severity: "warning", passed: false });
  else if (raw.w_percent > 50) gates.push({ id: "w_high", labelAr: `نسبة الرطوبة ${raw.w_percent}% مرتفعة جدًا لأعمال الدك — تأكد من القيمة (خطأ عشري شائع: 9.1 تُكتب 91)`, severity: "warning", passed: false });

  const dry = wet != null ? wet / (1 + raw.w_percent / 100) : null;
  const mdd = raw.mdd_ref ?? null;
  const rc = dry != null && mdd ? pct(dry, mdd) : null;
  let passed: boolean | null = null;
  if (rc != null && raw.required_rc_percent) passed = roundTo(rc, 1) >= raw.required_rc_percent;

  if (mdd == null) gates.push({ id: "mdd", labelAr: "لم تُربط كثافة بروكتور القصوى (MDD) — لا يمكن حساب نسبة الدك", severity: "warning", passed: false });
  else if (mdd < 1.0 || mdd > 2.5) gates.push({ id: "mdd_range", labelAr: `MDD المُدخلة (${mdd}) خارج النطاق المعتاد للتربة 1.0–2.5 g/cm³ — تأكد من القيمة والوحدة`, severity: "warning", passed: false });
  if (rc != null && roundTo(rc, 1) > 110) gates.push({ id: "rc_high", labelAr: `نسبة الدك ${roundTo(rc, 1)}% تتجاوز الحد الفيزيائي المعتاد (~105–110%) — راجع MDD المرجعية أو قياسات الكثافة الميدانية`, severity: "warning", passed: false });

  const d3 = (v: number | null) => (v == null ? null : roundTo(v, 3));
  const fields: ComputedField[] = [];
  if (volume != null) fields.push({ key: "volume", labelAr: "حجم الحفرة", value: roundTo(volume, 1), unit: "cm³", trust: "A", citation: CITE_FD });
  fields.push({ key: "wet_density", labelAr: "الكثافة الرطبة ρt", value: d3(wet), unit: "g/cm³", trust: "A", citation: CITE_FD });
  fields.push({ key: "dry_density", labelAr: "الكثافة الجافة الميدانية ρd", value: d3(dry), unit: "g/cm³", trust: "A", citation: CITE_FD, certified: true });
  if (rc != null) fields.push({ key: "rc", labelAr: "نسبة الدك النسبية (RC)", value: roundTo(rc, 1), unit: "%", trust: "A", citation: CITE_RC, certified: true, note: passed == null ? undefined : passed ? "مطابق" : "غير مطابق للحد المطلوب" });

  const summary = {
    method: raw.method, volume_cm3: volume == null ? null : roundTo(volume, 1),
    wet_density: d3(wet), dry_density: d3(dry), w_percent: raw.w_percent,
    mdd_ref: mdd, rc: rc == null ? null : roundTo(rc, 1), required_rc: raw.required_rc_percent ?? null,
    mdd_source_test_id: raw.mdd_source_test_id ?? null,
    citations: { density: CITE_FD, rc: CITE_RC },
  };

  return { fields, summary, gates, passed };
}
