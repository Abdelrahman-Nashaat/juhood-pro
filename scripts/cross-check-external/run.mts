/**
 * ‏شاهدٌ مستقلٌّ على أرقامنا — لا اختبارُ وحدةٍ آخر.
 *
 * ‏«ابحث عن الأشياء التي تقوم بالاختبارات للتحقّق إذا كانت ستخرج نفس مخرجاتنا» — أمرُ
 * ‏المستخدم. واختباراتنا الـ٥٠٤ تُثبت أن الشيفرة تفعل ما كُتبت لتفعله، لا أن الصيغة
 * ‏صحيحة. هذا الملفّ يسأل سؤالًا آخر: **هل يخرج تنفيذٌ لا صلةَ له بنا بالرقم نفسه؟**
 *
 * ‏الشاهد: حزمة `geotech` على CRAN (Elmy & Kaklamanos، GPL-3) — تنفيذٌ بلغة R لأربعٍ من
 * ‏وحداتنا. تُنزَّل من CRAN وتُشغَّل **فعلًا**، ولا تُنقَل شيفرتُها إلى TypeScript: «نقلتُ
 * ‏شيفرتَهم فوافقت شيفرتي» ليست شهادة، إنما هي شهادةٌ على نقلي.
 *
 * ‏وحدودُ ما يُثبته، صريحةً:
 *  · ‏الاتّفاق **شاهدٌ لا سلطة**. لا يرقّي حقلًا من Tier B إلى Tier A — الترقية بمصدرٍ
 *    ‏أوّليّ وحده (`feedback-formula-trust-model`).
 *  · ‏الاختلاف لا يعني خطأنا. يعني موضعًا يُرجَع فيه إلى المواصفة، ويُكتب الحكم هنا.
 *  · ‏وحدتان من التسع لهما شاهدٌ أقوى أصلًا: **ورقتا المالك الصادرتان فعلًا** (الكثافة
 *    ‏الحقلية وقرص التحميل) — تنفيذان مستقلّان على بياناتٍ حقيقية، وفي إحداهما اختلافٌ
 *    ‏حُكم فيه لصالحنا (خطأ خليّة Excel في نقطة ١).
 *
 *   npx tsx scripts/cross-check-external/run.mts
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { runTestCalc } from "@/lib/tests/run";

const CACHE = "node_modules/.cache/geotech";
const PKG_URL = "https://cran.r-project.org/src/contrib/Archive/geotech/geotech_1.0.tar.gz";
const HERE = "scripts/cross-check-external";

/* ─────────────────────────── ‏تهيئة الشاهد ─────────────────────────── */

function rscript(): string | null {
  for (const p of [
    "Rscript",
    "C:/Program Files/R/R-4.6.1/bin/Rscript.exe",
    "/usr/bin/Rscript",
    "/usr/local/bin/Rscript",
  ]) {
    try { execFileSync(p, ["--version"], { stdio: "pipe" }); return p; } catch { /* التالي */ }
  }
  // ‏آخر محاولة: أحدث نسخة مثبَّتة على ويندوز.
  try {
    const dirs = execFileSync("powershell", ["-NoProfile", "-Command",
      "Get-ChildItem 'C:/Program Files/R' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name"],
      { encoding: "utf8" }).trim().split(/\r?\n/).filter(Boolean).sort().reverse();
    for (const d of dirs) {
      const p = `C:/Program Files/R/${d}/bin/Rscript.exe`;
      if (existsSync(p)) return p;
    }
  } catch { /* لا R */ }
  return null;
}

function ensurePackage(): string {
  const dir = join(CACHE, "geotech");
  if (existsSync(join(dir, "R", "SubsurfaceExploration.R"))) return dir;
  mkdirSync(CACHE, { recursive: true });
  const tgz = join(CACHE, "geotech_1.0.tar.gz");
  if (!existsSync(tgz)) {
    console.log("‏تنزيل الشاهد من CRAN…");
    execFileSync("curl", ["-sL", PKG_URL, "-o", tgz], { stdio: "inherit" });
  }
  execFileSync("tar", ["-xzf", tgz, "-C", CACHE], { stdio: "inherit" });
  if (!existsSync(join(dir, "R", "SubsurfaceExploration.R"))) throw new Error("‏الحزمة لم تُستخرج");
  return dir;
}

