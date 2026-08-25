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
// ‏لا يُحمَّل `.env.local` هنا إطلاقًا: اعتمادات الإنتاج لا مكان لها في مشيةٍ على بيئة
// ‏اختبار، وتحميلُها هو ما جعل الأداة تخلط قاعدتين. حذفُ السطر يمنع عودتَه سهوًا.

if (/\/\/[a-z0-9-]*\.vercel\.app/i.test(BASE) || /juhood-pro/i.test(BASE)) {
  console.error("‏مرفوض: كل فتحة تُسجَّل مسحًا في سجلّ يقرؤه صاحب المختبر. بيئة الاختبار فقط.");
  process.exit(2);
}

/*
 * ‏**بيئةٌ واحدة لا بيئتان.** كان هذا العميل يُبنى من `.env.local` أي **قاعدة الإنتاج**،
 * ‏بينما `WALK_BASE` يتصفّح خادم بيئة الاختبار. فالمعرّفات تأتي من قاعدةٍ والصفحاتُ من
 * ‏أخرى، وثلاثُ محطّات كانت تُصيّر «السجل غير موجود» وتُبلَّغ **نظيفة**: عرضٌ 390،
 * ‏خارج الإطار 0، لا تحذير. علامةٌ خضراء على صفحةِ ٤٠٤.
 *
 * ‏وهو نفس فخّ «الصمت ليس تغطية»: المقياس يقيس ما وجده، ولا يسأل هل وجد الصفحة أصلًا.
 */
