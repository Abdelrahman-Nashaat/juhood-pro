/**
 * ‏لقطاتُ نظرٍ للمراجعة البصرية — **ما يراه المهندس حمزة بعينه.**
 *
 * ‏كلُّ أدواتنا تقرأ DOM أو تعدّ عناصر، ولا واحدة **تنظر**. وهذه تلتقط الصفحة كاملةً
 * ‏بعرض سطح المكتب وبعرض الهاتف، لتُقرأ بالعين لا بالمقياس.
 *
 *   node scripts/look.mjs <out-dir> [width=1280] [base]
 */
import { chromium } from "playwright";
import { LAB_TOOLING_UA } from "../src/lib/cert/scan-agents.mts";
import { mkdirSync } from "node:fs";

const [outDir, widthArg, base = "https://juhood-pro.vercel.app"] = process.argv.slice(2);
if (!outDir) { console.error("‏الاستعمال: node scripts/look.mjs <out-dir> [width] [base]"); process.exit(2); }
const width = Number(widthArg) || 1280;
mkdirSync(outDir, { recursive: true });

const STOPS = [
  ["start", "/start"],
  ["dashboard", "/dashboard"],
  ["requests", "/requests"],
  ["tests", "/tests"],
  ["certificates", "/certificates"],
  ["finance", "/finance"],
  ["reports", "/reports"],
  ["equipment", "/equipment"],
];

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width, height: 900 }, locale: "ar-SA",
  userAgent: `${LAB_TOOLING_UA} (visual review)`,
});
const page = await ctx.newPage();
await page.goto(`${base}/login`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${outDir}/00-login.png`, fullPage: true });
await page.getByRole("button", { name: /^م\. حمزة/ }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45_000 });

let i = 0;
for (const [name, path] of STOPS) {
  i += 1;
  await page.goto(base + path, { waitUntil: "networkidle", timeout: 45_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${outDir}/${String(i).padStart(2, "0")}-${name}.png`, fullPage: true });
  console.log(`✔ ${path}`);
}
await browser.close();
