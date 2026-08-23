/**
 * ‏عملية إنتاج مقصودة: **أرشفة ثم تفريغ** سجلّ مسح الشهادات من حركة الاختبار.
 *
 * ‏**السبب:** صار السجلّ معروضًا لصاحب المختبر (`scan-log.tsx` وشريط النشاط). وفحصُ
 * ‏محتواه قبل عرضه أظهر أن الـ٥٦ صفًّا كلَّها آليّة أو من متصفّحي أنا — لا مسحةَ هاتفٍ
 * ‏واحدة: `curl/*` و`node` و`verify-test` وسلاسل فارغة ومتصفّح سطح مكتب. فعرضُها
 * ‏لم. حمزة يقول «فُتحت شهاداتك ٥٦ مرّة» وهو **رقمٌ واثقٌ كاذب** — وأسوأ من لا رقم.
 *
 * ‏والحذف هنا لا يفقد شيئًا: تُكتب كل الصفوف إلى ملفٍّ خارج git أوّلًا (فيها عناوين IP،
 * ‏فلا تدخل المستودع)، ثم يُحذف ما قبل لحظة الأرشفة وحدها — فمسحةٌ تصل أثناء التنفيذ
 * ‏لا تُمَسّ.
 *
 * ‏وأثرُه على تحديد المعدّل معدوم: الدلو ينظر إلى آخر ٢٤ ساعة فقط.
 *
 * ⚠️ **يستهدف الإنتاج بقصد.** لا يعمل بلا `--confirm`، ولا تستدعيه أتمتة.
 *
 *   node scripts/prod-purge-test-scans.mjs --confirm
 */
import { createClient } from "@supabase/supabase-js";
import { writeFileSync, mkdirSync } from "node:fs";
import { loadEnv } from "./_guard.mjs";

if (!process.argv.includes("--confirm")) {
  console.error("‏هذه عملية إنتاج. أعد التشغيل مع --confirm.");
  process.exit(2);
}

const env = loadEnv();
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { data: rows, error } = await db
  .from("certificate_scans")
  .select("*")
  .order("created_at", { ascending: true });
if (error) { console.error(`✗ ‏تعذّرت القراءة: ${error.message}`); process.exit(1); }
if (!rows?.length) { console.log("‏السجلّ فارغ أصلًا — لا عمل."); process.exit(0); }

// ‏الأرشيف خارج git: الصفوف تحمل عناوين IP.
mkdirSync("_review/comparison", { recursive: true });
const stamp = rows[rows.length - 1].created_at;
// ‏اسمٌ موسوم بالوقت: كان الاسم ثابتًا، فدهس التشغيلُ الثاني أرشيفَ الأوّل (٥٦ صفًّا).
// ‏أرشيفٌ يدهس نفسه ليس أرشيفًا — والحذف لا يكون آمنًا إلا إذا كان ما قبله محفوظًا.
const stampSafe = new Date().toISOString().replace(/[:.]/g, "-");
const file = `_review/comparison/certificate-scans-archive-${stampSafe}.json`;
writeFileSync(file, JSON.stringify({ archived_through: stamp, count: rows.length, rows }, null, 1), "utf8");
console.log(`‏أُرشف ${rows.length} صفًّا إلى ${file} (خارج git).`);

const { error: delErr, count } = await db
  .from("certificate_scans")
  .delete({ count: "exact" })
  .lte("created_at", stamp);
if (delErr) { console.error(`✗ ‏تعذّر الحذف: ${delErr.message}`); process.exit(1); }

const { count: left } = await db.from("certificate_scans").select("*", { count: "exact", head: true });
console.log(`✔ ‏حُذف ${count ?? 0} · المتبقّي ${left ?? 0}.`);
console.log("‏السجلّ يبدأ الآن نظيفًا: أول صفٍّ يظهر فيه سيكون مسحةً حقيقية.");
