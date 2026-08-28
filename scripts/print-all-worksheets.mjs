/**
 * ‏**كلُّ كشفٍ من الأنواع التسعة يُطبع ويُقاس ويُصوَّر — في أمرٍ واحد.**
 *
 * ‏لماذا: تنسيقُ الأرقام على الكشوف يمرّ كلُّه بدالّتين مشتركتين (`fmtN` و`dpFromLabel`)
 * ‏في `worksheet-kit.tsx`. فأيُّ تغييرٍ فيهما يمسّ **تسعَ ورقاتٍ** دفعةً واحدة، وقد
 * ‏غيّرتُهما ونظرتُ إلى ورقتين. «المكوّن مشترك فيُرجَّح أن يسري» ترجيحٌ لا قياس — وهو
 * ‏عينُ الخطأ الذي أبقى ٢١٧مم على ورقة ٢١٠مم شهورًا.
 *
 * ‏يُخرج لكلّ نوع: PDF بمقاس A4 · قياسَ عرض الوثيقة مقابل الورقة · صورة PNG للصفحة
 * ‏الأولى لتُنظر بالعين · وعدَّ أرقامٍ ذاتِ أكثر من ثلاث خانات عشرية (مرشَّحُ «رقمٌ نما
 * ‏خاناتٍ لم تُقَس»).
 *
 * ⚠️ ‏يقرأ من بيئة الاختبار فقط: يرفض العملَ ما لم يكن المرجعُ مذكورًا بالاسم في
 * `VERIFY_ALLOWED_SUPABASE_REFS` — فهو يحفظ وثائقَ عملاء على القرص.
 *
 *   node scripts/with-staging.mjs node scripts/print-all-worksheets.mjs
 */
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHmac } from "node:crypto";
import { loadEnv } from "./_guard.mjs";

const env = loadEnv();
const BASE = process.env.SHOT_BASE ?? "http://localhost:3200";
const OUT = process.env.SHOT_OUT ?? join("_review", "worksheets");

/*
 * ‏الحارس: هذا السكربت لا يكتب شيئًا، لكنه **يفتح وثائق عملاء** ويحفظها على القرص.
 * ‏فتشغيلُه على الإنتاج بلا قصد يُنزل بيانات عملاء حقيقيين إلى مجلّد داخل المستودع.
 */
const ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const allowed = (env.VERIFY_ALLOWED_SUPABASE_REFS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
if (!allowed.includes(ref)) {
  console.error(`‏هذا السكربت يحفظ وثائق على القرص، فلا يعمل إلا على مرجع اختبارٍ مذكور بالاسم. المرجع الحالي غير مسموح.`);
  process.exit(1);
}

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const KEYS = ["moisture", "proctor", "sieve", "atterberg", "field_density", "cbr", "plate_load", "chemical", "spt"];

/*
 * ‏أحدثُ اختبارٍ **له مدخلات** من كل نوع.
 *
 * ‏«أحدثُها» وحدها لا تكفي: طقمُ e2e يُنشئ اختباراتٍ فارغة (`raw_inputs = {}`) فتتصدّر
 * ‏الترتيب، وكشفُها يقول «تعذّر حساب النتائج» بحقّ — فيُبلِّغ السكربتُ عيبًا ليس عيبًا.
 */
const picked = [];
for (const key of KEYS) {
  const { data } = await db
    .from("tests").select("id, test_key, created_at, raw_inputs")
    .eq("test_key", key).is("deleted_at", null)
    .order("created_at", { ascending: false }).limit(40);
  const withData = (data ?? []).find((t) => t.raw_inputs && Object.keys(t.raw_inputs).length > 0);
  if (withData) picked.push(withData);
  else console.error(`‏✗ لا اختبار **بمدخلات** من نوع ${key} على هذه البيئة — شغّل سكربتَي البذر.`);
}

function previewKey(file) {
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*PREVIEW_ACCESS_KEY\s*=\s*(.*)$/);
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  } catch { /* لا ملفّ */ }
  return null;
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const u = new URL(BASE);
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1400 } });
const key = previewKey(".env.staging") ?? previewKey(".env.local");
if (key) {
  await ctx.addCookies([{
    name: "jpro_preview",
    value: createHmac("sha256", key).update("jpro-preview-v1").digest("hex"),
    domain: u.hostname, path: "/", httpOnly: true, secure: u.protocol === "https:", sameSite: "Lax",
  }]);
}
const page = await ctx.newPage();

