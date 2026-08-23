/**
 * ‏يطبع كشوف الفحوص إلى PDF بمقاس A4 عبر مسار طباعة Chrome الحقيقيّ، ثم **يقيس** هل
 * ‏خرج شيء عن حدود الورقة.
 *
 * ‏**لماذا هذه الأداة موجودة:** كل وثيقة مطبوعة كانت بعرض ٢١٧مم على ورقة ٢١٠مم منذ اليوم
 * ‏الأول، فسقط عمودان كاملان من كشف قرص التحميل. ولم يره tsc ولا eslint ولا ٤٣١ اختبارًا
 * ‏ولا كنسة الوصول — لأن **الشاشة لا تعرف حدًّا للعرض**، فالكشف عليها سليم تمامًا.
 * ‏الوسيط الذي يُحكَم فيه على الوثيقة (الورق) ليس الوسيط الذي تُطوَّر فيه (الشاشة).
 *
 * ‏والقياس هنا آليّ لا بصريّ: `page.pdf` ثم مقارنة صندوق المحتوى بصندوق الورقة. عينٌ
 * ‏تنظر إلى صورة قد لا تنتبه لعمودٍ ناقص؛ الرقم ينتبه.
 *
 *   SHOT_BASE=http://localhost:3200 node scripts/print-overflow-check.mjs id1,id2,...
 */
import { chromium } from "playwright";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHmac } from "node:crypto";

const BASE = process.env.SHOT_BASE ?? "http://localhost:3200";
const ids = (process.argv[2] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
if (!ids.length) {
  console.error("‏الاستعمال: node scripts/print-overflow-check.mjs <test-id>[,<test-id>...]");
  process.exit(2);
}

/** ‏كعكة بوّابة المعاينة — نفس اشتقاق `e2e/fixtures.ts`. القيمة لا تُطبع. */
function previewKey(file) {
  try {
    for (const line of readFileSync(file, "utf8").split(String.fromCharCode(10))) {
      const m = line.match(/^\s*PREVIEW_ACCESS_KEY\s*=\s*(.*)$/);
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  } catch { /* لا ملفّ — البوّابة قد تكون مفتوحة */ }
  return null;
}

const out = mkdtempSync(join(tmpdir(), "jpro-print-"));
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

await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
if (new URL(page.url()).pathname.startsWith("/login")) {
  const btn = page.getByRole("button", { name: /^مدير/ }).first();
  if (!(await btn.count())) { console.error("‏لا منتقي أدوار — تعذّر الدخول."); process.exit(1); }
  await btn.click();
  await page.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 60_000 });
}

const results = [];
for (const id of ids) {
  // ‏المسار والجذر قابلان للتبديل: التقرير المُجمَّع وثيقةٌ مطبوعة أخرى، وتغييرٌ فيها
  // ‏يحتاج القياس نفسه — لا الشاشةَ وحدها. `SHOT_PATH` يقبل `{id}`.
  // ‏Git-Bash يحوّل أي قيمة تبدأ بـ`/` إلى مسار ويندوز، فيصير الرابط
  // `http://localhost:3200C:/Program Files/Git/reports/…` — ‏وقعتُ فيها مرّتين.
  // ‏التطبيع هنا لا في موضع الاستدعاء: الفخّ يتكرّر ولا يُتذكَّر.
  const raw = (process.env.SHOT_PATH ?? "/tests/{id}/report").replace(/^.*?\/Git\//i, "/");
  const url = `${BASE}${(raw.startsWith("/") ? raw : `/${raw}`).replace("{id}", id)}`;
  await page.goto(url, { waitUntil: "networkidle", timeout: 60_000 });
  const key2 = await page.evaluate(() => document.title);
  await page.emulateMedia({ media: "print" });

  /*
   * ‏القياس داخل المتصفّح **قبل** التصدير: عرض الوثيقة مقابل عرض الورقة المطبوعة.
   * `scrollWidth` وحده يكذب تحت `overflow: hidden` — فيُقاس أوسع عنصر فعلًا عبر
   * `getBoundingClientRect`، وهو ما يراه المُصيِّر لا ما يعلنه العنصر عن نفسه.
   */
  const measured = await page.evaluate((root) => {
    const doc = document.getElementById(root) ?? document.querySelector("[id$=\"-report\"], [id$=\"-document\"]");
    if (!doc) return null;
    const box = doc.getBoundingClientRect();
    let widest = 0, culprit = "";
    for (const el of doc.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width > widest) { widest = r.width; culprit = el.tagName + "." + (el.className || "").toString().slice(0, 40); }
    }
    return { docWidth: Math.round(box.width), widest: Math.round(widest), culprit };
  }, process.env.SHOT_ROOT ?? "test-report");

  const file = join(out, `${id}.pdf`);
  await page.pdf({ path: file, format: "A4", printBackground: true });
  results.push({ id, title: key2, url, file, ...(measured ?? {}) });
}
await browser.close();

console.log(JSON.stringify({ out, results }, null, 1));
// ‏تبقى الملفّات: القياس رقمٌ، والنظر في الورقة يكمّله.
