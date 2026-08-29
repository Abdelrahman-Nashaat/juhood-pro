import "server-only";
import puppeteer, { type Browser } from "puppeteer-core";

/**
 * ‏**متصفّحٌ بلا واجهة، يُطبع منه الـPDF.**
 *
 * ‏م. حمزة طلب التصدير ثلاثةً: «PDF (حقيقي) + Word + Excel». وWord وExcel نقطتا تصديرٍ
 * ‏منذ زمن، أمّا الـPDF فكان زرَّ «طباعة» يفتح نافذة المتصفّح — تُخرج A4 مضبوطًا على
 * ‏سطح المكتب، لكنّها **ليست ملفًّا يُنزَّل**، ولا سبيل إليها من الهاتف ولا من رابطٍ
 * ‏يُرسَل لعميل.
 *
 * ‏**ولماذا لا نبني تخطيطًا ثانيًا للـPDF:** لأنّ الوثيقة المطبوعة عندنا مضبوطةٌ بعرقٍ —
 * ‏عرضُ ٢١٧مم على ورقةٍ ٢١٠ ظلّ شهرًا في كل مستند، ورمزُ QR مطبوعٌ لم يُقرأ. تخطيطٌ ثالث
 * ‏يعني ثالثَ مكانٍ يعود فيه العيب. فالـPDF يُطبع من **الصفحة نفسِها** التي يراها
 * ‏المهندس: يفتح المتصفّحُ `/reports/<id>` بجلسة الطالب، ويُحاكي وسيط الطباعة، ويطبع.
 * ‏ما يخرج هو ما يراه بالحرف — و`@page { size: A4 }` في `globals.css` هو المقاس الوحيد
 * ‏(`preferCSSPageSize`)، فلا ورقتان.
 *
 * ‏**وبيئتان:** على Vercel ثنائيّ `@sparticuz/chromium`؛ ومحلّيًا كروم Playwright المثبّت
 * ‏أصلًا للاختبارات (أو `CHROME_PATH`). وغيابُ الثنائيّ يُقال بالعربية ولا يُبتلع.
 */

let cached: Browser | null = null;

/**
 * ‏مسارُ كروم محلّيًّا: متغيّرٌ صريح، ثمّ **بحثٌ في مخبأ Playwright** المثبّت أصلًا
 * ‏لاختبارات e2e. ولا يُستورَد Playwright نفسُه: هو اعتمادُ تطوير، واستيرادُه من كودِ
 * ‏خادمٍ يجعله جزءًا من حزمة الإنتاج بلا داعٍ — فالبحث في المجلّد أنظف.
 */
async function localExecutable(): Promise<string | null> {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const { existsSync, readdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "ms-playwright") : null,
    process.env.HOME ? join(process.env.HOME, ".cache", "ms-playwright") : null,
  ].filter((v): v is string => !!v && existsSync(v));
  const rel = [
    ["chrome-win64", "chrome.exe"],
    ["chrome-linux", "chrome"],
    ["chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"],
  ];
  for (const root of roots) {
    for (const dir of readdirSync(root)) {
      if (!dir.startsWith("chromium")) continue;
      for (const parts of rel) {
        const full = join(root, dir, ...parts);
        if (existsSync(full)) return full;
      }
    }
  }
  return null;
}

export async function getPdfBrowser(): Promise<Browser> {
  if (cached?.connected) return cached;

  // ‏`VERCEL` تُضبط في كل تشغيلٍ على المنصّة — وهي الفارق الوحيد المطلوب هنا.
  if (process.env.VERCEL) {
    const mod = await import("@sparticuz/chromium");
    const chromium = mod.default ?? mod;
    cached = await puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
    });
    return cached;
  }

  const executablePath = await localExecutable();
  if (!executablePath) {
    throw new Error(
      "‏لا يوجد متصفّح لتوليد الـPDF على هذا الجهاز. اضبط CHROME_PATH أو ثبّت متصفّحات Playwright.",
    );
  }
  cached = await puppeteer.launch({ executablePath, headless: true });
  return cached;
}

export type PdfSource = { url: string; cookie: string };

/**
 * ‏يفتح الصفحة بجلسة الطالب ويطبعها A4.
 *
 * ‏و**الرسوم تُرسَم في المتصفّح** (echarts)، فالانتظار على `networkidle0` وحده لا يكفي:
 * ‏تُنتظر عقدةُ التقرير ثمّ استقرارُ ارتفاعها — وثيقةٌ تُطبع قبل أن يُرسم منحناها تخرج
 * ‏بيضاء في موضعه ولا شيء يقول ذلك.
 */
export async function renderPdf({ url, cookie }: PdfSource): Promise<Uint8Array> {
  const browser = await getPdfBrowser();
  const page = await browser.newPage();
  try {
    await page.setExtraHTTPHeaders(cookie ? { cookie } : {});
    await page.setViewport({ width: 1280, height: 1600 });
    const res = await page.goto(url, { waitUntil: "networkidle0", timeout: 60_000 });
    if (!res || res.status() >= 400) {
      throw new Error(`‏تعذّر فتح الصفحة للطباعة (${res?.status() ?? "بلا جواب"}).`);
    }
    await page.waitForSelector("#report", { timeout: 30_000 });
    await page.emulateMediaType("print");

    // ‏استقرارُ الارتفاع: قياسان متساويان متتاليان يعنيان أنّ الرسم انتهى.
    let last = -1;
    for (let i = 0; i < 20; i += 1) {
      const h = await page.evaluate(() => document.querySelector("#report")?.scrollHeight ?? 0);
      if (h > 0 && h === last) break;
      last = h;
      await new Promise((r) => setTimeout(r, 250));
    }

    return await page.pdf({
      printBackground: true,
      // ‏المقاس والهوامش من `@page` في `globals.css` — مصدرٌ واحد للورقة.
      preferCSSPageSize: true,
      format: "a4",
    });
  } finally {
    await page.close();
  }
}
