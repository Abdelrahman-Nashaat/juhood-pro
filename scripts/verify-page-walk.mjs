/**
 * ‏يمشي **مسار الإنسان** على صفحة التحقّق العلنية بعرض جوّال حقيقيّ (390px).
 *
 * ‏هذه الصفحة هي السطح الوحيد الذي يراه مَن ليس موظّفًا في المختبر: عميلٌ استلم ورقة،
 * ‏أو مهندس بلدية يفحص تقريرًا قبل رخصة بناء. وكلّهم يمسحون الرمز **بكاميرا جوّال**،
 * ‏فالصفحة تُحكَم عند 390px لا على شاشة المطوّر.
 *
 * ‏ويمشي حالاتها الأربع لا حالتها السعيدة وحدها — لأن ثلاثًا منها هي ما يظهر عند الخطأ:
 *   ١. الرمز المبهم  → الحمولة الكاملة
 *   ٢. رقم الشهادة   → الحمولة المختصرة (وجودٌ وحالة، بلا بيانات عميل)
 *   ٣. رمز لا وجود له → «غير معتمدة»
 *   ٤. صفحة الإدخال اليدويّ
 *
 * ‏والقياس بـ`getBoundingClientRect` لا بـ`scrollWidth`: الأخير يكذب تحت
 * `overflow-x: hidden` ‏فيبلّغ سلامةً بينما المحتوى خارج الإطار فعلًا.
 *
 * ⚠️ **لا يُوجَّه إلى الإنتاج.** كل فتحة لصفحة التحقّق **تُسجَّل عملية مسح** في
 * `certificate_scans`، ‏وسجلّ الشهادة صار معروضًا لصاحب المختبر — فزيارةُ آليّة تلوّث
 * ‏عدّادًا يقرؤه إنسان. يعمل على بيئة الاختبار وحدها.
 *
 * ‏ولا يطبع رمزًا مبهمًا ولا اسم عميل: أرقامٌ ومسارات لقطاتٍ فقط.
 *
 *   node scripts/with-staging.mjs node scripts/verify-page-walk.mjs
 */
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEnv } from "./_guard.mjs";

const BASE = process.env.WALK_BASE ?? "http://localhost:3200";
const env = loadEnv();

if (/\/\/[a-z0-9-]*\.vercel\.app/i.test(BASE) || /juhood-pro/i.test(BASE)) {
  console.error("‏مرفوض: كل فتحة تُسجَّل مسحًا في سجلّ يقرؤه صاحب المختبر. بيئة الاختبار فقط.");
  process.exit(2);
}

const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { data: cert, error } = await db
  .from("certificates")
  .select("verify_token, cert_number")
  .eq("status", "valid")
  .is("deleted_at", null)
  .order("issued_at", { ascending: false })
  .limit(1)
  .maybeSingle();

if (error) { console.error(`‏تعذّرت قراءة الشهادات: ${error.message}`); process.exit(1); }
if (!cert) { console.error("‏لا شهادة سارية على بيئة الاختبار — أصدر واحدة أوّلًا."); process.exit(1); }

const STOPS = [
  { name: "landing (يدويّ)", path: "/verify" },
  { name: "token (كاملة)", path: `/verify/${cert.verify_token}` },
  { name: "cert_number (مختصرة)", path: `/verify/${encodeURIComponent(cert.cert_number)}` },
  { name: "not_found", path: "/verify/JPR-CERT-1999-99999" },
];

const out = mkdtempSync(join(tmpdir(), "jpro-verify-walk-"));
const browser = await chromium.launch();
// ‏جهاز حقيقيّ لا نافذة مصغَّرة: DPR‏=3 وشاشة لمس، كما يصل الماسح فعلًا.
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: "ar-SA",
});
const page = await ctx.newPage();

const rows = [];
for (const stop of STOPS) {
  await page.goto(`${BASE}${stop.path}`, { waitUntil: "networkidle", timeout: 60_000 });

  const m = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    let widest = 0, culprit = "", overflowing = 0;
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      // ‏الخروج من **أي** جانب: في RTL يخرج المحتوى يسارًا، وقياسُ اليمين وحده يفوّته.
      if (r.right > vw + 1 || r.left < -1) overflowing++;
      if (r.width > widest) { widest = r.width; culprit = el.tagName + "." + String(el.className || "").slice(0, 34); }
    }
    // ‏أصغر هدف لمسٍ على الصفحة — WCAG 2.5.8 يطلب 24px، وApple توصي 44.
    let minTap = Infinity;
    for (const el of document.querySelectorAll("a, button, input, select, [role=button]")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      minTap = Math.min(minTap, Math.round(Math.min(r.width, r.height)));
    }
    return {
      vw,
      widest: Math.round(widest),
      culprit,
      overflowing,
      docHeight: Math.round(document.documentElement.scrollHeight),
      minTap: Number.isFinite(minTap) ? minTap : null,
      h1: document.querySelector("h1")?.textContent?.trim().slice(0, 40) ?? null,
      chars: document.body.innerText.replace(/\s+/g, " ").trim().length,
    };
  });

  const shot = join(out, `${stop.name.replace(/[^a-z_]+/gi, "-")}.png`);
  await page.screenshot({ path: shot, fullPage: true });
  rows.push({ stop: stop.name, ...m, shot });
}
await browser.close();

for (const r of rows) {
  const bad = r.overflowing > 0 || r.widest > r.vw;
  console.log(
    `${bad ? "✗" : "✔"} ${r.stop.padEnd(22)} vw=${r.vw} widest=${r.widest} خارج=${r.overflowing} ` +
    `أصغر_لمسة=${r.minTap} ارتفاع=${r.docHeight} حروف=${r.chars}` +
    (bad ? `\n    ← ${r.culprit}` : ""),
  );
}
console.log(`\n‏اللقطات: ${out}`);