/* ─────────────────────────── ‏الحالات ─────────────────────────── */

/** ‏جسّة SPT: N = ضربات الزيادتين ٢ و٣؛ العمق يُختار ليعطي σ'v0 المطلوب عند وسط الفترة. */
type SptCase = { label: string; n: number; rodM: number; dbMm: number; erPct: number; liner: "with_liner" | "without_liner"; gamma: number; depthFrom: number; note?: string };

const SPT_CASES: SptCase[] = [
  // ‏مثال التوثيق في الحزمة نفسها: N60(N=11, Lr=25ft, Db=4in, E=0.50, SS=TRUE)
  { label: "‏مثال توثيق الحزمة (25ft · 4in · ER 50%)", n: 11, rodM: 7.62, dbMm: 101.6, erPct: 50, liner: "with_liner", gamma: 18, depthFrom: 7.4 },
  { label: "‏مطرقة آلية عميقة (12م · 150مم · ER 72%)", n: 20, rodM: 12, dbMm: 150, erPct: 72, liner: "with_liner", gamma: 19, depthFrom: 11.8 },
  { label: "‏آخذة بلا بطانة (5م · 200مم · ER 60%)", n: 8, rodM: 5, dbMm: 200, erPct: 60, liner: "without_liner", gamma: 17, depthFrom: 4.8 },
  { label: "‏قضبان قصيرة (3م · 100مم · ER 55%)", n: 30, rodM: 3, dbMm: 100, erPct: 55, liner: "with_liner", gamma: 18, depthFrom: 2.8 },
  // ‏حالةُ حدٍّ مقصودة: عند Lr = ٦م بالضبط يفترقان — انظر الحكم في آخر التقرير.
  { label: "‏حدُّ جدول C_R عند 6م بالضبط", n: 15, rodM: 6, dbMm: 110, erPct: 60, liner: "with_liner", gamma: 18, depthFrom: 5.8, note: "boundary" },
];

/** ‏تدرّج مثال التوثيق في الحزمة: مناخل ٣/٨″ · ٤ · ١٠ · ٢٠ · ٤٠ · ١٤٠ · ٢٠٠. */
const SIEVE_MM = [9.5, 4.75, 2.0, 0.85, 0.425, 0.106, 0.075];
const SIEVE_PASS = [95.72, 90.23, 81.49, 66.36, 50.0, 8.51, 4.82];

/** ‏حدّ السيولة: مثال التوثيق `LL(N = c(72, 37, 14), w = c(7, 15, 21))`. */
const LL_BLOWS = [72, 37, 14];
const LL_W = [7, 15, 21];
const PL_W = 12;

/* ─────────────────────────── ‏أرقامنا ─────────────────────────── */

const ours: Record<string, number | null> = {};

SPT_CASES.forEach((c, i) => {
  const raw = {
    standard: "ASTM D1586",
    energy_ratio_pct: c.erPct,
    borehole_diameter_mm: c.dbMm,
    sampler_liner: c.liner,
    unit_weight_kn_m3: c.gamma,
    intervals: [{
      depth_from_m: c.depthFrom,
      depth_to_m: c.depthFrom + 0.45,
      // ‏N = ٢ + ٣ فقط؛ الزيادة الأولى دقّةُ استقرار لا تدخل — ASTM D1586.
      inc1: { blows: 3, pen_mm: 150 },
      inc2: { blows: Math.floor(c.n / 2), pen_mm: 150 },
      inc3: { blows: c.n - Math.floor(c.n / 2), pen_mm: 150 },
      rod_length_m: c.rodM,
    }],
  };
  const r = runTestCalc("spt", raw);
  if (!r.ok) throw new Error(`SPT #${i + 1}: ${r.error}`);
  const iv = (r.result.summary as { intervals: { n_value: number; n60: number | null; n1_60: number | null; sigma_v0_eff_kpa: number | null }[] }).intervals[0];
  ours[`spt.n.${i + 1}`] = iv.n_value;
  ours[`spt.n60.${i + 1}`] = iv.n60;
  ours[`spt.n160.${i + 1}`] = iv.n1_60;
  ours[`spt.sigma.${i + 1}`] = iv.sigma_v0_eff_kpa;
});

