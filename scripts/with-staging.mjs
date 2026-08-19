#!/usr/bin/env node
/**
 * ‏يُشغّل أمرًا وبيئته موجَّهة إلى **staging** لا إلى الإنتاج.
 *
 * ‏لماذا غلافٌ لا ملفّ بيئة إضافي: ترتيب Next يجعل `.env.local` يعلو على أي ملفّ آخر،
 * ‏فإضافة `.env.staging` وحدها لا تغيّر شيئًا — سيبقى الأمر مصوَّبًا إلى قاعدة الإنتاج
 * ‏وهو يظنّ نفسه في بيئة اختبار. أما ما يُوضَع في `process.env` قبل الإقلاع فيسبق ملفّات
 * ‏البيئة كلّها (`@next/env` لا يدهس متغيّرًا موجودًا)، وهذا هو الفرق بين توجيهٍ فعليّ
 * ‏وتوجيهٍ مُدَّعى.
 *
 * ‏وفيه الحارس نفسه: إن كان هدف `.env.staging` هو مرجع الإنتاج، لا يعمل — بلا متغيّر تجاوز.
 *
 *   node scripts/with-staging.mjs npx next build
 *   node scripts/with-staging.mjs npx playwright test
 */
import { readFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { loadEnv } from "./_guard.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = resolve(ROOT, ".env.staging");

if (!existsSync(FILE)) {
  console.error("✗ لا يوجد .env.staging — شغّل `npm run staging:seed` أولًا.");
  process.exit(2);
}

const staging = {};
for (const line of readFileSync(FILE, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m) staging[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
}

const refOf = (url) => (/^https?:\/\/([a-z0-9-]+)\.supabase\./i.exec(url ?? "") ?? [])[1] ?? null;
const target = refOf(staging.NEXT_PUBLIC_SUPABASE_URL);
const prod = loadEnv().SUPABASE_PROJECT_REF;

if (!target) {
  console.error("✗ .env.staging لا يذكر هدفًا مفهومًا في NEXT_PUBLIC_SUPABASE_URL.");
  process.exit(2);
}
if (prod && target === prod) {
  console.error("✗ .env.staging يشير إلى مرجع الإنتاج — أوقفت التنفيذ. لا متغيّر تجاوز بقصد.");
  process.exit(2);
}

const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error("الاستعمال: node scripts/with-staging.mjs <أمر> [وسائط…]");
  process.exit(2);
}

/*
 * ‏`E2E_STAGING` هو ما يقرؤه `playwright.config.ts` ليُقلع خادم staging على منفذه بدل
 * ‏خادم التطوير على منفذ الإنتاج المحلي — فلا تختلط البيئتان على منفذٍ واحد.
 */
const child = spawn(cmd, args, {
  stdio: "inherit",
  shell: true,
  cwd: ROOT,
  env: { ...process.env, ...staging, E2E_STAGING: "1" },
});
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 1)));
