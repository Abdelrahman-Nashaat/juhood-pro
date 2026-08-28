/**
 * ‏يزرع اختبارًا واحدًا **من كل نوع** على بيئة الاختبار، بمدخلاتٍ مأخوذة من فحوص
 * ‏«الجواب المعروف» نفسها (ملفّات `.golden.test.ts` تحت `src/lib/tests`) — لا أرقامٍ مخترعة.
 *
 * ‏**لماذا:** إصلاحُ عرض الورقة (٢١٧مم على ورقة ٢١٠مم) قِيس على كشفين فقط، لأنهما
 * ‏الوحيدان اللذان لهما سجلٌّ معتمد. والسبعة الباقية لم تُطبع قطّ — لا على ورق ولا في
 * ‏PDF. وقولُ «المكوّن مشترك فيُرجَّح أن يسري» ترجيحٌ لا قياس. هذا السكربت يجعل الأنواع
 * ‏التسعة قابلةً للطباعة فتُقاس كلّها.
 *
 * ‏والمدخلات من فحوص الجواب المعروف بقصد: إن انكسر الحساب فالكسر في الحساب لا في
 * ‏بياناتٍ ألّفتُها، وإن ظهرت قيمة غريبة على الورقة عُرف أصلها.
 *
 * ⚠️ ‏يكتب في القاعدة. يمرّ بحارس `assertWritableTarget` فلا يعمل إلا على مرجع staging
 * ‏مذكور بالاسم في `VERIFY_ALLOWED_SUPABASE_REFS` — ولا يوجد متغيّر تجاوز بقصد.
 *
 *   node scripts/with-staging.mjs npx tsx scripts/staging-seed-all-test-types.mts
 */
import { createClient } from "@supabase/supabase-js";
import { loadEnv, assertWritableTarget } from "./_guard.mjs";
import { runTestCalc } from "../src/lib/tests/run.ts";

const env = loadEnv() as Record<string, string>;
assertWritableTarget(env);

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

/** ‏قياسات حقيقية من فحوص الجواب المعروف — مرجع كلٍّ مذكور بجانبه. */
const w = (pct: number) => ({ m_c: 0, m_cs: 100, m_cws: 100 + pct });

const FIXTURES = {
  // ASTM D2216 — الجواب المعروف w = 33%
  moisture: { standard: "ASTM D2216", raw: { method: "B", determinations: [{ container_id: "M-1", m_c: 20, m_cs: 170, m_cws: 220 }] } },

  // WAQTC — ρt=2.038, ρd=1.831 عند w=11.3%، وذروة المنحنى 13.2%/1.880
  proctor: {
    standard: "ASTM D698 (A)",
    raw: {
      // ‏وزن القالب الفارغ **حقيقيّ لا صفر**: المخطّط يرفض الصفر بقصد (يُحسب القالب
      // ‏تربةً فترتفع الكثافة). وكان صفرًا هنا، فالفحص المزروع يخرج على الكشف
      // ‏«تعذّر حساب النتائج» — وقال السكربت «✔ proctor» رغم ذلك.
      method: "ASTM D698 (A)", mold_volume_cm3: 946, mold_mass_g: 4250, gs: 2.7,
      layers: 3, blows: 25, hammer_mass_kg: 2.495, drop_m: 0.3048, saturation_lines: [1.0],
      points: [9, 11, 13.2, 15, 17].map((x) => {
        const rd = 1.88 - 0.005 * (x - 13.2) ** 2;
        return { mold_soil_mass_g: 4250 + Math.round(rd * (1 + x / 100) * 946), m_c: 0, m_cs: 100, m_cws: 100 + x };
      }),
    },
  },

  // Memphis worked example — المارّ من 0.075مم = 3.89%
  sieve: {
    standard: "ASTM D6913",
    raw: {
      mode: "soil", total_mass_g: 617,
      sieves: [
        { label: "No.4", opening_mm: 4.75, mass_retained_g: 28 },
        { label: "No.10", opening_mm: 2.0, mass_retained_g: 42 },
        { label: "No.20", opening_mm: 0.85, mass_retained_g: 48 },
        { label: "No.40", opening_mm: 0.425, mass_retained_g: 128 },
        { label: "No.60", opening_mm: 0.25, mass_retained_g: 221 },
        { label: "No.100", opening_mm: 0.15, mass_retained_g: 86 },
        { label: "No.200", opening_mm: 0.075, mass_retained_g: 40 },
        { label: "Pan", opening_mm: 0, mass_retained_g: 24 },
      ],
    },
  },

  // ASTM D4318 — خطّ السيولة متعدّد النقاط: LL=35 · PL=22 · PI=13
  atterberg: {
    standard: "ASTM D4318",
    raw: {
      ll_method: "A",
      ll_trials: [{ blows: 15, ...w(39.0) }, { blows: 25, ...w(35.38) }, { blows: 35, ...w(33.0) }],
      pl_trials: [w(22), w(22)],
    },
  },

  // ASTM D1883 — CBR‏(0.1in)=45.0% · CBR‏(0.2in)=40.0% · الانتفاخ 2.00%
  cbr: {
    standard: "ASTM D1883",
    raw: {
      piston_area_mm2: 1935, zero_offset_mm: 0,
      points: [
        { penetration_mm: 0, load_kN: 0 },
        { penetration_mm: 1.27, load_kN: 3.4 },
        { penetration_mm: 2.54, load_kN: 6.00361 },
        { penetration_mm: 3.81, load_kN: 7.2 },
        { penetration_mm: 5.08, load_kN: 8.00482 },
      ],
      soaked: true, swell_change_mm: 2.33, specimen_height_mm: 116.43,
    },
  },

  // ‏إدخال مباشر (Tier A) لا الحساب التلقائي — الكبريتات 0.20% ⇒ فئة S2
  chemical: {
    standard: "ASTM C1580 / D4972 / D2974",
    raw: { sulfate_mode: "direct", sulfate_pct: 0.2, chloride_pct: 0.15, ph: 7.8, organic_pct: 3 },
  },

  // ASTM D1586 — N=16 عند العمق 1.5م
  spt: {
    standard: "ASTM D1586",
    raw: {
      intervals: [
        { depth_from_m: 1.5, inc1: { blows: 4, pen_mm: 150 }, inc2: { blows: 7, pen_mm: 150 }, inc3: { blows: 9, pen_mm: 150 } },
        { depth_from_m: 3.0, inc1: { blows: 6, pen_mm: 150 }, inc2: { blows: 11, pen_mm: 150 }, inc3: { blows: 14, pen_mm: 150 } },
      ],
    },
  },
};

