/**
 * ‏تثبيت (أو إزالة) ختم الشركة في `company_settings.stamp_url`.
 *
 * ‏الختم صورة مستخرَجة من تقرير المالك المُصدَر فعلًا — أي ختمه هو، لا صورة مُصنَّعة.
 * ‏ويُخزَّن **data URI** كما يفعل رافع الإعدادات نفسه، فلا يختلف مساره عن رفعٍ يدويّ.
 *
 * ‏عمليةُ إنتاجٍ بقرارٍ واعٍ: هذا السكربت **لا** يُستدعى من أي بوّابة ولا حلقة أتمتة،
 * ‏ويأخذ المسار والفعل صراحةً من سطر الأوامر. والقاعدة السارية أن الأتمتة لا تلمس
 * ‏قاعدة الإنتاج — أمّا هذا فأمرٌ يُكتب باليد مرّةً ويُرى أثره.
 *
 *   node scripts/set-company-seal.mjs <path-to-png>   ‏← يُثبّت
 *   node scripts/set-company-seal.mjs --clear         ‏← يُزيل
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./_guard.mjs";

const STAMP_MAX_BYTES = 300 * 1024;

const env = loadEnv();
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  // ‏الاسم وحده — لا تُطبع قيمة سرّ في أمرٍ ولا تقرير ولا ملفّ.
  console.error("‏ناقص NEXT_PUBLIC_SUPABASE_URL أو SUPABASE_SERVICE_ROLE_KEY في .env.local");
  process.exit(2);
}

const arg = process.argv[2];
if (!arg) {
  console.error("‏الاستعمال: node scripts/set-company-seal.mjs <path.png> | --clear");
  process.exit(2);
}

let stamp = null;
if (arg !== "--clear") {
  const bytes = readFileSync(arg);
  if (bytes.length > STAMP_MAX_BYTES) {
    // ‏نفس حدّ الرافع في الواجهة: صورة تُضمَّن في كل صفحة تُطبع، فحجمها يُقرأ في كل طلب.
    console.error(`‏حجم الختم ${Math.round(bytes.length / 1024)}KB — الحدّ 300KB. صغّره ثم أعد المحاولة.`);
    process.exit(1);
  }
  stamp = `data:image/png;base64,${bytes.toString("base64")}`;
}

const db = createClient(url, key, { auth: { persistSession: false } });
const { error } = await db.from("company_settings").update({ stamp_url: stamp }).eq("id", true);
if (error) {
  console.error("‏تعذّر التحديث:", error.message);
  process.exit(1);
}

const { data } = await db.from("company_settings").select("stamp_url").eq("id", true).single();
const len = data?.stamp_url?.length ?? 0;
console.log(stamp ? `‏ثُبّت الختم — ${len} حرفًا في data URI.` : "‏أُزيل الختم — الحقل فارغ الآن.");