{
  // ‏مُدخلنا كتلٌ محتجزة لا نسبٌ مارّة: نحوّل بمجموعٍ ١٠٠٠ جم.
  const TOTAL = 1000;
  const sieves: { label: string; opening_mm: number; mass_retained_g: number }[] = [];
  let prev = 100;
  SIEVE_MM.forEach((mm, i) => {
    sieves.push({ label: String(mm), opening_mm: mm, mass_retained_g: ((prev - SIEVE_PASS[i]) / 100) * TOTAL });
    prev = SIEVE_PASS[i];
  });
  sieves.push({ label: "Pan", opening_mm: 0, mass_retained_g: (prev / 100) * TOTAL });
  const r = runTestCalc("sieve", { mode: "soil", total_mass_g: TOTAL, sieves });
  if (!r.ok) throw new Error(`Sieve: ${r.error}`);
  const s = r.result.summary as { d10: number | null; d30: number | null; d60: number | null; cu: number | null; cc: number | null };
  ours["sieve.d10"] = s.d10; ours["sieve.d30"] = s.d30; ours["sieve.d60"] = s.d60;
  ours["sieve.cu"] = s.cu; ours["sieve.cc"] = s.cc;
}

{
  // ‏w = (m_cws − m_cs)/(m_cs − m_c)×100؛ بـm_c=0 وm_cs=100 تصير m_cws = 100 + w.
  const raw = {
    ll_method: "A" as const,
    ll_trials: LL_BLOWS.map((b, i) => ({ blows: b, m_c: 0, m_cs: 100, m_cws: 100 + LL_W[i] })),
    pl_trials: [{ m_c: 0, m_cs: 100, m_cws: 100 + PL_W }],
  };
  const r = runTestCalc("atterberg", raw);
  if (!r.ok) throw new Error(`Atterberg: ${r.error}`);
  const s = r.result.summary as { ll: number | null; pl: number | null; pi: number | string | null };
  ours["att.ll"] = s.ll;
  ours["att.pi"] = typeof s.pi === "number" ? s.pi : null;
}

/* ─────────────────────────── ‏أرقامهم ─────────────────────────── */

const R = rscript();
if (!R) {
  console.error("‏R غير مثبَّت — الشاهد لا يُشغَّل. ثبّته: winget install --id RProject.R -e");
  process.exit(2);
}
const pkgDir = ensurePackage();

const casesFile = join(CACHE, "cases.txt");
const outFile = join(CACHE, "theirs.txt");
rmSync(outFile, { force: true });
writeFileSync(casesFile, [
  `spt.N=${SPT_CASES.map((c) => c.n).join(",")}`,
  `spt.Lr_m=${SPT_CASES.map((c) => c.rodM).join(",")}`,
  `spt.Db_mm=${SPT_CASES.map((c) => c.dbMm).join(",")}`,
  `spt.E=${SPT_CASES.map((c) => c.erPct / 100).join(",")}`,
  `spt.SS=${SPT_CASES.map((c) => (c.liner === "with_liner" ? 1 : 0)).join(",")}`,
  // ‏σ نفسه لكليهما: هذا يعزل **الصيغة** عن حساب الإجهاد، وهما سؤالان مختلفان.
  `spt.sigma_kPa=${SPT_CASES.map((_, i) => ours[`spt.sigma.${i + 1}`] ?? 0).join(",")}`,
  `sieve.size_mm=${SIEVE_MM.join(",")}`,
  `sieve.percent=${SIEVE_PASS.join(",")}`,
  `att.blows=${LL_BLOWS.join(",")}`,
  `att.w=${LL_W.join(",")}`,
  `att.pl=${PL_W}`,
  "",
].join("\n"), "utf8");