const { data: sample } = await db.from("samples").select("id, project_id").is("deleted_at", null).limit(1).single();
// ‏`created_by` غير قابل للفراغ — يُنسَب الزرع إلى موظّف قائم على بيئة الاختبار، لا إلى مجهول.
const { data: actor } = await db.from("employees").select("id").eq("is_active", true).limit(1).single();
if (!actor) { console.error("‏لا موظّف نشط على بيئة الاختبار."); process.exit(1); }
if (!sample) {
  console.error("‏لا عيّنة على بيئة الاختبار — شغّل `npm run staging:seed` أوّلًا.");
  process.exit(1);
}

/*
 * ‏**يُحسب الفحص قبل أن يُكتب.**
 *
 * ‏كان السكربت يكتب المدخلات ويطبع «✔» بلا أن يمرّ بالحساب مرّة. فبقي فحصُ بروكتور
 * ‏مزروعًا بوزن قالبٍ فارغٍ = صفر — والمخطّط يرفضه بقصد — وكشفُه يفتح على «تعذّر
 * ‏حساب النتائج من المدخلات المحفوظة»، والسكربت يقول ✔. رُئي بفتح الكشف لا بقراءة
 * ‏السجلّ. علامةٌ خضراء لا تلمس ما تدّعيه ليست تغطية.
 */
let made = 0;
let refused = 0;
for (const [key, f] of Object.entries(FIXTURES)) {
  const run = runTestCalc(key, f.raw);
  if (!run.ok) {
    console.error(`✗ ${key}: ‏المدخلات لا تُحسب — ${run.error}. لم يُكتب شيء.`);
    refused++;
    continue;
  }
  const { data, error } = await db
    .from("tests")
    .insert({
      sample_id: sample.id,
      created_by: actor.id,
      test_key: key,
      standard: f.standard,
      raw_inputs: f.raw,
      computed: {},
      // ‏`performed_date` واقعة قياس لا تُختلق: هذه بيانات بيئة اختبار، والتاريخ يوم الزرع.
      performed_date: new Date().toISOString().slice(0, 10),
      status: "completed",
    })
    .select("id")
    .single();
  if (error) console.error(`✗ ${key}: ${error.message}`);
  else { console.log(`✔ ${key} → ${data.id}`); made++; }
}
console.log(`\n‏زُرع ${made} من ${Object.keys(FIXTURES).length}.`);

if (refused) {
  console.error(`‏ورُفض ${refused} لأن مدخلاتها لا تُحسب — أصلِح القوالب قبل الاعتماد على البيئة.`);
  process.exit(1);
}
