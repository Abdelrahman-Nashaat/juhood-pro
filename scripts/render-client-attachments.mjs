/**
 * ‏يولّد المرفقين اللذين يُعرضان على م. حمزة — من **النشرة الحيّة** لا من ذاكرة قديمة.
 *
 * ‏**لماذا وُجد:** الملفّان في `_review/comparison/` صُنعا يدويًّا في جلسةٍ سابقة، وبقيا
 * ‏بتاريخ **2026-08-22 11:33** بينما تغيّرت الوثائق المطبوعة بعدها مرارًا (تسمية تحت
 * ‏الرمز · إسقاط الرابط الخام ذي الأربعين خانة · إصلاح تشظّي ثنائيّة الاتجاه · شريط
 * ‏الترويسة). فإرسالهما كما هما يعرض على المالك **مُخرَج الأمس** ويُبطل الجولة كلَّها
 * ‏من حيث لا يُشعَر — وهو أسوأ أنواع الفشل: عملٌ صحيح لا يصل.
 *
 * ‏وصُنعُهما يدويًّا هو السبب: خطوةٌ بلا سكربت تُنسى، ثم تُعتَّق بصمت. هذا السكربت
 * ‏يجعلها أمرًا واحدًا يُعاد متى شئنا.
 *
 * ‏والسجلّان هما اللذان يقابلان ورقتَي م. حمزة الحقيقيّتين حرفًا بحرف:
 *   `JPR-S-2026-00015` ← الكثافة الحقلية (الكحيلي)
 *   `JPR-S-2026-00016` ← قرص التحميل (العمري)
 *
 * ‏ويقيس عرض ما طبعه قبل أن يعلن نجاحه: ملفٌّ خرج لا يعني ورقةً صحيحة، و**٢١٠مم = 794px**
 * ‏عند 96dpi هو الحكم. وإن خرجت ورقةٌ أعرض، يسقط السكربت بدل أن يسلّم مرفقًا معطوبًا.
 *
 * ⚠️ ‏يقرأ من الإنتاج (السجلّان حقيقيّان)، ولا يكتب فيه شيئًا: صفحة كشفٍ لا تُسجَّل مسحًا،
 * ‏والطباعة هنا عبر `page.pdf` لا بنقر زرّ الطباعة، فلا يدخل سطرُ تدقيقٍ مصطنع.
 *
 *   node scripts/render-client-attachments.mjs
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.ATTACH_BASE ?? "https://juhood-pro.vercel.app";
const OUT = "_review/comparison";

/** ‏عرض ورقة A4 عند 96dpi. الحكم رقمٌ لا نظرة. */
const A4_PX = 794;

const DOCS = [
  { file: "ours-field-density.pdf", path: "/tests/7785f43c-6a42-463a-bcd6-99fb524b8239/report", label: "الكثافة الحقلية" },
  { file: "ours-plate-load.pdf", path: "/tests/9490b4aa-ff72-4927-8a4e-6aa1252cb7c7/report", label: "قرص التحميل" },
];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: A4_PX, height: 1123 }, locale: "ar-SA" });
const page = await ctx.newPage();

await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
if (new URL(page.url()).pathname.startsWith("/login")) {
  const btn = page.getByRole("button", { name: /^مدير/ }).first();
  if (!(await btn.count())) {
    console.error("‏لا منتقي أدوار — تعذّر الدخول.");
    process.exit(1);
  }
  await btn.click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 });
}

let bad = 0;
for (const doc of DOCS) {
  await page.goto(`${BASE}${doc.path}`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.emulateMedia({ media: "print" });

  const m = await page.evaluate(() => {
    const root = document.getElementById("test-report");
    if (!root) return null;
    let widest = 0;
    for (const el of root.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width > widest) widest = r.width;
    }
    return { docWidth: Math.round(root.getBoundingClientRect().width), widest: Math.round(widest) };
  });

  await page.pdf({ path: `${OUT}/${doc.file}`, format: "A4", printBackground: true });

  const ok = m && m.docWidth === A4_PX && m.widest <= A4_PX;
  if (!ok) bad++;
  console.log(
    `${ok ? "✔" : "✗"} ${doc.label.padEnd(16)} ${doc.file}  doc=${m?.docWidth} widest=${m?.widest} (A4=${A4_PX})`,
  );
}
await browser.close();

console.log(
  bad === 0
    ? `\n‏المرفقان مولَّدان من ${BASE} ومقيسان على ٢١٠مم.`
    : `\n✗ ‏${bad} مرفقًا خرج خارج مقاس الورقة — لا يُسلَّم.`,
);
process.exit(bad === 0 ? 0 : 1);
