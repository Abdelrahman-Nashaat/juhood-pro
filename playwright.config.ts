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
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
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
        command: "npm run dev",
        url: "http://127.0.0.1:3000/login",
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
});
