/**
 * ‏**نظرٌ في جدول الحسابات — وتشغيلٌ له كما يشتغل عليه إنسان.**
 *
 * ‏لا يكفي أن تمرّ الاختبارات: الجدولُ سطحٌ تفاعليّ، وعطبُه يظهر في **الاستعمال** لا في
 * ‏الشجرة. فهذه تفتح فحصًا حقيقيًّا على الإنتاج، وتُصوّر بعرض سطح المكتب وبعرض الهاتف،
 * ‏ثمّ **تضغط الأسهم وتلصق كتلةً** وتُصوّر الأثر — فيُقرأ بالعين لا بالعدّ.
 *
 *   node scripts/look-sheet.mjs <out-dir> [base]
 */
import { chromium } from "playwright";
import { LAB_TOOLING_UA } from "../src/lib/cert/scan-agents.mts";
import { mkdirSync } from "node:fs";

const [outDir, base = "https://juhood-pro.vercel.app"] = process.argv.slice(2);
if (!outDir) { console.error("‏الاستعمال: node scripts/look-sheet.mjs <out-dir> [base]"); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 }, locale: "ar-SA",
  userAgent: `${LAB_TOOLING_UA} (sheet review)`,
  permissions: ["clipboard-read", "clipboard-write"],
});
const page = await ctx.newPage();

await page.goto(`${base}/login`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: /^م\. حمزة/ }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45_000 });

// ‏أوّلُ فحصٍ فيه ورقةُ حسابات — تُجرَّب الفحوصُ بالترتيب حتى تُوجد بطاقةُ الورقة.
await page.goto(`${base}/tests`, { waitUntil: "networkidle" });
const links = await page.locator('a[href^="/tests/"]').evaluateAll((els) =>
  [...new Set(els.map((e) => e.getAttribute("href")).filter((h) => /^\/tests\/[0-9a-f-]{36}$/.test(h ?? "")))],
);
if (!links.length) { console.error("✗ لا فحوص في القائمة."); process.exit(1); }

/*
 * ‏**ورقةٌ بعمودَي بياناتٍ فأكثر** — وليست أيَّ ورقة. أوّلُ تشغيلٍ فتح ورقةَ التحليل
 * ‏الكيميائي وفيها **عمودٌ واحد**، فطبع القياسُ «السهمُ الأيسر لا يحرّك الخليّة» وظننتُه
 * ‏عطبًا — وهو الصوابُ بعينه: لا عمودَ يُنتقل إليه. أداةٌ تقيس على حالةٍ لا تُظهر ما
 * ‏تدّعي قياسَه **تكذب في الاتّجاهين**: تُبلّغ عطبًا غير قائم، وتُخفي عطبًا قائمًا.
 */
let found = null;
for (const href of links.slice(0, 16)) {
  await page.goto(base + href, { waitUntil: "networkidle", timeout: 45_000 });
  if (!(await page.getByText("ورقة الحسابات — معادلات حيّة").count())) continue;
  const cols = await page.locator("table").filter({ hasText: "البيان" }).first()
    .locator("thead tr").last().locator("th").count();
  const dataCols = cols - 4; // ‏رقمُ الصفّ + البيان + Item + الوحدة
  console.log(`  · ${href} — أعمدةُ بيانات: ${dataCols}`);
  if (dataCols >= 2) { found = href; break; }
  if (!found) found = href; // ‏احتياطٌ إن لم تُوجد ورقةٌ عريضة
}
if (!found) { console.error("✗ لم يُوجد فحصٌ بورقة حسابات."); process.exit(1); }
await page.goto(base + found, { waitUntil: "networkidle", timeout: 45_000 });
console.log(`‏الفحص: ${found}`);

const sheet = page.locator("table").filter({ hasText: "البيان" }).first();
await sheet.scrollIntoViewIfNeeded();
await page.waitForTimeout(400);

const shot = async (name) => {
  await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: true });
  console.log(`  · ${name}.png`);
};

await shot("01-desktop");

/* ── ‏الملاحة: نقرةٌ ثمّ أسهم — ويُقرأ مربّعُ العنوان بعد كلّ خطوة ────────────── */
const firstInput = sheet.locator("input").first();
await firstInput.click();
const addrBox = page.getByLabel("عنوان الخليّة المحدَّدة");
const before = (await addrBox.textContent())?.trim();
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(150);
const afterDown = (await addrBox.textContent())?.trim();
await page.keyboard.press("ArrowLeft");
await page.waitForTimeout(150);
const afterLeft = (await addrBox.textContent())?.trim();
console.log(`‏العنوان: ${before} → (سهم لأسفل) ${afterDown} → (سهم لليسار) ${afterLeft}`);
await shot("02-navigated");

/* ── ‏اللصق: كتلةٌ من عمودين على خلايا القياس ──────────────────────────────── */
await firstInput.click();
await page.evaluate(async () => {
  await navigator.clipboard.writeText("1111\t2222\n3333\t4444");
});
await page.keyboard.press("Control+V");
await page.waitForTimeout(500);
const note = await page.locator('[role="status"]').first().textContent().catch(() => null);
console.log(`‏رسالةُ اللصق: ${note?.trim() ?? "—"}`);
await shot("03-pasted");

/* ── ٣٩٠px ─────────────────────────────────────────────────────────────────── */
await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: "networkidle" });
await page.getByText("ورقة الحسابات — معادلات حيّة").scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await shot("04-390");

/*
 * ‏وقياسُ الفيض **بالعرض الذي ضبطتُه** لا بما يقوله المحاكي: `isMobile` يوسّع المنفذ
 * ‏ليسع المحتوى فيطبع صفرًا كاذبًا. والجدولُ يمرّر داخل حاويته بقصد — فالمقياسُ على
 * ‏الصفحة لا على الجدول.
 */
const overflow = await page.evaluate(() => ({
  doc: document.documentElement.scrollWidth,
  body: document.body.scrollWidth,
}));
console.log(`‏عرضُ الصفحة على ٣٩٠: body=${overflow.body} · doc=${overflow.doc}`);
if (overflow.body > 390 || overflow.doc > 390) console.log("  ✗ فيضٌ أفقيّ — الصفحة تنزلق كلُّها");
else console.log("  ✓ لا فيض");

await browser.close();