execFileSync(R, [join(HERE, "witness.R"), pkgDir, casesFile, outFile], { stdio: "inherit" });

const theirs: Record<string, number> = {};
for (const line of readFileSync(outFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([^=]+)=(.+)$/);
  if (m) theirs[m[1].trim()] = Number(m[2].trim());
}

/* ─────────────────────────── ‏الحكم ─────────────────────────── */

type Row = { what: string; ours: number | null; theirs: number | null; tol: number; why?: string };
const rows: Row[] = [];

SPT_CASES.forEach((c, i) => {
  const k = i + 1;
  rows.push({
    what: `N60 — ${c.label}`, ours: ours[`spt.n60.${k}`], theirs: theirs[`spt.n60.${k}`] ?? null,
    // ‏نقرّب N60 إلى خانةٍ واحدة عند الطباعة؛ التفاوت نصفُ خانة.
    tol: 0.05,
    why: c.note === "boundary"
      ? "‏عند طول قضبانٍ يساوي حدَّ الجدول بالضبط يفترق التنفيذان — انظر الحاشية"
      : undefined,
  });
  if (ours[`spt.n160.${k}`] != null) {
    /*
     * ‏تفاوتٌ ‎0.15 لا ‎0.05 — **محسوبٌ لا موسَّع لأمرّر النتيجة**:
     * ‏نحن نقرّب `n60` إلى خانة (±0.05) و`C_N` إلى ثلاث (±0.0005) **قبل** الضرب، ثم
     * ‏نقرّب الناتج (±0.05)؛ والحزمة تضرب بدقّةٍ كاملة. فأقصى فرقٍ ينشأ من التقريب وحده:
     *   0.05·C_N + n60·0.0005 + 0.05  ≈  0.05(1.4) + 21(0.0005) + 0.05  ≈  0.13
     * ‏فـ0.15 يغطّي سلسلة التقريب ولا يغطّي اختلافَ صيغة: خطأُ صيغةٍ هنا يقفز بالوحدات
     * ‏(حالةُ حدّ C_R أدناه تُظهر 0.74) لا بالأعشار.
     */
    rows.push({
      what: `(N1)60 — ${c.label}`, ours: ours[`spt.n160.${k}`], theirs: theirs[`spt.n160.${k}`] ?? null, tol: 0.15,
      why: c.note === "boundary" ? "‏أثرُ اختلاف C_R أعلاه — انظر الحاشية ①" : undefined,
    });
  }
});

rows.push(
  { what: "D10 (مم) — ‏تدرّج مثال الحزمة", ours: ours["sieve.d10"], theirs: theirs["sieve.d10"] ?? null, tol: 0.0005 },
  { what: "D30 (مم)", ours: ours["sieve.d30"], theirs: theirs["sieve.d30"] ?? null, tol: 0.0005 },
  { what: "D60 (مم)", ours: ours["sieve.d60"], theirs: theirs["sieve.d60"] ?? null, tol: 0.0005 },
  { what: "Cu = D60/D10", ours: ours["sieve.cu"], theirs: theirs["sieve.cu"] ?? null, tol: 0.05 },
  { what: "Cc = D30²/(D10·D60)", ours: ours["sieve.cc"], theirs: theirs["sieve.cc"] ?? null, tol: 0.05 },
  // ‏D4318 §12 يوجب تقريب LL إلى عددٍ صحيح؛ الحزمة تردّه غير مقرَّب. التفاوت نصفُ وحدة.
  { what: "LL — ‏خطّ السيولة عند ٢٥ ضربة", ours: ours["att.ll"], theirs: theirs["att.ll"] ?? null, tol: 0.5, why: "‏نقرّب إلى عددٍ صحيح — D4318 §12؛ الحزمة لا تقرّب" },
  { what: "PI = LL − PL", ours: ours["att.pi"], theirs: theirs["att.pi"] ?? null, tol: 0.5, why: "‏نفس سبب LL" },
);

