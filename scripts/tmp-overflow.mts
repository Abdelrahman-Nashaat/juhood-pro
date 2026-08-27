import { chromium } from "playwright";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";

const BASE = "http://localhost:3200";
function envVal(file: string, name: string): string | null {
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = line.match(new RegExp("^\s*" + name + "\s*=\s*(.*)$"));
      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  } catch { /* لا ملفّ */ }
  return null;
}
const key = envVal(".env.staging", "PREVIEW_ACCESS_KEY");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
if (key) await ctx.addCookies([{ name: "jpro_preview", value: createHmac("sha256", key).update("jpro-preview-v1").digest("hex"), domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" }]);
const page = await ctx.newPage();
await page.goto(BASE + "/login");
await page.getByRole("button", { name: /^فني/ }).first().click();
await page.waitForURL(/\/(start|dashboard|requests)/, { timeout: 30000 });

for (const path of process.argv.slice(2)) {
  await page.goto(BASE + "/" + path, { waitUntil: "networkidle" });
  const r = await page.evaluate(`(() => {
    const vw = document.documentElement.clientWidth;
    const out = [];
    const all = document.querySelectorAll("body *");
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      // ‏تجاوزٌ حقيقيّ: الحافّة تتخطّى العرض ولا يقع داخل حاويةٍ تمرّر أفقيًّا بقصد.
      const over = Math.max(b.right - vw, -b.left);
      if (over <= 1) continue;
      let p = el.parentElement, skip = false;
      while (p && p !== document.body) {
        const cs = getComputedStyle(p);
        // ‏حاويةٌ تمرّر أفقيًّا بقصد، أو درجٌ مُزاحٌ خارج الشاشة بـtransform — ليسا تجاوزًا.
        if (cs.overflowX === "auto" || cs.overflowX === "scroll") { skip = true; break; }
        if (cs.visibility === "hidden" || cs.display === "none") { skip = true; break; }
        if ((cs.transform !== "none" || cs.translate !== "none") && cs.position === "fixed") { skip = true; break; }
        p = p.parentElement;
      }
      const own = getComputedStyle(el);
      if (own.visibility === "hidden" || own.display === "none") skip = true;
      if ((own.transform !== "none" || own.translate !== "none") && own.position === "fixed") skip = true;
      if (skip) continue;
      out.push({ tag: el.tagName.toLowerCase(), cls: (el.className || "").toString().slice(0, 60), over: Math.round(over), text: (el.textContent || "").trim().slice(0, 40) });
    }
    return { vw, docScroll: document.documentElement.scrollWidth, bodyOverflowX: getComputedStyle(document.body).overflowX, items: out.slice(0, 12) };
  })()`);
  console.log(path, JSON.stringify(r, null, 1));
  await page.screenshot({ path: `shot-${path}.png`, fullPage: true });
}
await browser.close();
