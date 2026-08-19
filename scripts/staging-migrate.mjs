#!/usr/bin/env node
/**
 * ‏بناء مخطَّط بيئة الاختبار (staging) من الهجرات — لا من نسخة الإنتاج.
 *
 * ‏لماذا من الهجرات: استعادةُ نسخة الإنتاج تنقل قاعدةً وAuth لكنها **لا** تنقل Storage ولا
 * ‏إعدادات المشروع، فلا تصلح بيئةً يومية؛ والأهمّ أنها تنسخ بيانات عملاء حقيقيين إلى موضع
 * ‏ثانٍ بلا سبب. البناء من الهجرات يجعل staging **قابلة لإعادة البناء متى شئنا**، ويُثبت
 * ‏في الوقت نفسه أن ملفّات الهجرة في المستودع تكفي وحدها لإنتاج المخطَّط — وهي دعوى لم
 * ‏تُختبَر من قبل (الإنتاج بُني تدريجيًّا، وسجلّه لا يذكر إلا الهجرات من 0021 فصاعدًا).
 *
 * ‏الحارس هنا من نفس عائلة `_guard.mjs`: **قائمة سماح صريحة بالاسم، بلا متغيّر تجاوز**،
 * ‏ومنعٌ مطلق أن يكون الهدف هو مرجع الإنتاج مهما قيل في البيئة.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { loadEnv } from "./_guard.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = resolve(HERE, "..", "supabase", "migrations");
const API = "https://api.supabase.com/v1";

const env = loadEnv();
const TOKEN = env.SUPABASE_ACCESS_TOKEN;
const TARGET = env.STAGING_SUPABASE_REF;
const PROD = env.SUPABASE_PROJECT_REF;

if (!TOKEN) { console.error("✗ SUPABASE_ACCESS_TOKEN غير مضبوط."); process.exit(2); }
if (!TARGET) {
  console.error("✗ STAGING_SUPABASE_REF غير مضبوط — لا هدف معروف، ولا افتراض للإنتاج بقصد.");
  process.exit(2);
}
if (PROD && TARGET === PROD) {
  console.error("✗ الهدف هو مرجع الإنتاج. هذا السكربت يبني مخطَّطًا من الصفر — أوقفت التنفيذ.");
  process.exit(2);
}

async function sql(query) {
  const res = await fetch(`${API}/projects/${TARGET}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} — ${text.slice(0, 600)}`);
  try { return JSON.parse(text); } catch { return text; }
}

await sql(`create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key, name text, statements text[]
);`);

const applied = new Set(
  (await sql(`select version from supabase_migrations.schema_migrations`)).map((r) => r.version),
);

const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
let ran = 0, skipped = 0;

for (const file of files) {
  const version = file.slice(0, 4);            // 0001 … 0027
  const name = file.replace(/\.sql$/, "");
  if (applied.has(version)) { skipped++; continue; }

  const body = readFileSync(resolve(MIGRATIONS, file), "utf8");
  process.stdout.write(`  ${file} … `);
  try {
    await sql(body);
    await sql(
      `insert into supabase_migrations.schema_migrations (version, name)
       values ('${version}', '${name.replace(/'/g, "''")}')
       on conflict (version) do nothing`,
    );
    ran++;
    console.log("✓");
  } catch (e) {
    console.log("✗");
    console.error(`\n✗ توقّفت عند ${file}:\n${e.message}\n`);
    process.exit(1);
  }
}

console.log(`\n✔ الهجرات: ${ran} طُبِّقت · ${skipped} كانت مطبَّقة · ${files.length} إجمالًا.`);
