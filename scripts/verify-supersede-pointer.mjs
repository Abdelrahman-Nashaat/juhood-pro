/**
 * ‏فحص جواب معروف لـ`verify_certificate` v5 (هجرة 0028): هل تُعيد الشهادةَ التي حلّت
 * ‏محلّ المُستبدَلة، وهل تمشي السلسلة إلى آخرها؟
 *
 * ‏والسؤال الذي يُجاب هنا لا يُجاب بقراءة الكود: `superseded_by` سلسلةٌ قد تطول
 * (A→B→C)، ‏وقارئُ الورقة يحتاج **آخرها** لا تاليها. ومعها ثلاثة حدود تُختبَر صراحةً:
 *   ‏• الرمز المبهم للشهادة اللاحقة **لا** يُسرَّب (وإلّا صارت ورقةٌ قديمة مفتاحًا لسجلٍّ أحدث)؛
 *   ‏• الحمولة المختصرة (بالرقم المتسلسل) تحمل المؤشّر هي الأخرى — فهو جوابُ «ماذا أطلب بدلها»؛
 *   ‏• الشهادة السارية لا تحمل مؤشّرًا أصلًا.
 *
 * ⚠️ ‏يكتب في القاعدة (يبني سلسلةً ثم يعيد الحالة كما كانت). حارس `assertWritableTarget`
 * ‏يمنعه من الإنتاج، وبلا متغيّر تجاوز.
 *
 *   node scripts/with-staging.mjs node scripts/verify-supersede-pointer.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { loadEnv, assertWritableTarget } from "./_guard.mjs";

const env = loadEnv();
assertWritableTarget(env);

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

let failures = 0;
const check = (ok, what, got) => {
  console.log(`${ok ? "✔" : "✗"} ${what}${ok ? "" : `\n    ← ${JSON.stringify(got)}`}`);
  if (!ok) failures++;
};

const { data: certs, error } = await db
  .from("certificates")
  .select("id, cert_number, verify_token, status, superseded_by")
  .is("deleted_at", null)
  .order("issued_at", { ascending: false })
  .limit(3);

if (error) { console.error(`‏تعذّرت القراءة: ${error.message}`); process.exit(1); }
if (!certs || certs.length < 3) {
  console.error(`‏تحتاج ٣ شهادات على بيئة الاختبار لبناء سلسلة؛ الموجود ${certs?.length ?? 0}.`);
  process.exit(1);
}

const [a, b, c] = certs;
const original = certs.map((x) => ({ id: x.id, status: x.status, superseded_by: x.superseded_by }));

// ‏عنوانٌ فريد لكل نداء: دلو تحديد المعدّل يُقاس بالـIP، و«(no-ip)» دلوٌ مشترك قد يكون
// ‏ممتلئًا على بيئة الاختبار فيردّ الفحصُ `rate_limited` ويُقرأ فشلًا وهو ليس منه.
let n = 0;
const call = (code) =>
  db.rpc("verify_certificate", { p_code: code, p_ip: `203.0.113.${(n++ % 200) + 1}`, p_ua: "known-answer-test" });

try {
  // A → B → C
  await db.from("certificates").update({ status: "superseded", superseded_by: b.id }).eq("id", a.id);
  await db.from("certificates").update({ status: "superseded", superseded_by: c.id }).eq("id", b.id);
  await db.from("certificates").update({ status: "valid", superseded_by: null }).eq("id", c.id);

  const full = (await call(a.verify_token)).data;
  check(full?.found === true && full?.status === "superseded", "‏المُستبدَلة تُقرأ بحالتها", full);
  check(full?.replacement?.cert_number === c.cert_number,
    `‏السلسلة تُمشى إلى آخرها (المتوقَّع ${c.cert_number})`, full?.replacement);
  check(full?.replacement?.status === "valid", "‏حالة اللاحقة مذكورة", full?.replacement);
  check(!JSON.stringify(full).includes(c.verify_token),
    "‏الرمز المبهم للّاحقة لا يُسرَّب في الحمولة", "‏وُجد الرمز");

  const reduced = (await call(a.cert_number)).data;
  check(reduced?.reduced === true, "‏الرقم المتسلسل يبقى حمولةً مختصرة", reduced);
  check(reduced?.replacement?.cert_number === c.cert_number,
    "‏والمختصرة تحمل المؤشّر — وهو جواب «ماذا أطلب بدلها»", reduced?.replacement);
  check(reduced?.client_name === undefined && reduced?.results === undefined,
    "‏ولا تتسرّب بيانات عميل مع المؤشّر", Object.keys(reduced ?? {}));

  const valid = (await call(c.verify_token)).data;
  check(valid?.status === "valid" && (valid?.replacement ?? null) === null,
    "‏السارية بلا مؤشّر استبدال", valid?.replacement);

  // ‏حلقة: A→B و B→A. الحدّ يجب أن يوقفها بدل أن تدور.
  await db.from("certificates").update({ status: "superseded", superseded_by: a.id }).eq("id", b.id);
  const cyc = await Promise.race([
    call(a.verify_token).then(() => "returned"),
    new Promise((r) => setTimeout(() => r("hung"), 8000)),
  ]);
  check(cyc === "returned", "‏سلسلة دائرية تنتهي بالحدّ ولا تُعلِّق الدالّة", cyc);
} finally {
  for (const o of original) {
    await db.from("certificates").update({ status: o.status, superseded_by: o.superseded_by }).eq("id", o.id);
  }
  console.log("\n‏أُعيدت حالات الشهادات الثلاث كما كانت.");
}

console.log(failures === 0 ? "\n✔ ‏الفحص كاملًا." : `\n✗ ‏${failures} إخفاق.`);
process.exit(failures === 0 ? 0 : 1);
