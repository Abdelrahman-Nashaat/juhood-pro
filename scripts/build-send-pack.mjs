/**
 * ‏حزمةُ ما يُرسَل لم. حمزة — **تُبنى من الإنتاج في كلّ مرّة، ولا تُرسَل نسخةٌ قديمة.**
 *
 * ‏تسعةُ ملفّات تغطّي طلباته الثلاثة بالصيغ التي يفتحها فعلًا:
 * ‏صورتا مقارنة (ورقتُه بجانب ورقتنا) · كشفان PDF · تقريرُ المحرّك PDF · ورقةُ ملصقات
 * «معتمد» PDF · ‏قالبُ بيانات الحقل XLSX · كشفٌ XLSX بمعادلات حيّة · تقريرٌ DOCX.
 *
 *   node scripts/build-send-pack.mjs [out-dir=_review/send]
 *
 * ‏(صورتا المقارنة والكشفان يُولَّدان بـ`render-client-attachments` ثم
 * `render-comparison-images`؛ ‏هذه تُكمل الباقي وتجمع الكلّ في مجلّد واحد.)
 */
import { chromium } from "playwright";
import { LAB_TOOLING_UA } from "../src/lib/cert/scan-agents.mts";
import { mkdirSync, copyFileSync, existsSync, statSync } from "node:fs";
import { writeFileSync } from "node:fs";

const OUT = process.argv[2] ?? "_review/send";
const BASE = process.env.SEND_BASE ?? "https://juhood-pro.vercel.app";
const REPORT_ID = process.env.SEND_REPORT_ID ?? "203f95fb-f03c-4450-bd36-6767ed69ffde";
const TEST_ID = process.env.SEND_TEST_ID ?? "7785f43c-6a42-463a-bcd6-99fb524b8239";
const CERT_IDS = process.env.SEND_CERT_IDS ?? "bfe178ec-76ea-4d91-a2f6-b370a479a7ae,26a22fb0-51be-456e-9208-661e3db9fe5f";

mkdirSync(OUT, { recursive: true });

/** ‏ما يُولَّد بأمرٍ آخر ويُنسَخ هنا — يُقال صراحةً إن غاب، ولا يُرسَل ناقصًا بصمت. */
const PRIOR = [
  ["_review/comparison/side-by-side-field-density.png", "1-مقارنة-الكثافة-الحقلية.png"],
  ["_review/comparison/side-by-side-plate-load.png", "2-مقارنة-قرص-التحميل.png"],
  ["_review/comparison/ours-field-density.pdf", "3-كشف-الكثافة-الحقلية.pdf"],
  ["_review/comparison/ours-plate-load.pdf", "4-كشف-قرص-التحميل.pdf"],
];

let missing = 0;
for (const [src, dst] of PRIOR) {
  if (!existsSync(src)) { console.log(`✗ ناقص: ${src} — شغّل render-client-attachments ثم render-comparison-images`); missing += 1; continue; }
  copyFileSync(src, `${OUT}/${dst}`);
  console.log(`✔ ${dst} — ${statSync(`${OUT}/${dst}`).size} بايت`);
}

const browser = await chromium.launch();
const ctx = await browser.newContext({
  acceptDownloads: true, locale: "ar-SA", userAgent: `${LAB_TOOLING_UA} (send pack)`,
});
const page = await ctx.newPage();
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: /^م\. حمزة/ }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45_000 });

/** ‏تنزيلٌ من نقطة تصدير. */
async function download(path, name) {
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 180_000 }),
    page.goto(BASE + path, { waitUntil: "commit" }).catch(() => {}),
  ]);
  await dl.saveAs(`${OUT}/${name}`);
  console.log(`✔ ${name} — ${statSync(`${OUT}/${name}`).size} بايت`);
}

/** ‏طباعةُ صفحةٍ إلى PDF بمقاس `@page` نفسِه (ورقةُ الملصقات لا نقطةَ تصديرٍ لها). */
async function printToPdf(path, name) {
  await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 60_000 });
  await page.waitForTimeout(1_200);
  const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true, format: "a4" });
  writeFileSync(`${OUT}/${name}`, pdf);
  console.log(`✔ ${name} — ${pdf.length} بايت`);
}

await download(`/reports/${REPORT_ID}/export/pdf`, "5-تقرير-المحرّك.pdf");
await printToPdf(`/certificates/labels?ids=${CERT_IDS}`, "6-ملصقات-معتمد.pdf");
await download("/api/templates/field-data", "7-قالب-بيانات-الحقل.xlsx");
await download(`/tests/${TEST_ID}/export`, "8-كشف-بمعادلات-حيّة.xlsx");
await download(`/reports/${REPORT_ID}/export/docx`, "9-تقرير-وورد.docx");

await browser.close();
console.log(missing ? `\n⚠️ ${missing} ملفًّا ناقصًا — لا تُرسل الحزمة حتى تكتمل.` : `\n✔ الحزمة كاملة في ${OUT}`);
process.exit(missing ? 1 : 0);
