import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// تحميل .env.local بلا اعتمادية إضافية: الاختبارات تحتاج PREVIEW_ACCESS_KEY لتكوين
// كعكة المعاينة، وE2E_ALLOWED_SUPABASE_REFS لحارس الكتابة. القيم لا تُطبع أبدًا.
// (المسار عبر process.cwd() لا import.meta — Playwright يُحمّل الإعداد كـCommonJS.)
try {
  for (const line of readFileSync(resolve(process.cwd(), ".env.local"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
} catch {
  // لا .env.local (CI مثلًا) — الاختبارات الكاتبة تتخطّى نفسها بحارسها.
}

/**
 * E2E لجهود برو. الرحلات مكتوبة بالعربية لأن الواجهة عربية بالكامل — المُحدِّدات نصّية
 * مقصودة: اختبار يبحث عن «إضافة الجسّة» ينكسر إن تغيّرت الكلمة، وهذا هو المطلوب.
 *
 * ⚠️ اتجاه RTL: التطبيق `dir="rtl"`، فلا تُستخدم أوصاف مثل «الزر الأيسر» في أي مُحدِّد.
 */

/*
 * ‏بيئتان لا واحدة:
 *   • الافتراضية — خادم تطوير على 3000، **قراءة فقط** ما لم يُسمَح بالمرجع في `e2e/guard.ts`.
 *   • staging (`E2E_STAGING=1` عبر `scripts/with-staging.mjs`) — بناءُ إنتاجٍ حقيقي على
 *     ‏منفذ آخر ومجلَّد بناء آخر، مصوَّب إلى قاعدة منفصلة. هنا وحدها تعمل الرحلات الكاتبة.
 *
 * ‏والمضيف `localhost` لا `127.0.0.1`: المضيفان مختلفان في نظر المتصفّح (كعكة تُمنَح على
 * ‏أحدهما لا تُرسَل إلى الآخر) وفي نظر حارس أصول التطوير في Next. اختلافهما بين الإعداد
 * ‏والمتصفّح ينتج «أخضر على الخادم وميْت في الصفحة» — فوُحِّدا.
 */
const STAGING = process.env.E2E_STAGING === "1";
const PORT = STAGING ? 3200 : 3000;
const LOCAL = `http://localhost:${PORT}`;
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false, // الرحلات تتشارك حالة القاعدة نفسها (مشروع ← جسّة ← اختبار)
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],

  timeout: 60_000,
  expect: { timeout: 15_000 },

  use: {
    baseURL: process.env.E2E_BASE_URL ?? LOCAL,
    locale: "ar-SA",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],

  // خادم محلي إلا إذا وُجّهت الاختبارات لعنوان خارجي (معاينة Vercel مثلًا).
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // ‏staging يُختبَر على بناء إنتاج لا على خادم تطوير: الرحلات الكاتبة تمرّ على
        // ‏التصيير والتخزين المؤقّت كما يراهما المستخدم، وخادم التطوير هنا يفشل ٥٠٠ على
        // ‏صفحة التقرير أصلًا — فاختبارٌ عليه يقيس عطل الأداة لا حال المنتج.
        command: STAGING ? `npx next start -p ${PORT}` : "npm run dev",
        url: `${LOCAL}/login`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
