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
import { KNOWN_FIXTURES } from "../src/lib/tests/known-fixtures.ts";

const env = loadEnv() as Record<string, string>;
assertWritableTarget(env);

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

/*
 * ‏المدخلاتُ من `src/lib/tests/known-fixtures.ts` — **سجلٌّ واحد** يقرأ منه هذا
 * ‏السكربتُ وفحوصُ توافق الكشوف معًا. كانت مكتوبةً هنا وحدها، فما يُطبَع على بيئة
 * ‏الاختبار شيءٌ وما تفحصه الاختبارات شيءٌ آخر.
 */
const FIXTURES = KNOWN_FIXTURES;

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
