/**
 * ‏صورةُ المقارنة: ورقةُ المالك الأصلية بجانب ورقتنا — من **النشرة الحيّة**.
 *
 * ‏**لماذا وُجدت:** الصورتان في `_review/comparison/*.png` صُنعتا يدويًّا في جلسةٍ
 * ‏سابقة، فبقيتا بتاريخ 2026-08-22 بينما تغيّرت وثائقنا بعدهما مرارًا. وخطوةٌ بلا سكربت
 * ‏تُنسى ثم تُعتَّق بصمت، فتُرسَل للمالك **صورةُ الأمس** ويُبطل العملُ كلُّه من حيث لا
 * ‏يُشعَر. هذا يجعلها أمرًا واحدًا يُعاد متى شئنا.
 *
 * ‏والتسميات تُكتب في **متصفّح** لا في مكتبة PDF: تشكيلُ العربية يحتاج مُشكِّلًا،
 * ‏وإدراجُ نصٍّ عربيّ بخطٍّ مُضمَّن في PDF يخرج حروفًا منفصلة — وهو عيبٌ يراه المالك
 * ‏قبل أن يقرأ الورقة. المتصفّح يُشكّل، فيُستعمل هو.
 *
 * ‏وتُقارَن **الصفحة الأولى بالأولى**: هي التي أُعيد بناؤها على تخطيط ورقته حرفيًّا،
 * ‏وما بعدها إضافةُ المعيار لا نظيرَ لها عنده.
 *
 *   node scripts/render-comparison-images.mjs
 */
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OUT = "_review/comparison";
const PAIRS = [
  {
    out: "side-by-side-field-density.png",
    theirs: "_spec_source/real_reports/2026-07-13_field-density_3rd-layer_alkuhaili.pdf",
    ours: `${OUT}/ours-field-density.pdf`,
    titleAr: "الكثافة الحقلية بالمخروط الرملي — ASTM D1556",
  },
  {
    out: "side-by-side-plate-load.png",
    theirs: "_spec_source/real_reports/2026-07-13_plate-load_JHDPRO-26-7-004_alamri.pdf",
    ours: `${OUT}/ours-plate-load.pdf`,
    titleAr: "قرص التحميل — ASTM D1196",
  },
];

const tmp = mkdtempSync(join(tmpdir(), "jpro-cmp-"));

/** ‏تنقيط الصفحة الأولى من كل ملفّ عبر PyMuPDF — أسرع من فتح PDF في المتصفّح وأدقّ. */
function pageOnePng(pdf, tag) {
  const png = join(tmp, `${tag}.png`);
  execFileSync("python", ["-c", `import fitz,sys; fitz.open(sys.argv[1])[0].get_pixmap(dpi=150).save(sys.argv[2])`, pdf, png]);
  return `data:image/png;base64,${readFileSync(png).toString("base64")}`;
}

const browser = await chromium.launch();
const page = await (await browser.newContext({ deviceScaleFactor: 2, locale: "ar-SA" })).newPage();

let made = 0;
for (const p of PAIRS) {
  for (const f of [p.theirs, p.ours]) {
    if (!existsSync(f)) { console.error(`✗ ‏ملفٌّ مفقود: ${f}`); process.exit(1); }
  }
  const theirs = pageOnePng(p.theirs, "theirs");
  const ours = pageOnePng(p.ours, "ours");

  await page.setViewportSize({ width: 1700, height: 1240 });
  await page.setContent(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8">
  <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700&display=swap" rel="stylesheet">
  <style>
    *{box-sizing:border-box;margin:0}
    body{font-family:Tajawal,system-ui,sans-serif;background:#fff;padding:26px 30px}
    h1{font-size:21px;color:#01122C;font-weight:700;text-align:center;margin-bottom:4px}
    .sub{text-align:center;color:#6b7280;font-size:13px;margin-bottom:18px}
    .row{display:flex;gap:26px;align-items:flex-start;justify-content:center}
    .col{flex:1;max-width:760px}
    .cap{display:flex;align-items:center;gap:9px;margin-bottom:9px}
    .dot{width:11px;height:11px;border-radius:50%}
    .t .dot{background:#6b7280}.o .dot{background:#C9A24B}
    .cap b{font-size:15px;color:#01122C}
    .cap span{font-size:12px;color:#6b7280}
    img{width:100%;display:block;border:1px solid #e5e7eb;border-radius:6px}
    .foot{margin-top:16px;text-align:center;font-size:12px;color:#6b7280}
  </style></head><body>
    <h1>${p.titleAr}</h1>
    <div class="sub">الصفحة الأولى — نفس التخطيط ونفس ترتيب الصفوف</div>
    <div class="row">
      <div class="col o"><div class="cap"><span class="dot"></span><b>من نظام جهود برو</b><span>— مولَّدة آليًّا من بيانات الفحص</span></div><img src="${ours}" alt="ورقتنا"></div>
      <div class="col t"><div class="cap"><span class="dot"></span><b>ورقتكم الأصلية</b><span>— الصادرة بتاريخ 13/07/2026</span></div><img src="${theirs}" alt="ورقتكم"></div>
    </div>
    <div class="foot">جودة نختبرها.. وثقة نبني عليها · شركة جهود برو المحدودة</div>
  </body></html>`, { waitUntil: "networkidle" });

  await page.waitForTimeout(600); // ‏مهلةُ الخطّ: لقطةٌ قبل تحميله تخرج بخطٍّ احتياطيّ.
  const el = await page.$("body");
  await el.screenshot({ path: `${OUT}/${p.out}` });
  made++;
  console.log(`✔ ${p.out}`);
}
await browser.close();
console.log(`\n‏${made} صورة مقارنة مولَّدة من ${OUT}/ours-*.pdf الحالية.`);
