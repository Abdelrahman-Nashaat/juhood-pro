/**
 * ‏الجولة الختامية — تُصيَّر **كل** وثيقة تخرج للعميل من الإنتاج، ثم تُقاس على الورق.
 *
 * ‏**لماذا وُجد وقد وُجد `verify-accreditation-print`:** ذاك يقيس على staging مع اعتمادٍ
 * ‏مُشغَّل، ويأخذ `distinct on (test_key) limit 4` — فأربعةُ تخطيطاتٍ من تسعة **لم تُقَس
 * ‏على ورقٍ قطّ**. وآخر ثلاثة عيوبٍ طباعيّة عندنا كلّها عيوب تخطيطٍ لا تظهر إلا بالنظر
 * ‏في صفحةٍ مُصيَّرة، وكلُّ إصلاحٍ منها نقل المشكلة إلى ما كان يتّكئ عليه. فالتخطيطُ
 * ‏غيرُ المقيس هو أرجحُ موضعٍ لصفحةٍ رابعةٍ فيها خمسمئة حرف.
 *
 * ‏وهو يقرأ من **الإنتاج** لا من staging: هذه هي الورقة التي تصل العميل فعلًا، وذيلُها
 * ‏أقصر من ذيل staging (حقول الاعتماد فارغة في الإنتاج). البيئتان وثيقتان مختلفتان،
 * ‏وقياسُ إحداهما ليس قياسًا للأخرى.
 *
 * ‏ولا يكتب في الإنتاج شيئًا: `page.pdf` لا ينقر زرّ طباعة، فلا سطرَ تدقيقٍ مصطنع،
 * ‏وصفحةُ كشفٍ لا تُسجَّل مسحًا.
 *
 *   node scripts/verify-final-round.mjs
 *   (‏ثم `python scripts/verify-final-round.py` لفكّ رموز الـQR وعدّ الصفحات)
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.ATTACH_BASE ?? "https://juhood-pro.vercel.app";
const OUT = process.env.FINAL_OUT ?? "_review/final-round";

/** ‏عرض ورقة A4 عند 96dpi. الحكم رقمٌ لا نظرة. */
const A4_PX = 794;

/**
 * ‏الوثائق التسع + المُجمَّعة + سجلّ الدكّ + الشهادة + ورقتا الملصقات.
 * ‏المعرّفات من الإنتاج (استُخرجت بـ`distinct on (test_key)` مع تفضيل المعتمد).
 */
const DOCS = [
  { f: "test-moisture.pdf",       p: "/tests/3752b271-a26d-4620-9e47-91dfc48c7035/report", label: "المحتوى المائي" },
  { f: "test-proctor.pdf",        p: "/tests/5b715b18-6c88-4b29-a2a1-89b3133fcc6a/report", label: "بروكتور" },
  { f: "test-sieve.pdf",          p: "/tests/22574e7b-0814-42f7-9dad-073351dd9137/report", label: "التدرّج الحبيبي" },
  { f: "test-atterberg.pdf",      p: "/tests/6fb3a19f-279f-4b32-8339-b444ddadd471/report", label: "حدود أتربرغ" },
  { f: "test-field-density.pdf",  p: "/tests/7785f43c-6a42-463a-bcd6-99fb524b8239/report", label: "الكثافة الحقلية" },
  { f: "test-cbr.pdf",            p: "/tests/93ff6388-4dc6-44df-8332-8b78a948c1d4/report", label: "CBR" },
  { f: "test-plate-load.pdf",     p: "/tests/9490b4aa-ff72-4927-8a4e-6aa1252cb7c7/report", label: "قرص التحميل" },
  { f: "test-chemical.pdf",       p: "/tests/d72d4c78-c570-4073-918e-f6ef0a840607/report", label: "التحليل الكيميائي" },
  { f: "test-spt.pdf",            p: "/tests/6d79986c-6061-4d82-ba08-e93a7bd12178/report", label: "SPT" },
  { f: "report-compiled.pdf",     p: "/reports/203f95fb-f03c-4450-bd36-6767ed69ffde",          label: "التقرير المُجمَّع" },
  { f: "compaction-log.pdf",      p: "/projects/46f3b41c-5319-4c26-9d1e-07c06743fc7d/compaction", label: "سجلّ الدكّ المجمَّع" },
  { f: "certificate.pdf",         p: "/certificates/bfe178ec-76ea-4d91-a2f6-b370a479a7ae", label: "شهادة JPR-CERT-2026-00014" },
  { f: "labels-certificates.pdf", p: "/certificates/labels?ids=bfe178ec-76ea-4d91-a2f6-b370a479a7ae,26a22fb0-51be-456e-9208-661e3db9fe5f,3e3af2fb-55c7-4a71-9106-3a02a3b2ff1d", label: "ملصقات «معتمد»" },
  { f: "labels-samples.pdf",      p: "/samples/labels?ids=45dd2fbc-6aec-467b-bea4-ea254254bc6c", label: "ملصقات العيّنات" },
  /* ‏هذه الثلاث أسقطتها **اليد**: اخترتُ المجموعة بالتصفّح لا بالإحصاء، فغابت. ثم
     ‏كشفها `grep` على **المقاس** الذي يعرّف العطب (`max-w-[820px]` · `210mm` · `@page`)
     ‏لا على المكوّن — وهو الدرس نفسه الذي كتبتُه قبلها بساعة ولم أعمل به.
     ‏وسجلّ الجسّة كان `max-w-[820px]` بلا شدٍّ: ٢١٧مم على ورقةٍ ٢١٠مم، العطب بعينه. */
  { f: "borehole-log.pdf",        p: "/boreholes/7b50ee78-b1eb-4746-92cb-50312ba2148a/log", label: "سجلّ الجسّة" },
  { f: "labels-requests.pdf",     p: "/requests/labels?ids=8fad95b1-815f-480a-b60a-06d46c958f7b", label: "ملصقات المعاملات" },
  { f: "invoice-print.pdf",       p: "/finance/invoices/15a45746-f2b9-45cb-a177-42c25f2a63c9/print", label: "الفاتورة الضريبية" },
];

mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: A4_PX, height: 1123 }, locale: "ar-SA" });
const page = await ctx.newPage();

/** ‏أخطاء المتصفّح تُجمَع: صفحةٌ تُصيَّر وتُلقي استثناءً ليست صفحةً سليمة. */
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e)));

await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
if (new URL(page.url()).pathname.startsWith("/login")) {
  const btn = page.getByRole("button", { name: /^مدير/ }).first();
  if (!(await btn.count())) { console.error("‏لا منتقي أدوار — تعذّر الدخول."); process.exit(1); }
  await btn.click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 });
}

const rows = [];
let bad = 0;

for (const doc of DOCS) {
  const before = pageErrors.length;
  await page.goto(`${BASE}${doc.p}`, { waitUntil: "networkidle", timeout: 60_000 });
  await page.emulateMedia({ media: "print" });

  /**
   * ‏القياس داخل الصفحة نفسها. `scrollWidth` يكذب تحت `body{overflow-x:hidden}` —
   * ‏فالقياس بـ`getBoundingClientRect` على كل عنصر، وهو الدرس المسجَّل.
   */
  const m = await page.evaluate(() => {
    /* ‏جذر الوثيقة يُكتشَف من القاعدة التي يحقنها `BleedToPaperEdge`: `#id { width: 210mm }`.
       ‏وكان مكتوبًا بيدٍ فجاء `null` للتقرير المُجمَّع، فقِيس `document.body` بدلًا منه —
       ‏و`body` عرضُه عرضُ النافذة دائمًا، فأبلغ «794 لا تجاوز» بينما الـQR **خارج الورقة
       ‏مقصوصًا**. أداةٌ نظيفة دعوى: هذه كانت تدّعي ما لم تقِس. */
    const root = document.querySelector("[data-print-root]");
    const rootId = root ? (root.id || "(بلا مُعرّف)") : null;
    const scope = root ?? document.body;
    let widest = 0, widestTag = "";
    for (const el of scope.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width > widest) { widest = r.width; widestTag = el.tagName + (el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : ""); }
    }
    /* ‏ما يُصرّح به الـQR — نُقارنه لاحقًا بما تفكّه الصورة فعلًا. */
    const declared = [...document.querySelectorAll("[data-verify-url]")].map((e) => e.getAttribute("data-verify-url"));
    const notFound = /السجل غير موجود|غير موجودة|404/.test(document.body.innerText || "");
    return {
      rootId,
      docWidth: Math.round((root ?? document.body).getBoundingClientRect().width),
      widest: Math.round(widest), widestTag,
      /* ‏أبناءٌ يخرجون عن حدود الجذر أفقيًّا — القصّ لا يظهر في العرض، لأن العنصر
         ‏المقصوص يبقى عرضُه عرضَه؛ الذي يتغيّر هو **موضعه**. */
      escaped: (() => {
        if (!root) return [];
        const rb = root.getBoundingClientRect();
        const out = [];
        for (const el of root.querySelectorAll("img, svg, table, pre")) {
          const b = el.getBoundingClientRect();
          if (b.width < 8) continue;
          if (b.left < rb.left - 0.5 || b.right > rb.right + 0.5) {
            out.push({ tag: el.tagName, alt: (el.getAttribute("alt") || "").slice(0, 30),
                       left: Math.round(b.left - rb.left), right: Math.round(b.right - rb.right) });
          }
        }
        return out;
      })(),
      declared, notFound,
      textLen: (document.body.innerText || "").length,
    };
  });

  await page.pdf({ path: `${OUT}/${doc.f}`, format: "A4", printBackground: true, preferCSSPageSize: true });

  const errs = pageErrors.length - before;
  const overflow = m.widest > A4_PX;
  const noRoot = !m.rootId;
  const ok = !overflow && !m.notFound && errs === 0 && !noRoot && m.escaped.length === 0;
  if (!ok) bad++;

  rows.push({ ...doc, ...m, errs, ok });
  console.log(
    `${ok ? "✔" : "✘"} ${doc.label.padEnd(24)} doc=${String(m.docWidth).padStart(4)} widest=${String(m.widest).padStart(4)}` +
    `${overflow ? ` ⚠ تجاوز (${m.widestTag})` : ""}${m.notFound ? " ⚠ سجلّ غير موجود" : ""}${errs ? ` ⚠ ${errs} خطأ متصفّح` : ""}` +
    `${noRoot ? " ⚠ لا جذر وثيقة — لم يُقَس شيء" : ""}${m.escaped.length ? ` ⚠ ${m.escaped.length} عنصرًا خارج الورقة: ${m.escaped.map((e) => `${e.tag}${e.alt ? `«${e.alt}»` : ""}${e.left < 0 ? ` ${e.left}px` : ` +${e.right}px`}`).join(" · ")}` : ""}` +
    `${m.declared.length ? ` qr→${m.declared[0].slice(0, 46)}…` : ""}`,
  );
}

writeFileSync(`${OUT}/measurements.json`, JSON.stringify({ base: BASE, a4px: A4_PX, rows }, null, 2));
await browser.close();

console.log(`\n‏${DOCS.length} وثيقة · ${bad ? `**${bad} معطوبة**` : "لا عطب"} · ${OUT}/`);
if (pageErrors.length) console.log("‏أخطاء المتصفّح:", pageErrors.slice(0, 5));
if (bad) process.exit(1);
