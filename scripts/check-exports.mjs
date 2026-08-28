/**
 * ‏**كلُّ مسار تصديرٍ يُنزَّل ويُفتَح — لا يُكتفى برمز 200.**
 *
 * ‏طلبُ المالك رقم ١٥: «تصدير PDF + Word + Excel». والمسارات ثلاثة:
 *   `/tests/{id}/export`            ⇐ إكسل الفحص المفرد
 *   `/reports/{id}/export/xlsx`     ⇐ إكسل التقرير
 *   `/reports/{id}/export/docx`     ⇐ وورد التقرير
 *
 * ‏و«200» وحدها لا تُثبت شيئًا: مسارٌ يردّ صفحةَ خطأٍ بـ200، أو ملفًّا فارغًا، أو
 * ‏مصنَّفًا لا يفتحه إكسل — كلُّها تمرّ. فيُفحَص هنا **توقيعُ الملفّ** (ZIP: `PK`)
 * ‏وحجمُه ووجودُ الأجزاء الداخلية المتوقَّعة.
 *
 *   node scripts/with-staging.mjs node scripts/check-exports.mjs
 */
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { loadEnv } from "./_guard.mjs";

const env = loadEnv();
const BASE = process.env.SHOT_BASE ?? "http://localhost:3200";
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const KEYS = ["moisture", "proctor", "sieve", "atterberg", "field_density", "cbr", "plate_load", "chemical", "spt"];

const tests = [];
for (const key of KEYS) {
  const { data } = await db
    .from("tests").select("id, test_key, raw_inputs")
    .eq("test_key", key).is("deleted_at", null)
    .order("created_at", { ascending: false }).limit(40);
  const withData = (data ?? []).find((t) => t.raw_inputs && Object.keys(t.raw_inputs).length > 0);
  if (withData) tests.push(withData);
  else console.error(`✗ ‏لا اختبار بمدخلات من نوع ${key}`);
}
const { data: reports } = await db
  .from("reports").select("id, serial").is("deleted_at", null)
  .order("created_at", { ascending: false }).limit(3);

function previewKey(file) {
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*PREVIEW_ACCESS_KEY\s*=\s*(.*)$/);
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  } catch { /* لا ملفّ */ }
  return null;
}

const browser = await chromium.launch();
const u = new URL(BASE);
const ctx = await browser.newContext();
const key = previewKey(".env.staging") ?? previewKey(".env.local");
if (key) {
  await ctx.addCookies([{
    name: "jpro_preview",
    value: createHmac("sha256", key).update("jpro-preview-v1").digest("hex"),
    domain: u.hostname, path: "/", httpOnly: true, secure: u.protocol === "https:", sameSite: "Lax",
  }]);
}
const page = await ctx.newPage();
await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
if (new URL(page.url()).pathname.startsWith("/login")) {
  await page.getByRole("button", { name: /^مدير/ }).first().click();
  await page.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 60_000 });
}

/** ‏يُنزّل المسار داخل الجلسة ويعيد وصفًا لمحتواه الفعليّ. */
async function fetchFile(path) {
  return page.evaluate(async (p) => {
    const r = await fetch(p);
    const buf = new Uint8Array(await r.arrayBuffer());
    const head = String.fromCharCode(...buf.slice(0, 4));
    // ‏أسماءُ الأجزاء داخل ZIP تظهر نصًّا في السجلّ المركزيّ — تكفي للتعرّف بلا فكّ ضغط.
    let tail = "";
    for (let i = Math.max(0, buf.length - 40_000); i < buf.length; i++) tail += String.fromCharCode(buf[i]);
    return {
      status: r.status,
      type: r.headers.get("content-type") ?? "",
      bytes: buf.length,
      isZip: head.startsWith("PK"),
      hasSheet: tail.includes("xl/worksheets") || tail.includes("xl/workbook.xml"),
      hasDoc: tail.includes("word/document.xml"),
    };
  }, path);
}

const rows = [];
for (const t of tests) rows.push({ what: `tests/${t.test_key}`, path: `/tests/${t.id}/export`, kind: "xlsx", ...(await fetchFile(`/tests/${t.id}/export`)) });
for (const r of reports ?? []) {
  rows.push({ what: `report ${r.serial}`, path: `/reports/${r.id}/export/xlsx`, kind: "xlsx", ...(await fetchFile(`/reports/${r.id}/export/xlsx`)) });
  rows.push({ what: `report ${r.serial}`, path: `/reports/${r.id}/export/docx`, kind: "docx", ...(await fetchFile(`/reports/${r.id}/export/docx`)) });
}
await browser.close();

let bad = 0;
for (const r of rows) {
  const problems = [
    r.status !== 200 ? `رمز ${r.status}` : null,
    !r.isZip ? "ليس ملفَّ ZIP (فالمصنَّف/المستند لا يُفتح)" : null,
    r.bytes < 2000 ? `حجمٌ مريب: ${r.bytes} بايت` : null,
    r.kind === "xlsx" && !r.hasSheet ? "لا ورقةَ عملٍ داخله" : null,
    r.kind === "docx" && !r.hasDoc ? "لا مستندَ Word داخله" : null,
  ].filter(Boolean);
  if (problems.length) bad++;
  console.log(`${problems.length ? "✗" : "✔"} ${r.kind} ${String(r.what).padEnd(22)} ${String(r.bytes).padStart(7)}ب  ${problems.join(" | ")}`);
}
console.log(`\n‏${rows.length} تصديرًا · ${bad} معطوبًا.`);
process.exit(bad ? 1 : 0);
