/**
 * ‏جدول إسناد وحدات الفحص التسع — «ما الذي يجيز لنا طباعة هذا الرقم؟»
 *
 * ‏حكم المالك القائم على المنتج كان: «هذا الإختبارات مش كويسه». والجواب عن ذلك ليس
 * ‏عدد اختبارات vitest — تلك تقيس أن الشيفرة تفعل ما كُتبت لتفعله، لا أن الصيغة صحيحة.
 * ‏الجواب هو **نموذج الثقة**: كل حقلٍ يحمل درجته ومصدره، و`Tier A` يستلزم مصدرًا أوّليًّا
 * ‏مذكورًا بالاسم، و«معتمَد» يستلزم `Tier A`. وهذا الملفّ يقرأ ذلك من السجلّ نفسه
 * ‏لا من وثيقةٍ تُكتب بيدٍ فتتعتّق.
 *
 *   npx tsx scripts/test-module-provenance.mts            # ‏جدول للقراءة
 *   npx tsx scripts/test-module-provenance.mts --json     # ‏للأدوات
 */
import { TEST_REGISTRY } from "@/lib/tests/registry";
import { trustViolations } from "@/lib/tests/trust";
import { TEST_KEY_AR, type TestKey } from "@/lib/types";
import { readdirSync, readFileSync, existsSync } from "node:fs";

/** ‏مدخلاتٌ صغيرة صالحة لكل وحدة — الغرض تشغيل `calc` لا التحقّق من رقم. */
const PROBE: Partial<Record<TestKey, unknown>> = {
  moisture: { method: "B", determinations: [{ m_c: 50, m_cws: 250, m_cs: 200 }] },
  proctor: { mold_volume_cm3: 944, mold_mass_g: 4000, points: [
    { mold_soil_mass_g: 5750, m_c: 0, m_cs: 100, m_cws: 108 },
    { mold_soil_mass_g: 5820, m_c: 0, m_cs: 100, m_cws: 110 },
    { mold_soil_mass_g: 5790, m_c: 0, m_cs: 100, m_cws: 112 }] },
  sieve: { total_mass_g: 1000, sieves: [
    { label: "No.4", opening_mm: 4.75, mass_retained_g: 300 },
    { label: "No.10", opening_mm: 2.0, mass_retained_g: 200 },
    { label: "No.40", opening_mm: 0.425, mass_retained_g: 250 },
    { label: "No.200", opening_mm: 0.075, mass_retained_g: 200 },
    { label: "Pan", opening_mm: 0, mass_retained_g: 50 }] },
  atterberg: { ll_method: "B", ll_trials: [{ blows: 27, m_c: 0, m_cs: 100, m_cws: 135.7 }],
    pl_trials: [{ m_c: 0, m_cs: 100, m_cws: 122 }, { m_c: 0, m_cs: 100, m_cws: 122 }] },
  field_density: { method: "sand_cone", sand_density_g_cm3: 1.5, cone_sand_mass_g: 500,
    sand_before_g: 2500, sand_after_g: 500, wet_soil_mass_g: 2118, w_percent: 9.1,
    mdd_ref: 1.978, required_rc_percent: 95 },
  cbr: { piston_area_mm2: 1935, points: [
    { penetration_mm: 0, load_kN: 0 }, { penetration_mm: 2.54, load_kN: 6.00361 },
    { penetration_mm: 5.08, load_kN: 8.00482 }], soaked: true },
  plate_load: { plate_shape: "circular", plate_size_m: 0.6, soil_type: "cohesionless",
    foundation_width_m: 3.0, design_pressure_kpa: 120, fs: 2.5,
    ultimate_method: "manual", q_ult_manual_kpa: 300,
    stages: [{ load_kN: 11.31, settlement_mm: 1.25 }, { load_kN: 16.96, settlement_mm: 2.0 },
             { load_kN: 33.93, settlement_mm: 5.0 }] },
  chemical: { sulfate_mode: "direct", sulfate_pct: 0.2, chloride_pct: 0.15, ph: 7.8 },
  spt: { energy_ratio_pct: 60, borehole_diameter_mm: 100, intervals: [
    { depth_from_m: 1.5, depth_to_m: 1.95, rod_length_m: 3,
      inc1: { blows: 4, pen_mm: 150 }, inc2: { blows: 6, pen_mm: 150 }, inc3: { blows: 7, pen_mm: 150 } }] },
};

/** ‏هل لهذه الوحدة اختبارُ جوابٍ معروف؟ ومن كم حالة؟ — يُقرأ من ملفّاتها لا من ذاكرتي. */
function knownAnswerTests(key: string) {
  const dir = `src/lib/tests/${key}`;
  if (!existsSync(dir)) return { files: [], cases: 0 };
  const files = readdirSync(dir).filter((f) => f.endsWith(".test.ts"));
  let cases = 0;
  for (const f of files) cases += (readFileSync(`${dir}/${f}`, "utf8").match(/^\s*it\(/gm) ?? []).length;
  return { files, cases };
}

const rows = [];
for (const [key, def] of Object.entries(TEST_REGISTRY)) {
  if (!def) continue;
  const probe = PROBE[key as TestKey];
  let result = null, err: string | null = null;
  try { result = def.calc(def.schema.parse(probe)); }
  catch (e) { err = e instanceof Error ? e.message.split("\n")[0] : String(e); }

  const fields = result?.fields ?? [];
  const A = fields.filter((f) => f.trust === "A");
  const B = fields.filter((f) => f.trust === "B");
  const certified = fields.filter((f) => f.certified);
  const citations = [...new Set(A.map((f) => f.citation).filter(Boolean))] as string[];
  const ka = knownAnswerTests(key);

  rows.push({
    key, ar: TEST_KEY_AR[key as TestKey] ?? key,
    standards: (def.standards ?? []).map((s) => s.id),
    fields: fields.length, tierA: A.length, tierB: B.length, certified: certified.length,
    citations, gates: (result?.gates ?? []).length,
    violations: result ? trustViolations(result) : ["‏تعذّر تشغيل الحساب: " + err],
    kaFiles: ka.files, kaCases: ka.cases,
    probeError: err,
  });
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  console.log("‏الوحدة".padEnd(22) + "‏المواصفة".padEnd(30) + "A/B/‏معتمَد".padEnd(14) + "‏حالات جواب معروف");
  console.log("─".repeat(96));
  for (const r of rows) {
    console.log(
      `${r.ar.padEnd(22)}${(r.standards[0] ?? "—").padEnd(30)}` +
      `${`${r.tierA}/${r.tierB}/${r.certified}`.padEnd(14)}${r.kaCases}`);
    if (r.citations.length) console.log(`   ↳ ${r.citations.join(" · ")}`);
    if (r.probeError) console.log(`   ⚠ ‏تعذّر تشغيل الحساب: ${r.probeError}`);
    if (r.violations.length) console.log(`   ✘ ${r.violations.join(" · ")}`);
  }
  const totalA = rows.reduce((n, r) => n + r.tierA, 0);
  const totalB = rows.reduce((n, r) => n + r.tierB, 0);
  const totalKA = rows.reduce((n, r) => n + r.kaCases, 0);
  const broken = rows.filter((r) => r.probeError || r.violations.length);
  console.log("─".repeat(96));
  console.log(`‏${rows.length} وحدة · ${totalA} حقل Tier A · ${totalB} حقل Tier B · ${totalKA} حالة جواب معروف`);
  if (broken.length) { console.log(`‏✘ ${broken.length} وحدة بها خلل`); process.exit(1); }
}