// ‏أيُّ خطأ في الطرفية على وثيقةٍ تُطبع يُعدّ إخفاقًا: الوثيقة لا تحتمل «تحذيرًا».
const consoleErrors = new Map();
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const list = consoleErrors.get(page.url()) ?? [];
  list.push(m.text().slice(0, 200));
  consoleErrors.set(page.url(), list);
});

await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
if (new URL(page.url()).pathname.startsWith("/login")) {
  const btn = page.getByRole("button", { name: /^مدير/ }).first();
  if (!(await btn.count())) { console.error("‏لا منتقي أدوار — تعذّر الدخول."); process.exit(1); }
  await btn.click();
  await page.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 60_000 });
}

const A4_PX = 794; // 210mm @ 96dpi
const rows = [];
for (const t of picked) {
  const url = `${BASE}/tests/${t.id}/report`;
  await page.goto(url, { waitUntil: "networkidle", timeout: 60_000 });
  await page.emulateMedia({ media: "print" });

  const measured = await page.evaluate(() => {
    const doc = document.getElementById("test-report") ?? document.querySelector("[data-print-root]");
    if (!doc) return null;
    let widest = 0, culprit = "";
    for (const el of doc.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width > widest) { widest = r.width; culprit = el.tagName + "." + String(el.className).slice(0, 40); }
    }
    /*
     * ‏مرشَّحُ «رقمٍ نما خاناتٍ لم تُقَس»: أربعُ خاناتٍ عشرية فأكثر داخل الإطار
     * ‏المطبوع. أقصى ما تطبعه وحداتُنا عمدًا ثلاث (الكثافات)، فما زاد يُنظَر فيه.
     */
    const text = doc.innerText ?? "";
    const long = [...new Set((text.match(/\d+\.\d{4,}/g) ?? []))];
    // ‏«تعذّر…» في وثيقةٍ تُطبع = الكشف لا يُحسب أصلًا.
    const failed = /تعذّر حساب|تعذّر عرض/.test(text);
    return { docWidth: Math.round(doc.getBoundingClientRect().width), widest: Math.round(widest), culprit, long, failed };
  });

  const pdf = join(OUT, `${t.test_key}.pdf`);
  await page.pdf({ path: pdf, format: "A4", printBackground: true });
  const png = join(OUT, `${t.test_key}.png`);
  await page.emulateMedia({ media: "screen" });
  await page.screenshot({ path: png, fullPage: true });

  rows.push({ key: t.test_key, id: t.id, ...(measured ?? { docWidth: null }) });
}
await browser.close();

let bad = 0;
console.log("");
for (const r of rows) {
  const over = r.docWidth != null && r.docWidth > A4_PX + 1;
  const flags = [
    over ? `تجاوزَ الورقة (${r.docWidth} > ${A4_PX})` : null,
    r.failed ? "الكشف يعرض «تعذّر»" : null,
    r.long?.length ? `أرقامٌ بأربع خانات فأكثر: ${r.long.slice(0, 4).join(" · ")}` : null,
    r.docWidth == null ? "لم يُعثر على جذر الطباعة" : null,
  ].filter(Boolean);
  if (flags.length) bad++;
  console.log(`${flags.length ? "✗" : "✔"} ${r.key.padEnd(14)} عرض=${r.docWidth ?? "—"}  ${flags.join(" | ")}`);
}
for (const [url, list] of consoleErrors) console.log(`✗ أخطاء طرفية على ${url}: ${list.slice(0, 3).join(" | ")}`);

writeFileSync(join(OUT, "summary.json"), JSON.stringify({ rows, consoleErrors: [...consoleErrors] }, null, 1));
console.log(`\n‏${rows.length} كشفًا · ${bad} فيه ما يُنظَر فيه · الملفّات في ${OUT}`);
process.exit(bad || consoleErrors.size ? 1 : 0);
