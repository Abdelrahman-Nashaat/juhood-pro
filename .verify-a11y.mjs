// إعادة قياس على الإنتاج بعد النشر: الأهداف <24px، والعناصر بلا اسم.
import { chromium } from "playwright";
const BASE = "https://juhood-pro.vercel.app";
const out = (o) => console.log(JSON.stringify(o, null, 1));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ar-SA" });
const page = await ctx.newPage();
const crashes = [];
page.on("pageerror", (e) => crashes.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") crashes.push(m.text()); });

await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: /^م\. حمزة/ }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45000 });

const probe = () => page.evaluate(() => {
  const tiny = [], nameless = [];
  for (const el of document.querySelectorAll("main a, main button, main [role=button], main [role=combobox]")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    if (r.width < 24 || r.height < 24) tiny.push(`${el.tagName} «${(el.textContent || el.getAttribute("aria-label") || "?").trim().slice(0, 22)}» ${Math.round(r.width)}x${Math.round(r.height)}`);
    const name = (el.textContent || "").trim() || el.getAttribute("aria-label") || el.getAttribute("title");
    if (!name) nameless.push(String(el.className).slice(0, 40));
  }
  return { tiny: [...new Set(tiny)], nameless: [...new Set(nameless)], scrollW: document.documentElement.scrollWidth };
});

for (const p of ["/dashboard", "/tests", "/samples", "/boreholes", "/equipment", "/requests", "/clients", "/projects", "/finance", "/certificates", "/reports", "/employees", "/settings", "/audit/errors",
                 "/tests/d72d4c78-c570-4073-918e-f6ef0a840607", "/start"]) {
  await page.goto(BASE + p, { waitUntil: "networkidle" });
  const r = await probe();
  if (r.tiny.length || r.nameless.length || r.scrollW > 391) out({ page: p, ...r });
}
console.log("\nCRASHES:", crashes.length ? crashes.join(" | ") : "none");
await browser.close();
