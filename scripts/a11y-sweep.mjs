/**
 * كنسة وصول سريعة على بيئة حيّة، بعرض هاتف.
 *
 *   node scripts/a11y-sweep.mjs [https://juhood-pro.vercel.app]
 *
 * تقيس شيئين لا يكشفهما `tsc` ولا `eslint` ولا اختبار وحدة، ووجدتهما فعلًا في
 * 2026-08-15 على الإنتاج:
 *
 * ١. **أهداف اللمس دون ٢٤×٢٤** (WCAG 2.5.8). الحدّ ٢٤ لا ٤٤: الأخير إرشاد AAA
 *    وتفضيل، والأول إخفاق. وُجد منها زرّ ٢٢×٢٢ يفتح تاريخ التنفيذ — والتاريخ الغائب
 *    يمنع إصدار الشهادة — ورابط جسّة انهار عرضه إلى ٢٠px لأن الرمز التفّ في عمود ضيّق.
 *    ⚠️ استثناء «داخل جملة» في المعيار لا ينطبق على رابط وحده في سطره: لا نصّ غيره
 *    يحدّ ارتفاعه. لا تُسكِت النتيجة بهذه الحجّة.
 *
 * ٢. **عناصر تحكّم بلا اسم مقروء** (WCAG 4.1.2). كانت ٤٧ من ٥٨ منتقيًا بلا اسم،
 *    يعلنها قارئ الشاشة «combobox» فحسب — وكلّها على نماذج تُقرِّر ما يُكتب في شهادة.
 *
 * تُشغَّل بعد كل تغيير يمسّ تخطيطًا أو نموذجًا. الصمت = نظافة: لا تطبع إلا ما يخالف.
 * والمسارات أدناه هي ما يمشيه الناس فعلًا؛ زِد عليها متى ظهر مسار جديد.
 */
import { chromium } from "playwright";

const BASE = process.argv[2] ?? "https://juhood-pro.vercel.app";

const ROUTES = [
  "/dashboard", "/tests", "/samples", "/boreholes", "/equipment", "/requests",
  "/clients", "/projects", "/finance", "/certificates", "/reports", "/employees",
  "/settings", "/audit/errors", "/start",
];

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ar-SA",
});
const page = await ctx.newPage();
const crashes = [];
page.on("pageerror", (e) => crashes.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") crashes.push(m.text()); });

await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: /^م\. حمزة/ }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45_000 });

let findings = 0;
for (const route of ROUTES) {
  await page.goto(BASE + route, { waitUntil: "networkidle" });
  const r = await page.evaluate(() => {
    const tiny = [], nameless = [];
    for (const el of document.querySelectorAll("main a, main button, main [role=button], main [role=combobox]")) {
      const box = el.getBoundingClientRect();
      if (box.width === 0) continue;
      const label = (el.textContent || "").trim() || el.getAttribute("aria-label") || el.getAttribute("title");
      if (box.width < 24 || box.height < 24) {
        tiny.push(`${el.tagName} «${(label || "?").slice(0, 24)}» ${Math.round(box.width)}×${Math.round(box.height)}`);
      }
      if (!label) nameless.push(String(el.className).slice(0, 44));
    }
    return { tiny: [...new Set(tiny)], nameless: [...new Set(nameless)] };
  });
  if (r.tiny.length || r.nameless.length) {
    findings += r.tiny.length + r.nameless.length;
    console.log(`\n${route}`);
    r.tiny.forEach((t) => console.log(`  هدف صغير: ${t}`));
    r.nameless.forEach((n) => console.log(`  بلا اسم:  ${n}`));
  }
}

console.log(findings === 0 ? "\n✔ لا مخالفات في المسارات المفحوصة." : `\n✗ ${findings} مخالفة.`);
if (crashes.length) console.log("انهيارات:", [...new Set(crashes)].join(" | "));
await browser.close();
process.exit(findings === 0 && crashes.length === 0 ? 0 : 1);