const fmt = (v: number | null) => (v == null ? "—" : (Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")));
let agree = 0, differ = 0, missing = 0;

console.log(`\n${"═".repeat(96)}`);
console.log("‏شاهدٌ مستقلّ — حزمة geotech (CRAN · R) مقابل محرّكنا");
console.log(`${"═".repeat(96)}`);
console.log(`  ${"‏الكمّية".padEnd(46)} ${"‏نحن".padStart(12)} ${"‏هم".padStart(12)}   ‏الحكم`);
console.log(`  ${"─".repeat(92)}`);
for (const r of rows) {
  let verdict: string;
  if (r.ours == null || r.theirs == null || Number.isNaN(r.theirs)) { verdict = "⚠ ‏لم يُحسب"; missing++; }
  else if (Math.abs(r.ours - r.theirs) <= r.tol) { verdict = "✔ ‏متّفقان"; agree++; }
  else { verdict = `✘ ‏فرق ${(r.ours - r.theirs).toFixed(3)}`; differ++; }
  console.log(`  ${r.what.padEnd(46)} ${fmt(r.ours).padStart(12)} ${fmt(r.theirs).padStart(12)}   ${verdict}`);
  if (r.why) console.log(`  ${"".padEnd(46)} ${"".padStart(26)}   ↳ ${r.why}`);
}

console.log(`\n  ‏${agree} متّفقة · ${differ} مختلفة · ${missing} لم تُحسب\n`);
console.log("‏الحواشي — مواضع الاختلاف وحكمُها:");
console.log("  ①  C_R ‏عند حدود الجدول: جدول Youd et al. (2001) NCEER يعطي **نطاقات** (٣–٤م: 0.75 ·");
console.log("     ٤–٦م: 0.85 · ٦–١٠م: 0.95 · >١٠م: 1.0). نحن نطبّق النطاقات كما نُشرت؛ والحزمة");
console.log("     ‏تُدخل قيمًا وسيطة عند الحدّ بالضبط (٤م←0.80 · ٦م←0.90 · ١٠م←0.975). تنعيمٌ");
console.log("     ‏معقول، لكنّه **اجتهاد المؤلّف لا نصُّ الجدول** ⇒ نبقى على المنشور.");
console.log("  ②  C_N ‏غير مسقوف عندهم؛ ونحن نسقفه عند 1.7 — وهو ما توصي به Youd et al. (2001).");
console.log("     ‏يظهر الفرق عند الإجهاد المنخفض (σ'v0 < ٣٥ kPa) وحده، وسقفُنا هو الأحفظ.");
console.log("  ③  ‏الاتّفاق هنا **لا يرقّي** N60 و(N1)60 من Tier B: التصحيحات ليست في ASTM D1586،");
console.log("     ‏والترقية بمصدرٍ أوّليّ لا بشاهد. (`feedback-formula-trust-model`)\n");

if (differ > 0) {
  const unexplained = rows.filter((r) => r.ours != null && r.theirs != null && Math.abs(r.ours - r.theirs) > r.tol && !r.why);
  if (unexplained.length) {
    console.error(`✘ ‏${unexplained.length} اختلافًا **بلا حكمٍ مكتوب** — يُحقَّق قبل أي ادّعاء اتّفاق:`);
    for (const r of unexplained) console.error(`   · ${r.what}: ${fmt(r.ours)} مقابل ${fmt(r.theirs)}`);
    process.exit(1);
  }
}
if (missing > 0) process.exit(1);
