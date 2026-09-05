#!/usr/bin/env node
/**
 * ‏تطبيقُ ملفِّ هجرةٍ واحد على هدفٍ **مذكورٍ بالاسم**.
 *
 * `staging-migrate.mjs` ‏يبني المخطَّط كاملًا ويتخطّى ما سُجِّل مطبَّقًا — وهو الصواب
 * ‏للبناء، ولا يصلح حين تُعدَّل هجرةٌ **قبل** وصولها للإنتاج (فتبقى staging على النسخة
 * ‏القديمة بلا أن يقول أحد). وهذا الأمر يسدّ تلك الفجوة، ويكون كذلك **مسارَ الإنتاج
 * ‏الواعي** الذي تفصله الخطةُ عن كلّ أتمتة.
 *
 * ‏والهدفُ لا يُخمَّن أبدًا:
 *   node scripts/apply-migration.mjs staging   supabase/migrations/0038_x.sql
 *   node scripts/apply-migration.mjs production supabase/migrations/0038_x.sql
 *
 * ‏و`production` تُكتب حرفًا. لا افتراضَ ولا اختصار.
 */
import { readFileSync } from "node:fs";
import { resolve, basename } from "node:path";
import { loadEnv } from "./_guard.mjs";

const [target, file] = process.argv.slice(2);
const env = loadEnv();
const API = "https://api.supabase.com/v1";

if (!["staging", "production"].includes(target) || !file) {
  console.error("الاستعمال: node scripts/apply-migration.mjs <staging|production> <path/to/0038_x.sql>");
  process.exit(2);
}

const ref = target === "staging" ? env.STAGING_SUPABASE_REF : env.SUPABASE_PROJECT_REF;
if (!env.SUPABASE_ACCESS_TOKEN) { console.error("✗ SUPABASE_ACCESS_TOKEN غير مضبوط."); process.exit(2); }
if (!ref) { console.error(`✗ مرجعُ ${target} غير مضبوط في البيئة — لا هدف معروف.`); process.exit(2); }
if (target === "staging" && env.SUPABASE_PROJECT_REF && ref === env.SUPABASE_PROJECT_REF) {
  console.error("✗ مرجعُ staging يساوي مرجعَ الإنتاج — أوقفت التنفيذ.");
  process.exit(2);
}

const name = basename(file);
const sqlText = readFileSync(resolve(file), "utf8");

async function run(query) {
  const res = await fetch(`${API}/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} — ${text.slice(0, 800)}`);
  return text;
}

console.log(`‏الهدف: ${target} (${ref}) · الملفّ: ${name}`);
await run(sqlText);

// ‏يُسجَّل بنفس جدول Supabase حتى لا يُعاد تطبيقُه من مسارٍ آخر ظانًّا أنه جديد.
const version = name.replace(/_.*$/, "");
await run(`create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
insert into supabase_migrations.schema_migrations(version, name)
values ('${version}', '${name.replace(/'/g, "''")}')
on conflict (version) do update set name = excluded.name;`);

console.log(`✓ طُبِّق ${name} على ${target}.`);
