/**
 * ‏تصييرُ **كلّ ما ينتجه النظام ورقًا** صورًا — للنظر فيه بالعين لا بالمقياس.
 *
 * ‏الفرقُ عن `look.mjs`: هذه تُحاكي وسيط **الطباعة** وتلتقط عقدة الوثيقة وحدها بعرض
 * ‏A4، فتُرى الورقةُ كما تخرج من الطابعة أو كما تُحفَظ PDF — لا كما تبدو على الشاشة.
 *
 *   node scripts/look-printed.mjs <out-dir> [base]
 */
import { chromium } from "playwright";
import { LAB_TOOLING_UA } from "../src/lib/cert/scan-agents.mts";
import { mkdirSync } from "node:fs";

const [outDir, base = "https://juhood-pro.vercel.app"] = process.argv.slice(2);
if (!outDir) { console.error("‏الاستعمال: node scripts/look-printed.mjs <out-dir> [base]"); process.exit(2); }
mkdirSync(outDir, { recursive: true });

/** ‏المحطّات: [اسم الملفّ، المسار، المحدِّد الذي يُلتقط]. */
const DOCS = JSON.parse(process.env.LOOK_DOCS ?? "[]");

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1000, height: 1400 }, locale: "ar-SA",
  userAgent: `${LAB_TOOLING_UA} (printed review)`,
});
const page = await ctx.newPage();
await page.goto(`${base}/login`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: /^م\. حمزة/ }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45_000 });

for (const [name, path, sel] of DOCS) {
  try {
    await page.goto(base + path, { waitUntil: "networkidle", timeout: 60_000 });
    await page.emulateMedia({ media: "print" });
    const node = sel ? page.locator(sel).first() : page.locator("main");
    await node.waitFor({ state: "visible", timeout: 20_000 });
    await page.waitForTimeout(1200);
    await node.screenshot({ path: `${outDir}/${name}.png`, scale: "css" });
    console.log(`✔ ${name}  ${path}`);
  } catch (e) {
    console.log(`✗ ${name}  ${path} — ${String(e).split("\n")[0].slice(0, 90)}`);
  }
  await page.emulateMedia({ media: "screen" });
}
await browser.close();
