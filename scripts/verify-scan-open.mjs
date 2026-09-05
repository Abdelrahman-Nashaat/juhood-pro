#!/usr/bin/env node
/**
 * ‏**بوّابةُ قبول بند ٠ — المسحُ مفتوح، والتخمينُ محدود، والبابُ الجانبيّ مغلق.**
 *
 * ‏لا يكفي أن يتغيّر الكود. ثلاثةُ ادّعاءاتٍ تُقاس هنا على قاعدةٍ حقيقية:
 *
 * ‏① **البابُ الجانبيّ مغلق فعلًا.** `verify_certificate` كانت ممنوحةً لـ`anon`، ومفتاحُه
 *    ‏منشورٌ في حزمة المتصفّح ⇒ كلُّ حمايةٍ في الخادم كانت قابلةً للالتفاف بنداءٍ مباشر.
 *    ‏ويُقاس هنا **بالمنحة نفسِها** (`has_function_privilege`) **وبنداءٍ REST حقيقيّ**
 *    ‏بمفتاح `anon` يجب أن يفشل. والاكتفاء بأحدهما ناقص: المنحةُ قد تُورَث عن `PUBLIC`،
 *    ‏والنداءُ قد يفشل لسببٍ آخر.
 *
 * ‏② **المسحُ بالرمز المطبوع بلا سقف.** مئتا عمليةٍ من نفس الدلو، كلُّها تنجح وتُعيد
 *    ‏الحمولة الكاملة. (٢٠٠ لأنّ السقف القديم كان ٦٠ — فرقمٌ دون ذلك لا يُثبت شيئًا.)
 *
 * ‏③ **العدُّ ذرّيّ.** `select count` ثمّ `insert` كان سباقًا: المتوازيات تقرأ العدد نفسَه
 *    ‏فتمرّ كلُّها. تُطلَق طلباتٌ متزامنة ويُشترط أن يساوي العدّادُ عددَها بالضبط — تحديثٌ
 *    ‏ضائعٌ واحد يُسقط الفحص.
 *
 *   node scripts/verify-scan-open.mjs
 */
import { loadEnv, assertWritableTarget } from "./_guard.mjs";
import { LAB_TOOLING_UA } from "../src/lib/cert/scan-agents.mts";

const env = loadEnv();
assertWritableTarget(env);

const API = "https://api.supabase.com/v1";
const TOKEN = env.SUPABASE_ACCESS_TOKEN;
const TARGET = env.STAGING_SUPABASE_REF;
const URL = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!TOKEN || !TARGET) {
  console.error("✗ SUPABASE_ACCESS_TOKEN أو STAGING_SUPABASE_REF غير مضبوط.");
  process.exit(2);
}

const UA = `${LAB_TOOLING_UA} (scan-open)`;
let pass = 0, fail = 0;
const check = (n, ok, d = "") => ok ? (pass++, console.log(`  ✓ ${n}`)) : (fail++, console.log(`  ✗ ${n}\n      ${d}`));

async function sql(query) {
  const res = await fetch(`${API}/projects/${TARGET}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} — ${text.slice(0, 500)}`);
  return JSON.parse(text);
}

/** ‏دلوٌ خاصّ بكل تشغيل، فلا يخلط عدَّ تشغيلٍ سابق بهذا. */
const stamp = Date.now().toString(36);
const BUCKET_SCAN = `198.51.100.${(Date.now() % 200) + 1}`;
const BUCKET_GUESS = `203.0.113.${(Date.now() % 200) + 1}`;
const BUCKET_RACE = `2001:db8:${stamp.slice(-4)}::/64`;

console.log("\n[١] البابُ الجانبيّ — المنحة والنداء المباشر");

const privs = await sql(`
  select r.rolname,
         has_function_privilege(r.rolname,
           'public.verify_certificate(text,text,text)', 'EXECUTE') as can
    from (values ('anon'),('authenticated'),('service_role')) as r(rolname);`);
const can = Object.fromEntries(privs.map((r) => [r.rolname, r.can]));
check("anon لا يملك EXECUTE", can.anon === false, JSON.stringify(can));
check("authenticated لا يملك EXECUTE", can.authenticated === false, JSON.stringify(can));
check("service_role يملك EXECUTE", can.service_role === true, JSON.stringify(can));

// ‏`PUBLIC` لا يظهر في `pg_roles`، فتُقاس منحتُه من كتالوج الصلاحيات مباشرةً.
const pub = await sql(`
  select coalesce(bool_or(a.grantee = 0), false) as public_has
    from pg_proc p, aclexplode(p.proacl) a
   where p.oid = 'public.verify_certificate(text,text,text)'::regprocedure
     and a.privilege_type = 'EXECUTE';`);
check("PUBLIC لا يملك EXECUTE", pub[0]?.public_has === false, JSON.stringify(pub));

const direct = await fetch(`${URL}/rest/v1/rpc/verify_certificate`, {
  method: "POST",
  headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json", "User-Agent": UA },
  body: JSON.stringify({ p_code: "anything", p_ip: "1.2.3.4" }),
});
const directBody = await direct.text();
check(
  "نداءُ REST المباشر بمفتاح anon يفشل",
  direct.status >= 400,
  `status=${direct.status} ${directBody.slice(0, 160)}`,
);

