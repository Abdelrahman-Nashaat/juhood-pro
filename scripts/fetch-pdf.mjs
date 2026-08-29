/**
 * ‏تنزيلُ ملفّ PDF من الإنتاج بجلسةٍ حقيقية — لأنّ المسار محميّ، و`curl` بلا كعكة
 * ‏يردّ صفحة الدخول. يُستعمل مع `pdf-to-png.mjs` للنظر في الوثيقة بالعين.
 *
 *   node scripts/fetch-pdf.mjs <report-id> <out.pdf> [base]
 */
import { chromium } from "playwright";
import { LAB_TOOLING_UA } from "../src/lib/cert/scan-agents.mts";
import { statSync } from "node:fs";

const [id, out, base = "https://juhood-pro.vercel.app"] = process.argv.slice(2);
if (!id || !out) { console.error("‏الاستعمال: node scripts/fetch-pdf.mjs <report-id> <out.pdf> [base]"); process.exit(2); }

const browser = await chromium.launch();
// ‏ترويسةُ أدوات المختبر: زياراتُنا لا تُحتسب مسحًا في سجلّ العميل.
const ctx = await browser.newContext({ acceptDownloads: true, locale: "ar-SA", userAgent: `${LAB_TOOLING_UA} (pdf review)` });
const page = await ctx.newPage();
await page.goto(`${base}/login`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: /^م\. حمزة/ }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45_000 });
const [dl] = await Promise.all([
  page.waitForEvent("download", { timeout: 180_000 }),
  page.goto(`${base}/reports/${id}/export/pdf`, { waitUntil: "commit" }).catch(() => {}),
]);
await dl.saveAs(out);
console.log(`✔ ${dl.suggestedFilename()} — ${statSync(out).size} بايت → ${out}`);
await browser.close();