const senv = loadEnv(".env.staging");
if (!senv.NEXT_PUBLIC_SUPABASE_URL || !senv.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("‏.env.staging ناقص — المشية تقرأ من قاعدة بيئة الاختبار لا الإنتاج.");
  process.exit(2);
}
const db = createClient(senv.NEXT_PUBLIC_SUPABASE_URL, senv.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { data: cert, error } = await db
  .from("certificates")
  .select("id, verify_token, cert_number")
  .eq("status", "valid")
  .is("deleted_at", null)
  .order("issued_at", { ascending: false })
  .limit(1)
  .maybeSingle();

if (error) { console.error(`‏تعذّرت قراءة الشهادات: ${error.message}`); process.exit(1); }
if (!cert) { console.error("‏لا شهادة سارية على بيئة الاختبار — أصدر واحدة أوّلًا."); process.exit(1); }

/*
 * ‏محطّة الشهادة الملغاة: الحالة الوحيدة التي **يُقصَد بها أن يقول الرمز لا**.
 * ‏كانت المشية تقيس العرض وطول النصّ وحدهما، فصفحةٌ ملغاة تقول «معتمدة» تمرّ خضراء
 * ‏ما دامت داخل الإطار. وعميلٌ يمسح شهادةً مسحوبة فيرى غير «ملغاة» هو **العطب الذي
 * ‏وُجدت هذه الميزة كلّها لمنعه**. فصار لكل محطّة عبارةٌ تُشترط وأخرى تُمنَع.
 */
const { data: revoked } = await db
  .from("certificates").select("cert_number, verify_token")
  .eq("status", "revoked").is("deleted_at", null).limit(1).maybeSingle();

const STOPS = [
  { name: "landing (يدويّ)", path: "/verify", must: [/التحقّق|التحقق/] },
  { name: "token (كاملة)", path: `/verify/${cert.verify_token}`,
    must: [/معتمدة|صحيحة|سارية/, new RegExp(cert.cert_number.replace(/[-]/g, "\-"))],
    mustNot: [/ملغاة|غير موجودة/] },
  { name: "cert_number (مختصرة)", path: `/verify/${encodeURIComponent(cert.cert_number)}`,
    must: [/معتمدة|صحيحة|سارية/], mustNot: [/ملغاة|غير موجودة/] },
  ...(revoked ? [{ name: "revoked (ملغاة)", path: `/verify/${revoked.verify_token}`,
    must: [/ملغاة/], mustNot: [/^(?!.*ملغاة).*معتمدة وأصلية/s] }] : []),
  { name: "not_found", path: "/verify/JPR-CERT-1999-99999",
    must: [/غير موجودة|غير معتمدة|لا توجد/], mustNot: [/معتمدة وأصلية/] },
];
if (!revoked) console.log("‏⚠ لا شهادة ملغاة على بيئة الاختبار — محطّة «ملغاة» لم تُمشَ.");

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
    const bodyText = (document.body.innerText || "").replace(/[‎‏]/g, "");
    /*
     * ‏عنصرٌ داخل حاويةٍ تقصّ أو تُمرّر أفقيًّا **ليس خروجًا**: هي تصميم مقصود (جدولٌ
     * ‏يُمرَّر بإصبع، ودرجٌ جانبيّ يقف خارج الشاشة حتى يُفتح). عدُّها خروجًا يجعل الأداة
     * ‏تصيح ذئبًا فيتعلّم قارئُها تجاهلها — وهو أسوأ من ألّا تقيس. أوّل تشغيل أعطى
     * ‏١٤٤ «خارجًا» على قائمة الشهادات، وكلّها جدولٌ داخل `overflow-x-auto`.
     */
    const clipped = (el) => {
      // ‏`body` **لا** يُعدّ حاويةً قاصّة: التطبيق يضع عليه `overflow-x: hidden`، فإدخاله
      // ‏في السلسلة يجعل كل عنصرٍ «مقصوصًا» فيُصفّى الجميع ويُبلَّغ صفرٌ نظيف — وهو
      // ‏أسوأ من الصياح الذي أُصلح. وما يخرج عن الإطار تحت قصٍّ على `body` هو العطب
      // ‏نفسه الذي لا يراه `scrollWidth`، لا استثناءً منه.
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        // ‏ورقة الملصقات **هي** A4 بتعريفها (794px @96dpi): معاينةُ طباعةٍ لا تخطيطُ شاشة.
        // ‏قياسُها بمسطرة الجوّال يشكو من أنّ الورقة ليست هاتفًا. وقد تحقّقتُ أن الثلاث
        // ‏(عيّنات · شهادات · معاملات) تسلك السلوك نفسه، فليست انحدارًا في واحدة.
        if (p.classList?.contains("label-sheet")) return true;
        const ox = getComputedStyle(p).overflowX;
        if (ox === "auto" || ox === "scroll" || ox === "hidden") return true;
      }
      return false;
    };
    let widest = 0, culprit = "", overflowing = 0;
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (clipped(el)) continue;
      // ‏الخروج من **أي** جانب: في RTL يخرج المحتوى يسارًا، وقياسُ اليمين وحده يفوّته.
      /*
       * ‏العنصر الواقع **كلّه** خارج الشاشة (درجٌ جانبيّ مُزاح بـ`translate`) ليس
       * ‏خروجًا بل إخفاءٌ مقصود. العطبُ هو ما **يتخطّى الحافّة وهو ظاهر**: نصفه
       * ‏يُقرأ ونصفه مقطوع. فالشرط تجاوزٌ مع بقاء جزءٍ داخل الإطار.
       */
      const straddlesEnd = r.right > vw + 1 && r.left < vw;
      const straddlesStart = r.left < -1 && r.right > 0;
      if (straddlesEnd || straddlesStart) overflowing++;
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
      isSheet: !!document.querySelector(".label-sheet"),
      vw,
      widest: Math.round(widest),
      culprit,
      overflowing,
      docHeight: Math.round(document.documentElement.scrollHeight),
      minTap: Number.isFinite(minTap) ? minTap : null,
      h1: document.querySelector("h1")?.textContent?.trim().slice(0, 40) ?? null,
      chars: document.body.innerText.replace(/\s+/g, " ").trim().length,
      bodyText,
    };
  });

  /* ‏الحكم على **المعنى** لا الهندسة: عبارةٌ تُشترط وأخرى تُمنَع. */
  const missing = (stop.must ?? []).filter((re) => !re.test(m.bodyText)).map(String);
  const forbidden = (stop.mustNot ?? []).filter((re) => re.test(m.bodyText)).map(String);

  const shot = join(out, `${String(rows.length + 1).padStart(2, "0")}-${stop.name.replace(/[^a-z_]+/gi, "-") || "stop"}.png`);
  await page.screenshot({ path: shot, fullPage: true });
  rows.push({ stop: stop.name, ...m, bodyText: undefined, missing, forbidden, shot });
}
// ── ‏الوجه الآخر: ما يراه **المختبر** عن الرمز، وعلى نفس عرض الجوّال ──
// ‏الاعتماد يقع من الهاتف، ولوحةُ سجلّ المسح تُقرأ حيث يُقرأ كل شيء آخر.
const staff = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "ar-SA",
});
const sp = await staff.newPage();
await sp.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
if (new URL(sp.url()).pathname.startsWith("/login")) {
  const btn = sp.getByRole("button", { name: /^مدير/ }).first();
  if (await btn.count()) {
    await btn.click();
    await sp.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 60_000 }).catch(() => {});
  }
}