console.log("\n[٢] المسحُ بالرمز المطبوع — بلا سقف");

const cert = await sql(`
  select verify_token, cert_number from public.certificates
   where deleted_at is null and verify_token is not null
   order by issued_at desc limit 1;`);
const token = cert[0]?.verify_token ?? null;
const certNo = cert[0]?.cert_number ?? null;

if (!token) {
  console.log("  ! لا شهادة في staging — تُنشأ واحدة للقياس ثم تُترك (بيانات صناعية).");
}
check("وُجدت شهادةٌ للقياس", !!token, "شغّل staging:seed أوّلًا");

if (token) {
  const many = await sql(`
    do $$
    declare i int; r jsonb;
    begin
      for i in 1..200 loop
        r := public.verify_certificate('${token}', '${BUCKET_SCAN}', ${quote(UA)});
        if coalesce(r->>'found','') <> 'true' then
          raise exception 'مسحة % ردّت %', i, r::text;
        end if;
        if coalesce(r->>'rate_limited','false') = 'true' then
          raise exception 'مسحة % حُدَّت — السقف ما زال يقع على الماسح', i;
        end if;
      end loop;
    end $$;
    select public.verify_certificate('${token}', '${BUCKET_SCAN}', ${quote(UA)}) as r;`);
  const last = many.at(-1)?.r ?? {};
  check("٢٠٠ مسحةً من دلوٍ واحد كلُّها نجحت", true);
  check("والحمولة كاملة (اسم العميل موجود)", "client_name" in last, JSON.stringify(last).slice(0, 200));
  check("ولا reduced على مسار الرمز", !last.reduced, JSON.stringify(last).slice(0, 160));

  const guessRows = await sql(`
    select coalesce(sum(n),0)::int as n from public.verify_guess_counters
     where bucket = '${BUCKET_SCAN}';`);
  check("ولم يُحتسب المسحُ في عدّاد التخمين", guessRows[0]?.n === 0, JSON.stringify(guessRows));

  /*
   * ‏وكبحُ التكرار — الفحصُ الذي كان غائبًا فمرّ العيب. الشرطُ كان يقارن **الرمز**
   * ‏بعمود **رقم الشهادة**، فلا يطابق شيئًا: ٢٠١ مسحةً تكتب ٢٠١ صفًّا. والقياسُ هنا
   * ‏على السجلّ نفسِه لا على نيّة الشيفرة.
   */
  const scanRows = await sql(`
    select count(*)::int as n from public.certificate_scans
     where ip = '${BUCKET_SCAN}' and created_at > now() - interval '10 minutes';`);
  check(
    `٢٠١ مسحةً في دقائق كتبت ${scanRows[0]?.n} صفًّا لا ٢٠١ — الكبحُ يقع`,
    scanRows[0]?.n != null && scanRows[0].n <= 3,
    `rows=${scanRows[0]?.n}`,
  );
}

console.log("\n[٣] الرقمُ المتسلسل — مختصرٌ ومحدود");

if (certNo) {
  const red = await sql(`select public.verify_certificate(${quote(certNo)}, '${BUCKET_GUESS}', ${quote(UA)}) as r;`);
  const r = red[0]?.r ?? {};
  check("الرقمُ المتسلسل يُعيد حمولةً مختصرة", r.reduced === true, JSON.stringify(r).slice(0, 200));
  check("ولا يكشف اسمَ العميل", !("client_name" in r), JSON.stringify(r).slice(0, 200));
  check("ولا يكشف النتائج", !("results" in r), JSON.stringify(r).slice(0, 200));
}

const capped = await sql(`
  do $$
  declare i int; r jsonb;
  begin
    for i in 1..70 loop
      r := public.verify_certificate('JPR-CERT-NOPE-' || i::text, '${BUCKET_GUESS}', ${quote(UA)});
    end loop;
  end $$;
  select public.verify_certificate('JPR-CERT-NOPE-999', '${BUCKET_GUESS}', ${quote(UA)}) as r;`);
check("التخمينُ المتكرّر يُحدّ", capped.at(-1)?.r?.rate_limited === true, JSON.stringify(capped.at(-1)));

console.log("\n[٤] ذرّيّةُ العدّ — متوازياتٌ لا تضيع");

const N = 24;
await Promise.all(
  Array.from({ length: N }, (_, i) =>
    sql(`select public.verify_certificate('RACE-${stamp}-${i}', '${BUCKET_RACE}', ${quote(UA)});`),
  ),
);
const raced = await sql(`
  select coalesce(sum(n),0)::int as n from public.verify_guess_counters
   where bucket = ${quote(BUCKET_RACE)};`);
check(
  `${N} محاولةً متزامنة عُدَّت ${raced[0]?.n} — بلا تحديثٍ ضائع`,
  raced[0]?.n === N,
  `expected ${N}, got ${raced[0]?.n}`,
);

console.log(`\n${fail === 0 ? "✔" : "✗"} ${pass} ناجحًا · ${fail} راسبًا\n`);
process.exit(fail === 0 ? 0 : 1);

/** ‏اقتباسٌ آمن لنصٍّ داخل SQL — القيم هنا من البيئة ومن القاعدة، ويبقى الاقتباس صريحًا. */
function quote(s) {
  return `'${String(s).replace(/'/g, "''")}'`;
}