const certId = cert.id ?? (await db.from("certificates").select("id").eq("status", "valid")
  .order("issued_at", { ascending: false }).limit(1).maybeSingle()).data?.id;
// ‏معاملة حقيقية لورقة الملصقات الجديدة — ورقةٌ بلا اختيار تُصيّر حالتها الفارغة وحدها.
const reqId = (await db.from("service_requests").select("id").not("serial", "is", null)
  .order("received_date", { ascending: false }).limit(1).maybeSingle()).data?.id;

const projId = (await db.from("projects").select("id").is("deleted_at", null)
  .order("created_at", { ascending: false }).limit(1).maybeSingle()).data?.id;

for (const stop of [
  { name: "staff: قائمة الشهادات", path: "/certificates" },
  ...(certId ? [{ name: "staff: سجلّ المسح", path: `/certificates/${certId}` }] : []),
  ...(reqId ? [{ name: "staff: المعاملة", path: `/requests/${reqId}` }] : []),
  ...(reqId ? [{ name: "staff: ملصق المعاملة", path: `/requests/labels?ids=${reqId}` }] : []),
  // ‏سطحان جديدان: صفحةُ إدخال الترخيص والاعتماد (وفيها معاينةٌ عرضُها 794px بقصد)،
  // ‏وسجلُّ الدكّ المجمَّع. سطحٌ لا يُمشى عليه لا يُعرف حاله على جهازٍ محمول.
  { name: "staff: الترخيص والاعتماد", path: "/settings/accreditation" },
  ...(projId ? [{ name: "staff: سجلّ الدكّ", path: `/projects/${projId}/compaction` }] : []),
]) {
  await sp.goto(`${BASE}${stop.path}`, { waitUntil: "networkidle", timeout: 60_000 });
  const m = await sp.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const clipped = (el) => {
      // ‏`body` **لا** يُعدّ حاويةً قاصّة: التطبيق يضع عليه `overflow-x: hidden`، فإدخاله
      // ‏في السلسلة يجعل كل عنصرٍ «مقصوصًا» فيُصفّى الجميع ويُبلَّغ صفرٌ نظيف — وهو
      // ‏أسوأ من الصياح الذي أُصلح. وما يخرج عن الإطار تحت قصٍّ على `body` هو العطب
      // ‏نفسه الذي لا يراه `scrollWidth`، لا استثناءً منه.
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        // ‏ورقة الملصقات **هي** A4 بتعريفها (794px @96dpi): معاينةُ طباعةٍ لا تخطيطُ شاشة.
        // ‏قياسُها بمسطرة الجوّال يشكو من أنّ الورقة ليست هاتفًا. وقد تحقّقتُ أن الثلاث
        // ‏(عيّنات · شهادات · معاملات) تسلك السلوك نفسه، فليست انحدارًا في واحدة.
        if (p.classList?.contains("label-sheet")) return true;
        const ox = getComputedStyle(p).overflowX;
        if (ox === "auto" || ox === "scroll" || ox === "hidden") return true;
      }
      return false;
    };
    let widest = 0, culprit = "", overflowing = 0;
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (clipped(el)) continue;
      const straddlesEnd = r.right > vw + 1 && r.left < vw;
      const straddlesStart = r.left < -1 && r.right > 0;
      if (straddlesEnd || straddlesStart) overflowing++;
      if (r.width > widest) { widest = r.width; culprit = el.tagName + "." + String(el.className || "").slice(0, 34); }
    }
    const log = [...document.querySelectorAll("summary, h2")].find((h) => h.textContent?.includes("سجلّ التحقّق"));
    return {
      isSheet: !!document.querySelector(".label-sheet"),
      vw, widest: Math.round(widest), culprit, overflowing,
      docHeight: Math.round(document.documentElement.scrollHeight),
      minTap: null,
      // ‏كم بعُد سجلّ المسح عن أعلى الصفحة: لوحةٌ تحت وثيقة A4 كاملة قد لا تُرى أبدًا.
      h1: log ? `سجلّ المسح على بُعد ${Math.round(log.getBoundingClientRect().top + window.scrollY)}px` : "لا سجلّ مسح",
      chars: document.body.innerText.replace(/\s+/g, " ").trim().length,
      // ‏محطّةٌ صيّرت «غير موجود» ليست محطّة: قياسُها صحيحٌ على صفحةٍ خطأ.
      missing: /السجل غير موجود|الصفحة غير موجودة|404/.test(document.body.innerText),
    };
  });
  if (m.missing) {
    console.error(`✗ ‏«${stop.name}» صيّرت صفحة «غير موجود» — لم تُقَس المحطّة المقصودة.`);
    process.exitCode = 1;
  }
  const shot = join(out, `${String(rows.length + 1).padStart(2, "0")}-${stop.name.replace(/[^a-z_]+/gi, "-") || "stop"}.png`);
  await sp.screenshot({ path: shot, fullPage: true });
  rows.push({ stop: stop.name, ...m, shot });
}

/*
 * ‏**إثبات أن الكاشف ما يزال يكشف.** مرّ هذا المقياس بحالتين خاطئتين في جلسة واحدة:
 * ‏صاح ذئبًا (١٤٤ «خروجًا» كلّها جدولٌ يُمرَّر بإصبع)، ثم سكت سكوتًا تامًّا (صفرٌ نظيف
 * ‏على كل شيء، لأن `body` عليه `overflow-x: hidden` فصُفِّي الجميع). والثانية أخطر:
 * ‏تُقرأ نجاحًا. فلا يُوثَق بستّ علامات خضراء قبل أن يُحقَن عطبٌ معلوم ويُرى أنه التُقط.
 */
const probe = await sp.evaluate(() => {
  const vw = document.documentElement.clientWidth;
  const bomb = document.createElement("div");
  bomb.style.cssText = "width:700px;height:24px;background:red";
  document.body.appendChild(bomb);
  const clipped = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === "auto" || ox === "scroll" || ox === "hidden") return true;
    }
    return false;
  };
  let caught = 0;
  for (const el of document.body.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    if ((r.width === 0 && r.height === 0) || clipped(el)) continue;
    if ((r.right > vw + 1 && r.left < vw) || (r.left < -1 && r.right > 0)) caught++;
  }
  bomb.remove();
  return caught;
});

await browser.close();

for (const r of rows) {
  /*
   * ‏ورقة الملصقات **A4 بتعريفها** (794px @96dpi): معاينةُ طباعةٍ لا تخطيطُ شاشة.
   * ‏وقياسها بمسطرة الجوّال يشكو من أنّ الورقة ليست هاتفًا — والثلاث (عيّنات ·
   * ‏شهادات · معاملات) تسلك السلوك نفسه. تُقاس بـ`print-overflow-check` لا هنا.
   */
  const geo = !r.isSheet && (r.overflowing > 0 || r.widest > r.vw);
  /* ‏والحكمُ على **المعنى** أيضًا: صفحةٌ ملغاة تقول «معتمدة» تمرّ خضراء بالهندسة وحدها. */
  const words = (r.missing?.length ?? 0) > 0 || (r.forbidden?.length ?? 0) > 0;
  const bad = geo || words;
  if (bad) process.exitCode = 1;
  console.log(
    `${bad ? "✗" : r.isSheet ? "▣" : "✔"} ${r.stop.padEnd(22)} vw=${r.vw} widest=${r.widest} خارج=${r.overflowing} ` +
    `أصغر_لمسة=${r.minTap} ارتفاع=${r.docHeight} حروف=${r.chars}` +
    (r.h1 ? ` · ${r.h1}` : "") +
    (geo ? `\n    ← ${r.culprit}` : "") +
    (r.missing?.length ? `\n    ← ‏عبارةٌ مشترطة غائبة: ${r.missing.join(" · ")}` : "") +
    (r.forbidden?.length ? `\n    ← ‏عبارةٌ ممنوعة حاضرة: ${r.forbidden.join(" · ")}` : ""),
  );
}
console.log("");
console.log(
  probe > 0
    ? "‏✔ الكاشف حيّ: عنصرٌ عرضه 700px حُقن على 390px فالتُقط."
    : "‏✗ **الكاشف أعمى**: حُقن عنصر 700px ولم يُلتقط — العلامات الخضراء أعلاه بلا قيمة.",
);
if (probe === 0) process.exitCode = 1;
console.log(`\n‏اللقطات: ${out}`);
