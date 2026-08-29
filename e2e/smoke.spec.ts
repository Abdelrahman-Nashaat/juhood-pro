import { expect } from "@playwright/test";
import { smokeTest as test, describeShowcase, skipUnlessWritable } from "./guard";
import { loginAs, openDialog, grantPreviewAccess } from "./fixtures";

/**
 * رحلات قراءة فقط — آمنة على أي بيئة بما فيها الإنتاج، فهي بوّابة النشر الوحيدة
 * التي تعمل قبل وجود staging.
 */

test.describe("الدخول والتنقّل", () => {
  test("منتقي الأدوار يُدخل مديرًا إلى لوحة التحكم", async ({ page }) => {
    await loginAs(page, "مدير");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  /**
   * الانحدار الذي لم يره أحد لأن كل اختبار سابق يبدأ من `/login` مباشرةً — بينما م. حمزة
   * يكتب اسم الموقع المجرّد. كان ذلك يُنتج `/login?next=%2F`، فيُعيد الدخول السريع التوجيه
   * إلى `/`، وهي صفحة كلّ جسدها `redirect("/dashboard")`. إعادةُ توجيهٍ إلى إعادة توجيه من
   * داخل إجراء خادم انتهت بحدّ الخطأ «حدث خطأ غير متوقع» — وقع فعلًا مرّتين على الإنتاج
   * قبل أن يُعرَف أصلًا (سجلّا الأخطاء JA5L-VW2M وZ642-ZZ4P).
   *
   * فالاختبار يبدأ من الجذر عمدًا، ويثبّت الآليّة (لا `next` للجذر) والنتيجة (الهبوط على
   * /start) معًا — إذ إن أيّهما وحده يمكن أن يبقى أخضر بينما عاد العطل.
   */
  test("كتابة اسم الموقع المجرّد ثم نقرة واحدة تهبط على «ابدأ من هنا» لا على شاشة خطأ", async ({ page }) => {
    const crashes: string[] = [];
    page.on("pageerror", (e) => crashes.push(String(e)));

    await grantPreviewAccess(page);
    await page.goto("/");
    await expect(page).toHaveURL(/\/login(?!.*next=%2F(&|$))/);

    const owner = page.getByRole("button", { name: /^م\. حمزة/ });
    test.skip(!(await owner.isVisible().catch(() => false)), "منتقي الحسابات غير ظاهر");
    await owner.click();

    await expect(page).toHaveURL(/\/start/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "ابدأ من هنا", level: 1 })).toBeVisible();
    expect(crashes, `انهيار في المتصفّح: ${crashes.join(" | ")}`).toEqual([]);
  });

  test("كل صفحة رئيسية تفتح بلا خطأ في الطرفية", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));

    await loginAs(page, "مدير");

    const routes = [
      "/start", "/dashboard", "/requests", "/clients", "/projects", "/certificates",
      "/samples", "/samples/labels", "/boreholes", "/tests", "/equipment", "/reports",
      "/archive", "/finance", "/employees", "/audit", "/audit/errors", "/settings",
    ];
    for (const r of routes) {
      const res = await page.goto(r);
      expect(res?.status(), `${r} ردّ بحالة غير ٢٠٠`).toBeLessThan(400);
      await expect(page.getByRole("heading", { level: 1 }).first(), `${r} بلا عنوان`).toBeVisible();
    }

    // أخطاء الطرفية تكشف انهيارًا صامتًا في مكوّن عميل لا يظهر في HTML.
    expect(errors, `أخطاء طرفية: ${errors.join(" | ")}`).toEqual([]);
  });
});

describeShowcase("صفحة «ابدأ من هنا» — أول ما يراه المالك", () => {
  test("الدخول السريع يهبط عليها، وتحمل رقمَي المقارنة وروابط الكشوف حيّة", async ({ page }) => {
    await loginAs(page, "مدير");
    // الوجهة نفسها جزء من السلوك: الدخول السريع مسار تجربة، فيبدأ من المقارنة.
    await expect(page).toHaveURL(/\/start/);

    // الرقمان هما كامل قيمة الصفحة. غيابهما يعني أن سجلَّي المقارنة اختفيا من القاعدة
    // وأن الصفحة صارت تعرض بطاقة «غير متاح» بينما تبدو خضراء في فحص عنوانٍ فقط.
    // ⚠️ خلايا الجدول لا نصّ الصفحة: الأرقام نفسها تتكرّر في المعادلة وفي فقرتَي السبب
    // والأثر، فمطابقة نصّية حرّة تلتقط أربعة عناصر وتسقط في وضع Playwright الصارم.
    await expect(page.getByRole("cell", { name: "96.6٪ — مطابق ✓", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "92.9٪ — غير مطابق ✗", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "9.85", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "11.24", exact: true })).toBeVisible();

    // كل زرّ «افتح الكشف» يجب أن يصل إلى كشف فعلي — رابط ميّت هنا يهدم الثقة التي تُبنى.
    const openers = page.getByRole("link", { name: "افتح الكشف كاملًا" });
    const count = await openers.count();
    expect(count, "لا بطاقة مقارنة واحدة معروضة").toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const href = await openers.nth(i).getAttribute("href");
      const res = await page.goto(href!);
      expect(res?.status(), `${href} ردّ بحالة غير ٢٠٠`).toBeLessThan(400);
      await page.goBack();
    }
  });

  // الرابط يُعاد توجيهه داخل الشركة، فأوّل من يفتحه قد يكون فنّيًّا أو محاسبًا لا مديرًا.
  // وصفحةٌ أولى مليئة بروابط ترتدّ بصاحبها هي عكس الغرض تمامًا.
  for (const role of ["فني", "محاسب"] as const) {
    test(`«${role}» يرى الصفحة كاملة وكل روابطها تصل`, async ({ page }) => {
      await loginAs(page, role);
      await page.goto("/start");
      await expect(page.getByRole("cell", { name: "92.9٪ — غير مطابق ✗", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "افتح الكشف كاملًا" })).toHaveCount(2);

      const hrefs = [...new Set(
        await page.locator("main a").evaluateAll((as) =>
          as.map((a) => a.getAttribute("href")).filter((h): h is string => !!h && h.startsWith("/") && !h.startsWith("/api")),
        ),
      )];
      expect(hrefs.length, "لا روابط في الصفحة — تغيّر البناء").toBeGreaterThan(4);
      for (const href of hrefs) {
        await page.goto(href);
        expect(new URL(page.url()).pathname, `«${role}» ارتدّ عن ${href}`).toBe(href.split("?")[0]);
      }
    });
  }

  test("قالب بيانات الحقل يُنزَّل ملفَّ إكسل حقيقيًا", async ({ page }) => {
    await loginAs(page, "مدير");
    const res = await page.request.get("/api/templates/field-data");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("spreadsheetml");
    // ملف xlsx هو أرشيف zip: يبدأ بـ PK. فحص الحالة وحده يمرّ على جسم فارغ.
    const body = await res.body();
    expect(body.length, "القالب فارغ").toBeGreaterThan(4_000);
    expect(body.subarray(0, 2).toString("latin1")).toBe("PK");
  });
});

test.describe("ملصقات العينات — من الكيس إلى الشاشة", () => {
  /** يفتح قائمة العينات ويعيد أول (كود، معرّف) حقيقيَّين. يتخطّى إن لم تكن هناك عيّنات. */
  async function firstSample(page: import("@playwright/test").Page) {
    await page.goto("/samples");
    // ‏روابط الكود وحدها: /samples/labels يبدأ بالبادئة نفسها وليس عيّنة.
    const link = page.locator('main a[href^="/samples/"]:not([href*="labels"])').first();
    /*
     * ⚠️ الانتظار قبل العدّ. `goto` يعود عند وصول هيكل الصفحة، و`loading.tsx` يجعل الجدول
     * يصل بعده — فالعدّ الفوري يقرأ صفرًا ويتخطّى الاختبار **صامتًا**. حدث هذا فعلًا على
     * الإنتاج: أول اختبار في المجموعة تخطّى نفسه (وهو الوحيد الذي يفحص النطاق المطبوع)
     * بينما مرّ تاليَاه لأن الصفحة كانت قد سُخِّنت. مجموعة خضراء لم تفحص ما تدّعيه.
     */
    await link.waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
    skipUnlessWritable((await link.count()) === 0, "لا عيّنات في هذه البيئة — لا شيء لطباعته");
    const href = (await link.getAttribute("href"))!;
    const code = (await link.innerText()).trim();
    return { id: href.split("/").pop()!, code, href };
  }

  test("صفحة العيّنة تعرض سلسلة الحيازة، ورابط رمزها يفتح هذا النظام فعلًا", async ({ page }) => {
    await loginAs(page, "مدير");
    const { code, href } = await firstSample(page);

    await page.goto(href);
    await expect(page.getByRole("heading", { level: 1, name: code })).toBeVisible();
    await expect(page.getByRole("heading", { name: "سلسلة الحيازة" })).toBeVisible();

    // ⚠️ الرابط داخل QR لا يُقرأ من صورة، ولهذا يُطبع نصًّا تحتها.
    const printed = page.locator("main").getByText(/\/s\//).first();
    await expect(printed).toBeVisible();
    const origin = new URL((await printed.innerText()).trim()).origin;

    /*
     * ‏الفحص هو: هل المضيف المطبوع يخدم هذا التطبيق — لا هل يساوي عنوان الاختبار.
     * الفرق جوهريّ: رمزٌ يُطبع من نشر معاينة **يجب** أن يشير إلى الإنتاج لا إلى رابط
     * الفرع الذي يموت معه، فمساواته بـbaseURL كانت ستُفشل سلوكًا صحيحًا. وهذا بالضبط
     * شكل العيب الذي كان قائمًا: NEXT_PUBLIC_SITE_URL=https://jpro.sa وهو موقع ووردبريس
     * تسويقي يردّ ٤٠٤ على /verify — أي أن كل شهادة حملت رمزًا ميّتًا وكل شيء بدا أخضر.
     */
    const health = await page.request.get(`${origin}/api/health`);
    expect(health.status(), `النطاق المطبوع ${origin} لا يخدم هذا النظام`).toBe(200);
    expect((await health.json()).status, `النطاق المطبوع ${origin} ردّ بمحتوًى ليس لهذا النظام`).toBe("ok");
  });

  test("اختيار عيّنات يفتح ورقة ملصقات بمقاس A4 وصور رموز فعلية", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/samples");
    await page.getByRole("checkbox", { name: /^اختيار العيّنة/ }).first().check();

    const bar = page.getByRole("link", { name: "طباعة ملصقات" });
    await expect(bar, "شريط الطباعة لم يظهر بعد الاختيار").toBeVisible();
    await bar.click();
    await expect(page).toHaveURL(/\/samples\/labels\?ids=/);

    // الورقة نفسها لا عنوانها: صورة مفقودة تعني ملصقًا بلا رمز، وهي تمرّ في فحص عنوانٍ فقط.
    const sheet = page.locator("#label-sheets .label-sheet").first();
    await expect(sheet).toBeVisible();
    const box = await sheet.boundingBox();
    // ‏210مم ≈ 793.7px عند 96dpi. السماح ±3px لتقريب المتصفّح.
    expect(Math.abs((box?.width ?? 0) - 793.7), "الورقة ليست بعرض A4").toBeLessThan(3);

    const imgs = sheet.locator("img");
    expect(await imgs.count(), "لا صور على الملصق — لا رمز ولا باركود").toBeGreaterThanOrEqual(2);
    for (const src of await imgs.evaluateAll((els) => els.map((e) => (e as HTMLImageElement).src))) {
      expect(src.startsWith("data:image/png;base64,"), "مصدر صورة ليس رمزًا مولَّدًا").toBe(true);
    }

    // القوالب الثلاثة تُعيد التصيير بلا انهيار، والورق العادي موجود لأكياس التربة المبلّلة.
    await page.getByRole("link", { name: /تُقَص وتُربَط/ }).click();
    await expect(page.locator("#label-sheets .label-sheet").first()).toBeVisible();
  });

  test("مسح كود عيّنة يفتح صفحتها، وكود مجهول يشرح بدل أن يردّ ٤٠٤", async ({ page }) => {
    await loginAs(page, "مدير");
    const { code, href } = await firstSample(page);

    await page.goto(`/s/${encodeURIComponent(code)}`);
    // ⚠️ ‏`goto` يعود عند وصول هيكل الصفحة، و`loading.tsx` يجعل الهيكل يصل قبل أن يُنفَّذ
    // مكوّن الخادم — فقراءة العنوان فورًا تلتقط «جارٍ التحميل» لا الوجهة. الانتظار صراحةً.
    await page.waitForURL(/\/samples\//, { timeout: 30_000 });
    expect(new URL(page.url()).pathname, "المسح لم يفتح صفحة العيّنة").toBe(href);

    const res = await page.goto("/s/JPR-S-1999-99999");
    expect(res?.status(), "الكود المجهول ردّ بحالة خطأ بدل صفحة تشرح").toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1, name: "لم نجد عيّنة بهذا الكود" })).toBeVisible();
  });

  /**
   * ‏«برضة ابغى يكون في باركود **لكل معاملة** ورقم تسلسلي» — م. حمزة، محادثته الأصلية.
   * ‏وكان المسح يعرف العيّنات وحدها. هذا الفحص يمشي ما يمشيه الموظّف: يفتح معاملة، يأخذ
   * ‏رقمها التسلسليّ كما هو معروضٌ على الشاشة، ثم يمسحه — فيجب أن يعود إلى المعاملة نفسها.
   *
   * ‏والرقم يُقرأ من الصفحة لا يُبنى في الفحص: رقمٌ مُختلَق كان سيثبت أن التوجيه يعمل على
   * ‏سلسلةٍ لم يُصدرها النظام قطّ.
   */
  test("مسح رقم معاملة يفتح المعاملة نفسها — لا العيّنات", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/requests");
    const link = page.locator('a[href^="/requests/"]').first();
    skipUnlessWritable((await link.count()) === 0, "لا معاملات في هذه البيئة");
    const href = await link.getAttribute("href");
    await page.goto(href!);

    const serial = (await page.getByText(/^JPR-\d{4}-\d+$/).first().textContent())?.trim();
    expect(serial, "صفحة المعاملة بلا رقم تسلسليّ ظاهر").toBeTruthy();

    await page.goto(`/s/${encodeURIComponent(serial!)}`);
    await page.waitForURL(/\/requests\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    expect(new URL(page.url()).pathname, "المسح لم يفتح المعاملة").toBe(href);

    // ‏ورقمٌ صحيح الشكل بلا سجلّ يشرح — ولا يُقرَّب إلى أقرب نوع.
    const miss = await page.goto("/s/JPR-1999-99999");
    expect(miss?.status(), "رقم معاملة مجهول ردّ بحالة خطأ").toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1, name: "لم نجد طلب خدمة بهذا الكود" })).toBeVisible();
  });

  /**
   * الحالة التي يقف عليها المنتج كلّه: فنّي يمسك هاتفًا غير مسجَّل ويمسح ملصقًا.
   *
   * ⚠️ لا يُستعمل `loginAs` هنا: مساعِد الدخول ينتظر `LANDED` (‏start|dashboard|requests)
   * والوجهة الصحيحة هنا `/samples/<id>` وليست منها. استعماله كان سيُفشل الاختبار لسبب
   * خاطئ، أو يدفع إلى توسيع `LANDED` فتضيع الفائدة من الفحص أصلًا.
   */
  test("مسح ملصق من متصفّح غير مسجَّل يمرّ بالدخول ثم يهبط على العيّنة نفسها", async ({ page }) => {
    await loginAs(page, "مدير");
    const { code, href } = await firstSample(page);

    await page.context().clearCookies();
    await grantPreviewAccess(page);

    await page.goto(`/s/${encodeURIComponent(code)}`);
    const atLogin = new URL(page.url());
    expect(atLogin.pathname, "مسار المسح ليس محميًّا — كود العيّنات متسلسل وهذا تعداد").toBe("/login");
    expect(atLogin.searchParams.get("next"), "الوجهة لم تُحمَل عبر الدخول").toBe(`/s/${code}`);

    const owner = page.getByRole("button", { name: /^م\. حمزة/ });
    test.skip(!(await owner.isVisible().catch(() => false)), "منتقي الحسابات غير ظاهر");
    await owner.click();

    await page.waitForURL(/\/samples\//, { timeout: 30_000 });
    expect(new URL(page.url()).pathname, "الدخول ابتلع الوجهة ورماه إلى صفحة أخرى").toBe(href);
  });
});

test.describe("فحص الصحّة", () => {
  test("‏/api/health يردّ ok ويثبت وصول القاعدة", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status(), "الصحّة ليست ٢٠٠ — القاعدة غير قابلة للوصول").toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.db).toBe(true);
    // لا يكشف شيئًا: أي مفتاح غير المتوقَّع تسريبٌ محتمل.
    // ‏`chart_font` أُضيف إلى نقطة الصحّة ولم تُحدَّث القائمة — فكان الفحص أحمرَ في
    // ‏المستودع. والقائمةُ تبقى محصاةً: أيُّ مفتاحٍ جديد تسريبٌ محتمل حتى يُراجَع.
    expect(Object.keys(body).sort()).toEqual(["chart_font", "checked_at", "db", "deployment", "latency_ms", "status"]);
  });
});

/*
 * ‏**مؤشّرٌ أصفر من قراءةٍ فاشلة أسوأ من مؤشّرٍ فارغ.**
 *
 * ‏كانت لوحةُ التحكّم تكتب `String(x.count ?? 0)` وتُهمل `x.error`، فمنعٌ بـRLS أو عطلُ
 * ‏قاعدةٍ لحظيّ يُخرج أوّلَ شاشةٍ بعد الدخول تقول «العملاء: ٠» و«المبالغ المستحقة:
 * ‏٠.٠٠ ر.س». ومدينٌ يُقرَأ مخلّصًا ليس عيبًا تجميليًّا.
 *
 * ‏والفحصُ هنا يمسك الانحدارَ الواقعيّ: سياسةُ RLS تُضيَّق فتُمنَع قراءةٌ كانت تمرّ.
 * ‏وقبل الإصلاح كان ذلك يمرّ أخضرَ أيضًا — ولا يُرى إلّا بأن يشكوَ من يعرف عدد عملائه.
 */
test.describe("لوحة التحكّم — رقمٌ أو «—»، ولا صفرٌ مكذوب", () => {
  test("المؤشّرات تُقرَأ ولا شريطَ تعذّرٍ في بيئةٍ سليمة", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/dashboard");
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();

    // ‏الشريط يظهر فقط حين تفشل قراءة — وجودُه هنا عطلٌ حقيقيّ لا عيبُ فحص.
    await expect(
      main.getByText("تعذّرت قراءة", { exact: false }),
      "لوحةُ التحكّم تُعلن تعذّر قراءة — اقرأ رقمَ الحادثة في ‎/audit/errors",
    ).toHaveCount(0);

    // ‏وكلُّ مؤشّرٍ يحمل رقمًا: «—» يعني أنّ قراءةً سقطت فعلًا.
    // ‏**أوّلُ سطرٍ غيرِ فارغٍ بعد التسمية** لا السطرُ التالي مباشرةً: تخطيطُ البطاقة
    // ‏يُدرج سطرًا فارغًا على الشاشات العريضة ولا يُدرجه على ٣٩٠px، فمقياسٌ يعدّ سطرًا
    // ‏واحدًا يقيس عرضَ النافذة لا حالَ المؤشّر.
    const lines = (await main.innerText()).split("\n").map((l) => l.trim());
    for (const label of ["طلبات نشطة", "العملاء", "طلبات هذا الشهر"]) {
      const i = lines.indexOf(label);
      expect(i, `المؤشّر «${label}» غير معروض`).toBeGreaterThanOrEqual(0);
      const value = lines.slice(i + 1).find((l) => l !== "") ?? "";
      expect(value, `المؤشّر «${label}» ليس رقمًا — قيمتُه «${value}»`).toMatch(/^[0-9]/);
    }
  });
});

/*
 * ‏**سقفٌ صامت في الجرس — والإشعارُ الذي لا يُرى لم يقع.**
 *
 * ‏كان الجرس يقرأ اثني عشر إشعارًا ويعرض عدّادًا بالكلّ. فمن عنده ٥٤ يرى اثني عشر
 * ‏**ولا سبيل إلى البقيّة**: لا «عرض الكل» ولا سطرَ يقول إنّ هناك بقيّة. وهي القاعدة
 * ‏المكتوبة في `SEARCH_ID_CAP`: حين يُبلَغ السقف يُقال.
 *
 * ‏وكان `error` مُهمَلًا كذلك، فعطلُ قراءةٍ يُقرَأ «لا إشعارات» — نفسُ عيب لوحة التحكّم.
 */
test.describe("الإشعارات — لا سقفَ صامت", () => {
  test("الجرس يقول كم لم يعرض، والصفحة تعرضها كلَّها", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/dashboard");

    await page.getByRole("button", { name: /الإشعارات/ }).click();
    const menu = page.locator('[role="menu"]').first();
    await expect(menu).toBeVisible();
    const menuText = await menu.innerText();
    // ‏عطلُ القراءة يُقال ولا يُقرَأ «لا إشعارات» — وجودُه هنا عطلٌ حقيقيّ.
    expect(menuText, "الجرس يُعلن تعذّر القراءة").not.toContain("تعذّرت قراءة الإشعارات");

    /*
     * ‏**تخطٍّ لا يقع إلّا حيث لا نكتب.** كان `test.skip` مطلقًا: لو خلت البيئتان معًا
     * ‏من الإشعارات لاختفت تغطيةُ السقف كلُّها خلف «متخطّاة» خضراء — وهو بعينه ما وقع
     * ‏شهرًا كاملًا في أعمق رحلةٍ عندنا. وعلى بيئة الكتابة الإشعاراتُ **مضمونة**:
     * `approval-chain.spec.ts` ‏يُكمل اختبارًا بدور الفنّي، و`saveTestResults` تُنبّه
     * ‏«مدير» و«مهندس» ⇒ فصندوقُ المدير غيرُ فارغٍ حتمًا حين تصل هذه الرحلة.
     * ‏فغيابُها هناك انحدارٌ يجب أن يُرى أحمر لا أخضر.
     */
    skipUnlessWritable(menuText.includes("لا إشعارات."), "لا إشعارات في هذه البيئة — لا سقفَ يُقاس");

    // ‏الذيل يقول العدد الكلّيّ، ويفتح الصفحة.
    const all = menu.getByRole("link", { name: /عرض (الكل|كل الإشعارات)/ });
    await expect(all, "لا بابَ من الجرس إلى بقيّة الإشعارات").toBeVisible();
    const label = await all.innerText();
    await all.click();
    await expect(page).toHaveURL(/\/notifications$/);
    /*
     * ‏إعادةُ تحميلٍ بعد التنقّل من داخل قائمةٍ منسدلة: Radix يضع `aria-hidden` على
     * ‏بقيّة الصفحة ما دامت القائمة مفتوحة، والقائمةُ تبقى مركَّبةً بعد التوجيه —
     * ‏فكلُّ استعلامٍ بالدور (`getByRole`) لا يجد شيئًا، والصفحةُ سليمةٌ تمامًا.
     * ‏وقعتُ فيها هنا: «العنوان غير موجود» على صفحةٍ عنوانُها ظاهرٌ في لقطتها.
     */
    await page.reload();

    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 }).first()).toContainText("الإشعارات");
    await expect(main.getByText("تعذّرت قراءة الإشعارات"), "صفحة الإشعارات تُعلن عطلًا").toHaveCount(0);

    /*
     * ‏وإن كان الكلّ أكثر ممّا يعرضه الجرس، فالصفحةُ تعرض أكثر منه فعلًا — لا أن
     * ‏تكرّر السقفَ نفسه في مكانٍ آخر. والعددُ يُقرأ من نصّ الذيل الذي أعلنه الجرس.
     */
    const m = label.match(/عرض الكل \((\d+)\)/);
    if (m) {
      const total = Number(m[1]);
      expect(total, "الذيل يعلن عددًا غير موجب").toBeGreaterThan(0);
      const shown = await main.locator("li").count();
      expect(shown, `الصفحة تعرض ${shown} من ${total} — سقفٌ آخر`).toBeGreaterThan(12);
    }
  });
});

test.describe("صلاحيات الأدوار", () => {
  test("المحاسب يفتح الفوترة", async ({ page }) => {
    await loginAs(page, "محاسب");
    await page.goto("/finance");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("الفنّي لا تُعرض له صفحة الموظفين", async ({ page }) => {
    await loginAs(page, "فني");
    await page.goto("/employees");
    // إمّا إعادة توجيه أو منع — المهم ألّا يُعرض **محتوى** الصفحة. رابط الشريط الجانبي
    // نصّه «الموظفون» أيضًا، فالفحص على العنوان الرئيسي وحده لا على أي نصّ مطابق.
    await expect(page.getByRole("heading", { level: 1, name: "الموظفون" })).toHaveCount(0);
  });

  test("الفنّي لا يرى الفوترة والمحاسبة — المبالغ للمحاسب والمدير", async ({ page }) => {
    await loginAs(page, "فني");
    await page.goto("/finance");
    await expect(page.getByRole("heading", { level: 1, name: /الفوترة/ })).toHaveCount(0);
  });
});

test.describe("نافذة الحوار — الانحدار الذي عطّل النماذج الطويلة", () => {
  test("نافذة أطول من الشاشة تبقى قابلة للتمرير وزرّ الحفظ في المتناول", async ({ page }) => {
    // شاشة لابتوب قصيرة: هي بالضبط ما كشف العطل أول مرة.
    await page.setViewportSize({ width: 1366, height: 620 });
    await loginAs(page, "مدير");
    await page.goto("/boreholes");
    const dialog = await openDialog(page, "جسّة جديدة");

    const box = await dialog.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      viewport: window.innerHeight,
      overflowY: getComputedStyle(el).overflowY,
    }));

    // ١) محتوى النافذة أطول من إطارها فعلًا — وإلا فالسيناريو غير مُختبَر أصلًا.
    expect(box.scrollHeight, "النافذة ليست أطول من إطارها هنا — كبّر النموذج أو صغّر الشاشة")
      .toBeGreaterThan(box.clientHeight);
    // ٢) وإطارها محدود بالشاشة — هذا ما يفعله max-h، وهو نصف الإصلاح الذي جعل زرّ
    //    الحفظ في المتناول. بدونه تمتدّ النافذة بطول محتواها فتُقتطع بلا تمرير.
    expect(box.clientHeight, "النافذة أطول من الشاشة — عاد الاقتطاع بلا تمرير")
      .toBeLessThanOrEqual(box.viewport);
    // ٣) والنصف الآخر: تمرير رأسي.
    expect(box.overflowY, "النافذة بلا تمرير — زرّ الحفظ سيقع خارج الشاشة").toMatch(/auto|scroll/);

    const submit = dialog.getByRole("button", { name: "إضافة الجسّة" });
    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeInViewport();
  });

  test("فتح المنتقي واختيار قيمة ثم فتحه ثانيةً لا يغلق النافذة", async ({ page }) => {
    // هذا هو المسار الذي اصطدم به المالك فعلًا: منتقي Radix يضبط pointer-events:none
    // على <body> وهو مفتوح، فتسقط النقرة الثانية إلى الغطاء ويقرأها Radix «نقرة خارجية».
    await loginAs(page, "مدير");
    await page.goto("/boreholes");
    const dialog = await openDialog(page, "جسّة جديدة");
    const combo = dialog.getByRole("combobox").first();

    await combo.click();
    await page.getByRole("option").first().click();
    await expect(dialog, "النافذة أُغلقت بعد اختيار قيمة من المنتقي").toBeVisible();
    const chosen = await combo.innerText();

    await combo.click();
    // ⚠️ بينما قائمة Radix مفتوحة يوضع aria-hidden على كل ما عداها — بما فيه النافذة.
    // فـ getByRole («شجرة الوصول») يعيد صفرًا والنافذة قائمة تمامًا في DOM. لذلك الفحص
    // هنا بمُحدِّد CSS على السمة نفسها، وإلا بلّغ الاختبار عن عطل لا وجود له.
    await expect(page.locator('[role="dialog"]'), "النافذة أُزيلت من DOM عند فتح المنتقي ثانيةً").toHaveCount(1);
    await expect(page.getByRole("listbox"), "القائمة لم تُفتح في المرّة الثانية").toBeVisible();
    await page.keyboard.press("Escape");

    // بعد إغلاق القائمة تعود النافذة إلى شجرة الوصول بقيمتها المختارة سليمة.
    await expect(dialog, "النافذة أُغلقت عند فتح المنتقي مرّة ثانية").toBeVisible();
    await expect(combo).toHaveText(chosen);
  });

  test("Escape يغلق قائمة المنتقي وحدها لا النافذة الحاملة لها", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/boreholes");
    const dialog = await openDialog(page, "جسّة جديدة");

    await dialog.getByRole("combobox").first().click();
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(dialog, "Escape أسقط النموذج كلّه لا القائمة وحدها").toBeVisible();
  });
});

/**
 * أثر المعايرة بتاريخ التنفيذ. العيب الذي تحرسه هذه المجموعة كان **غير مرئي لأي بوابة**:
 * البوابة كانت تسأل «هل الجهاز معاير اليوم؟» بدل «هل كان معايرًا يوم تنفيذ الاختبار؟»،
 * والشهادة لم تذكر تاريخ التنفيذ أصلًا، ولم يكن في الواجهة أي حقل لإدخاله.
 */
test.describe("أثر المعايرة — بتاريخ التنفيذ لا بتاريخ اليوم", () => {
  async function firstTestPage(page: import("@playwright/test").Page) {
    await page.goto("/tests");
    const link = page.locator('a[href^="/tests/"]').first();
    // نفس فخّ التوقيت في مجموعة الملصقات: goto يعود قبل وصول الجدول، فيقرأ العدّ صفرًا
    // ويتخطّى الاختبارُ نفسَه بصمت — أي مجموعة خضراء لم تفحص شيئًا.
    await link.waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
    skipUnlessWritable((await link.count()) === 0, "لا اختبارات في هذه البيئة");
    return (await link.getAttribute("href"))!;
  }

  test("صفحة الاختبار تتيح تسجيل تاريخ التنفيذ — ولا تكتفي بيوم إدخال البيانات", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto(await firstTestPage(page));

    await expect(page.getByText("تاريخ التنفيذ", { exact: true })).toBeVisible();
    // ‏الحال المعروضة قبل الفتح: إمّا تاريخ مسجَّل أو «غير مسجّل». تُقرأ أولًا لأن التوقّع
    // ‏بعد الفتح يختلف بينهما، وتثبيتُ أحدهما يجعل الفحص يسقط على بيئةٍ سليمة.
    const unset = await page.getByText("غير مسجّل — يمنع إصدار الشهادة").isVisible().catch(() => false);
    // زرّ التعديل هو الفارق: قبل هذا كان الحقل عرضًا فقط، والقيمة تُخمَّن بيوم الإدخال.
    await page.getByRole("button", { name: "تعديل تاريخ التنفيذ" }).click();
    const input = page.locator("#performed-date");
    await expect(input).toBeVisible();

    // لا تاريخ في المستقبل: اختبارٌ «نُفّذ غدًا» لم يُنفَّذ.
    const max = await input.getAttribute("max");
    expect(max, "لا سقف على التاريخ — يقبل المستقبل").toBeTruthy();
    expect(new Date(max!).getTime()).toBeLessThanOrEqual(Date.now() + 86_400_000);

    /*
     * ‏والمحرِّر لا يفترض. كان يُفتح مملوءًا بتاريخ **اليوم** — وهو الشيء الوحيد الذي وُجد
     * ‏هذا الحقل لينفيه: «يوم إجراء الاختبار لا يوم إدخال البيانات». نقرةُ «حفظ» بلا انتباه
     * ‏كانت تختم يومَ الإدخال على كشفٍ ترويسته DATE TESTED وتقلب معه حكم بوابة المعايرة.
     * ‏وزرّ «اليوم» موجود لمن أراده صراحةً — نقرة يقولها المستخدم، لا افتراضٌ يُكتب عنه.
     */
    const value = await input.inputValue();
    if (unset) {
      expect(value, "تاريخ غير مسجّل والمحرّر يُفتح مملوءًا — افتراضٌ يُكتب باسم المستخدم").toBe("");
      await expect(
        page.getByRole("button", { name: "حفظ", exact: true }),
        "حقل فارغ وزرّ الحفظ متاح — نقرةٌ واحدة تحفظ لا شيء",
      ).toBeDisabled();
    } else {
      expect(value, "تاريخ مسجَّل ولا يظهر في المحرّر").not.toBe("");
    }
  });

  test("بطاقة الأجهزة تُعلن التاريخ الذي تُحسب عليه حالة المعايرة", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto(await firstTestPage(page));

    // ⚠️ لا تُصفَّ البطاقة بـ`locator("div").filter(...).last()`: `last()` يلتقط أعمق div
    // يحوي النصّ — أي عقدة العنوان وحدها — فلا يرى الفقرة الشقيقة. النطاق على `main`.
    const main = page.locator("main");
    await expect(main.getByText("الأجهزة المستخدمة والمعايرة")).toBeVisible();
    // إمّا تُعلن التاريخ المحسوب عليه، أو تقول صراحةً إنه غير مسجّل. الصمت هو العيب.
    // ‏`first()` لازمة لا تساهُل: حين لا يكون تاريخ التنفيذ مسجَّلًا تظهر العبارة في
    // ‏التنبيه **وفي شارة كل جهاز**، فيسقط الوضع الصارم على تعدّد المطابقات. المطلوب
    // ‏وجود العبارة لا وحدانيّتها — وغيابها يبقى فشلًا كما كان.
    await expect(
      main.getByText(/محسوبة بتاريخ تنفيذ الاختبار|تاريخ تنفيذ الاختبار غير مسجّل/).first(),
      "البطاقة لا تذكر التاريخ الذي بُني عليه حكم المعايرة",
    ).toBeVisible();
    // وحالة كل جهاز مُصاغة بزمن التنفيذ لا بزمن اليوم — «سارية» وحدها كانت الصياغة القديمة.
    await expect(
      main.getByText(/وقت التنفيذ|حتى تاريخ التنفيذ|لا تتطلب معايرة/).first(),
      "شارات الأجهزة ما زالت تصف حالة اليوم لا حالة يوم التنفيذ",
    ).toBeVisible();
  });

  /*
   * ‏الطريق المسدود: بوابةُ الإصدار تطالب بتاريخ التنفيذ وبجهاز معاير يومَه، والإصدار يقع
   * **بعد** الاعتماد — بينما كلا الحقلين كان يُجمَّد **بالاعتماد**، ولا مسار «سحب اعتماد» في
   * المنتج. فاختبارٌ اعتُمد ناقص الأثر لا يُشهَّد أبدًا: المنتج يشرح ما ينقص ثم يقفل كل حقل
   * طلبه، والزرّ الذهبي يَعِد بإصدارٍ يرتدّ في «توست» يختفي.
   *
   * الثابت المفحوص هنا أعمّ من الحالة: **لا حالةَ منعٍ بلا مخرج أو بلا سبب مكتوب.**
   */
  test("اختبار معتمد ناقص الأثر: لا وعدَ بإصدارٍ سيُرفض، ولا حقلٌ مقفلٌ بلا سبب", async ({ page }) => {
    await loginAs(page, "مدير");
    /*
     * ‏**المُصفّى بالحالة لا أوّلَ ثمانيةٍ في القائمة** — وهو الإصلاح نفسُه الذي جاره
     * ‏(«رابط التحقّق على الكشف المطبوع») كُتب فيه بعد أن أزاح بذرُ سبعة أنواعٍ هدفَه
     * ‏خارج النافذة. بقي هذا على `slice(0, 8)` فسقط عند أوّل رحلةٍ جديدة تُنشئ اختبارًا:
     * ‏ثمانيةُ الصدارة صارت كلُّها غيرَ معتمدة، فرمى `skipUnlessWritable` بلا عطبٍ في
     * ‏المنتج. سقفٌ مختارٌ بلا قياس ينكسر عند أوّل تغيّرٍ في البيانات — وقياسُه هنا أن
     * ‏المجموعة الصحيحة هي «المعتمَدة»، لا صدفةُ الترتيب.
     */
    await page.goto("/tests?status=approved");
    const links = page.locator('a[href^="/tests/"]');
    await links.first().waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
    const hrefs = (await links.evaluateAll((els) =>
      [...new Set(els.map((e) => (e as HTMLAnchorElement).getAttribute("href")!))],
    )).filter((h) => /^\/tests\/[0-9a-f-]{36}$/.test(h)).slice(0, 12);
    skipUnlessWritable(hrefs.length === 0, "لا اختبار معتمد في هذه البيئة");

    const main = page.locator("main");
    let approvedSeen = false;
    for (const href of hrefs) {
      await page.goto(href);
      // بطاقة «الاختبار معتمد» هي علامة الحالة التي يعنينا سلوكُها.
      if (!(await main.getByText(/الاختبار\s+معتمد/).count())) continue;
      approvedSeen = true;

      const issue = main.getByRole("button", { name: /إصدار شهادة اعتماد|إعادة إصدار الشهادة/ });
      if (await issue.count()) {
        // زرٌّ معطَّل بلا سببٍ بجانبه ليس أفضل من زرٍّ يَعِد ثم يرفض — كلاهما طريق مسدود.
        if (await issue.first().isDisabled()) {
          await expect(main.getByText("لا يمكن الإصدار بعد:"), "الزرّ معطَّل بلا سبب مكتوب").toBeVisible();
        }
      }

      /*
       * ‏ومسار التصحيح: إمّا الربط مُتاح، وإمّا السبب مذكور. الصمت هو العيب.
       * ⚠️ النطاق على بطاقة الأجهزة وحدها: الصفحة تحوي مربّعات اختيار أخرى في الحاسبة
       * (الحقول الاختيارية) تُقفَل بالاعتماد **بحقّ** — فالنتائج مجمَّدة عمدًا ولا سبب
       * يُطلب لها. فحصٌ يقول «أول مربّع في الصفحة» يفحص شيئًا آخر ثم يُسمّيه هذا العيب.
       */
      const boxes = main.getByTestId("equipment-card").locator('input[type="checkbox"]');
      if (await boxes.count()) {
        if (!(await boxes.first().isEnabled())) {
          await expect(
            // ‏`first()` لأن السبب يُقال مرّتين عمدًا — عند حقل التاريخ وفي بطاقة الأجهزة —
            // ‏وكلاهما موضع يقف عنده المستخدم. تكرارٌ مقصود لا ازدواج.
            main.getByText(/صدرت لهذا الاختبار شهادة سارية|صلاحية المراجعة|صلاحية تعديل/).first(),
            "ربط الأجهزة مقفل بلا سبب — هذا هو الطريق المسدود بعينه",
          ).toBeVisible();
        }
      }
      // ‏ولا `break` بعد أول معتمد: الفرعان اللذان يعنيان هذا الفحص — «قابل للتصحيح»
      // ‏و«مجمَّد بشهادة سارية» — لا يجتمعان في صفحة واحدة، ووقوفٌ عند الأولى يترك الثانية
      // ‏غير مُنفَّذة أبدًا بينما تبدو المجموعة خضراء.
    }
    skipUnlessWritable(!approvedSeen, "لا اختبار معتمد في هذه البيئة");
  });

  /*
   * ⚠️ الاسم يقول «وثيقة الشهادة» لا «صفحة التحقّق العامة»، وهذا مقصود: المسار المفتوح هنا
   * هو ‎/certificates/[id]‎ الداخلي. الصفحة العامة تُخفي الحقل حين تكون قيمته فارغة (Field
   * يردّ null)، ولا شهادة صادرة اليوم تحمل التاريخ — فاختبارٌ يزعم تغطيتها كان سيمرّ
   * لسببٍ غير اسمه. تغطية الصفحة العامة في اختبارات الوحدة على `performedLabel`.
   */
  test("وثيقة الشهادة الداخلية تحمل سطر تاريخ تنفيذ الاختبار", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/certificates");
    const row = page.locator('a[href^="/certificates/"]').first();
    await row.waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
    skipUnlessWritable((await row.count()) === 0, "لا شهادات في هذه البيئة");

    await page.goto((await row.getAttribute("href"))!);
    await expect(page.getByText("تاريخ تنفيذ الاختبار")).toBeVisible();
  });

  /*
   * ‏الكشف المطبوع هو الورقة التي يستلمها العميل، ورابط التحقّق عليها كان يحمل **الرقم
   * ‏المتسلسل** — والرقم يفتح الحمولة المختصرة التي تطلب من القارئ أن يمسح الـQR، وهو ما
   * ‏فعله للتوّ. حلقةٌ مغلقة، وسطح تعدادٍ معًا. لم يره أي فحص: رابطٌ داخل صورة PNG لا
   * ‏تراه بوابة. الحارس هنا على **التوصيل** (أي قيمة مرّرتها الصفحة)، و`printedVerifyUrl`
   * ‏ترمي على مستوى الدالة.
   */
  test("رابط التحقّق على الكشف المطبوع يحمل الرمز المبهم لا الرقم المتسلسل", async ({ page }) => {
    await loginAs(page, "مدير");
    /*
     * ‏**المُصفّى بالحالة لا أوّلَ ستّةٍ في القائمة.** كان يأخذ أوّل ستّة روابط ثمّ
     * ‏يشترط أن يكون أحدها مُشهَّدًا — فكفى أن تُزرع بضعةُ اختباراتٍ جديدة حتى تُزيح
     * ‏المُشهَّد خارج النافذة، فيحمرّ الفحص بلا عطبٍ في المنتج (وقع فعلًا بعد بذر
     * ‏سبعة أنواع). والشهادة لا تصدر إلّا لمعتمَد، فالتصفية على «معتمد» هي المجموعة
     * ‏الصحيحة لا صدفةَ الترتيب.
     */
    await page.goto("/tests?status=approved");
    const testLink = page.locator('a[href^="/tests/"]').first();
    await testLink.waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
    skipUnlessWritable((await testLink.count()) === 0, "لا اختبار معتمد في هذه البيئة");

    // ‏كل كشفٍ يحمل رابط تحقّق: لا واحد منها يحمل رقمًا متسلسلًا. المرور على أكثر من
    // ‏اختبار لأن المُشهَّد وحده هو من يطبع الرابط، وأول اختبار قد لا يكون مُشهَّدًا.
    const hrefs = await page.locator('a[href^="/tests/"]').evaluateAll((els) =>
      [...new Set(els.map((e) => (e as HTMLAnchorElement).getAttribute("href")!))].slice(0, 12),
    );
    let seen = 0;
    for (const href of hrefs) {
      await page.goto(`${href}/report`);
      // ‏المصدر صار العنصر نفسه لا سطرًا مجاورًا: الورقة كفّت عن طباعة الرابط نصًّا
      // ‏(أربعون خانةً سداسية لا تُقرأ بعين)، و`data-verify-url` هو **نفس السلسلة**
      // ‏التي بُنيت منها الصورة — `certQrPayload` تُعيدهما من نداءٍ واحد.
      const qrImg = page.locator("img[data-verify-url]").first();
      if ((await qrImg.count()) === 0) continue;
      const encoded = (await qrImg.getAttribute("data-verify-url")) ?? "";
      seen++;
      expect(encoded, "الكشف المطبوع يحمل الرقم المتسلسل — يفتح الحمولة المختصرة").not.toContain("JPR-CERT-");
      expect(encoded).toMatch(/\/verify\/[0-9a-f]{24,}$/);
      // ‏وما يراه الإنسان على الورقة: تسميةٌ تحت المربّع وسطرُ تعليمات — لا رابط خام.
      await expect(page.getByText("امسح للتحقّق").first(), "الرمز المطبوع بلا تسمية تقول ما هو").toBeVisible();
    }
    skipUnlessWritable(seen === 0, "لا كشف مُشهَّد في هذه البيئة");
  });
});

test.describe("ختم الشركة — خانة موجودة، وصورة لا تُصطنع", () => {
  /**
   * وثيقة م. حمزة المُصدَرة فعلًا تحمل ختمًا مثمَّنًا أسفل يسارها؛ كشوفنا تحمل سطور
   * التوقيع بلا ختم. الخانة جاهزة الآن، والصورة تُطلب منه — ولا تُنشأ برمجيًّا.
   *
   * ما يثبته هذا الفحص على الإنتاج: أن الخانة **وصلت**، وأن حالتها الفارغة تقول الحقيقة
   * بدل أن تصمت. أمّا فرعُ «ختمٌ مرفوع ⇒ يُطبع» فمُغطّى بفحص تصيير في
   * `src/lib/company/stamp-render.test.ts` — لأن رفع ختمٍ تجريبي على الإنتاج ولو دقائق
   * يعني احتمال وثيقةٍ حقيقية تخرج بختم مصطنع.
   */
  test("الإعدادات تعرض رافع الختم وتصرّح بأن الوثائق تُطبع بلا ختم", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/settings");
    await expect(page.getByText("ختم الشركة الرسمي", { exact: true })).toBeVisible();
    await expect(page.getByLabel("رفع صورة ختم الشركة")).toBeVisible();

    const uploaded = await page.locator('img[alt="ختم الشركة الرسمي"]').count();
    if (uploaded === 0) {
      // الحالة الفارغة تُصرّح، ولا تكتفي بغياب الصورة.
      await expect(page.getByText(/لم يُرفع ختم بعد/)).toBeVisible();
    } else {
      // رُفع ختم حقيقي: لا يجوز أن تبقى رسالة «لا ختم» معروضة معه.
      await expect(page.getByText(/لم يُرفع ختم بعد/)).toHaveCount(0);
    }
  });

  /**
   * حارس اتجاه الخطأ الأسوأ: ما دام لا ختم مرفوعًا، لا يجوز أن تحمل وثيقة أي صورة ختم —
   * ولا صورةً بديلة تسدّ الفراغ. صورةٌ بديلة تُقرأ كاعتماد.
   */
  test("لا وثيقة تطبع ختمًا ما دام لا ختم مرفوعًا", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/settings");
    const uploaded = await page.locator('img[alt="ختم الشركة الرسمي"]').count();
    test.skip(uploaded > 0, "رُفع ختم حقيقي — هذا الحارس يخصّ الحالة الفارغة وحدها");

    // ‏نفس فخّ التوقيت أعلاه: `goto` يعود قبل وصول الجدول، فيُقرأ العدّ صفرًا ويمرّ الفحص بلا فحص.
    const stamp = 'img[alt="ختم الشركة الرسمي"]';
    let walked = 0;

    await page.goto("/certificates");
    const cert = page.locator('a[href^="/certificates/"]').first();
    await cert.waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
    if (await cert.count()) {
      await page.goto((await cert.getAttribute("href"))!);
      await expect(page.locator(stamp)).toHaveCount(0);
      walked++;
    }

    await page.goto("/tests");
    const row = page.locator('a[href^="/tests/"]').first();
    await row.waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
    if (await row.count()) {
      await page.goto(`${(await row.getAttribute("href"))!}/report`);
      await expect(page.locator(stamp)).toHaveCount(0);
      walked++;
    }

    // ‏وثيقة واحدة على الأقل فُتحت فعلًا — وإلا فالحارس أخضر لأنّه لم يلمس شيئًا.
    expect(walked, "لم تُفتح أي وثيقة — الحارس لم يفحص شيئًا").toBeGreaterThan(0);
  });

  /**
   * ‏**والحارسُ المقابل — وُلد يوم رُفع الختم.**
   *
   * ‏الاختبارُ أعلاه يخصّ الحالة الفارغة، فلمّا ثُبّت الختمُ الحقيقيّ صار **يتخطّى**.
   * ‏وتخطٍّ ليس نجاحًا: الحالةُ الجديدة هي التي تحتاج حارسًا الآن، وخطرُها معاكس —
   * ‏ختمُ الشركة على وثيقةٍ **غير معتمدة** يُقرأ اعتمادًا، وهو أسوأ اتجاهات الخطأ.
   *
   * ‏فيُمشى الطرفان: شهادةٌ سارية **تحمل** الختم، وتقريرٌ مسوّدة **لا يحمله**.
   */
  test("الختمُ المرفوع يُطبع على المعتمد وحدَه", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/settings");
    const uploaded = await page.locator('img[alt="ختم الشركة الرسمي"]').count();
    test.skip(uploaded === 0, "لا ختم مرفوع — هذا الحارس يخصّ الحالة المملوءة");

    const stamp = 'img[alt="ختم الشركة الرسمي"]';

    // ‏١) شهادةٌ سارية: الختمُ حاضر.
    await page.goto("/certificates");
    const cert = page.locator('a[href^="/certificates/"]').first();
    await cert.waitFor({ state: "attached", timeout: 20_000 });
    await page.goto((await cert.getAttribute("href"))!);
    await expect(page.locator(stamp).first()).toBeVisible();

    // ‏٢) تقريرٌ لم يُعتمد: الختمُ غائب — وهو الاتجاه الذي لا يُحتمل فيه خطأ.
    await page.goto("/reports");
    const draft = page.locator('tr:has-text("مسودة") a[href^="/reports/"]').first();
    if (await draft.count()) {
      await page.goto((await draft.getAttribute("href"))!);
      await expect(page.getByText("مسودة").first()).toBeVisible();
      await expect(page.locator(stamp)).toHaveCount(0);
    }
  });
});

test.describe("صندوق أخطاء النظام — الخطأ يُرى بلا شكوى على واتساب", () => {
  test("المدير يفتح الصندوق ويرى عدّادَي الرصد", async ({ page }) => {
    await loginAs(page, "مدير");
    await page.goto("/audit/errors");
    await expect(page.getByRole("heading", { level: 1, name: "أخطاء النظام" })).toBeVisible();

    // العدّادان هما كل قيمة الصفحة عند فتحها: «كم خطأ اليوم» و«كم منها لم يُعالَج».
    // ‏غيابهما يعني أن الجدول لم يُقرأ أصلًا (RLS أو هجرة ناقصة) بينما العنوان أخضر.
    await expect(page.getByText("خلال ٢٤ ساعة")).toBeVisible();
    // ⚠️ ‏«غير مُعالَج» نصّ خيار في مُرشِّح الحالة أيضًا، فمطابقته تلتقط عنصرين وتسقط في
    // ‏الوضع الصارم. عنوان العدّاد «بلاغات مفتوحة» — مختلف عمدًا لهذا السبب وللوضوح.
    await expect(page.getByText("بلاغات مفتوحة")).toBeVisible();

    // ‏حارس التشغيل يعيش في قاعدة البيانات (هجرة 0024) ويكتب من خارج التطبيق. البطاقة هي
    // ‏الدليل الوحيد أن نبضاته تصل فعلًا إلى من يقرأ — وإلا فهي مراقبة لا يراها أحد.
    await expect(page.getByText("حارس التشغيل")).toBeVisible();

    // ‏إمّا صفوف وإمّا رسالة الهدوء الصريحة — «لا شيء» بلا أيّهما يعني جدولًا لم يُصيَّر.
    const quiet = page.getByText("لا أخطاء غير مُعالَجة");
    const rows = page.locator("tbody tr");
    expect((await quiet.count()) + (await rows.count()), "لا جدول ولا رسالة فراغ").toBeGreaterThan(0);
  });

  test("الفنّي لا يرى أخطاء النظام — مكدّسات وأسماء مسارات ليست له", async ({ page }) => {
    await loginAs(page, "فني");
    await page.goto("/audit/errors");
    await expect(page.getByRole("heading", { level: 1, name: "أخطاء النظام" })).toHaveCount(0);
  });

  test("مستقبِل أخطاء المتصفّح مغلق أمام غير المسجَّل", async ({ request }) => {
    // ‏كتابة عامة بلا مصادقة تحوّل صندوق الأخطاء نفسه إلى قناة تلويث. الاختبار قراءة
    // ‏فعليًّا: نجاحه يعني أنه لم يُكتب شيء.
    //
    // ⚠️ `maxRedirects: 0` ليس تفصيلًا: الوسيط يعيد غير المسجَّل إلى /login، ولو تُرك
    // ‏Playwright يتبع التحويل لصار الجواب صفحة الدخول — فيمرّ فحصٌ على غياب "ref"
    // ‏حتى لو حُذف حارس الجلسة من المعالِج نفسه. نطالب هنا بالحالة لا بالنصّ.
    const res = await request.post("/api/client-error", {
      data: { message: "e2e-anonymous-probe", where: "e2e" },
      failOnStatusCode: false,
      maxRedirects: 0,
    });
    const status = res.status();
    // ٤٠١ من المعالِج، أو تحويل الوسيط إلى /login. أي ٢٠٠ هنا = كتابة مفتوحة.
    expect([301, 302, 303, 307, 308, 401], `المسار ردّ ${status} على بلاغ من غير مسجَّل`).toContain(status);
    if (status === 401) expect(await res.text()).not.toContain('"ref"');
  });
});

/**
 * ‏المشية على ٣٩٠px — ما لم يره ٣٦٤ اختبارًا ولا ٢٨ فحصًا.
 *
 * ‏صفّ أزرار التقرير كان ٦٢٠px داخل شاشة ٣٨٠px، فوقعت «اعتماد» و«رفض» و«طباعة» خلف
 * ‏الحافة. و`body { overflow-x: hidden }` — حارسٌ أضفتُه سابقًا ضدّ الفيض الأفقي — يحوّل
 * ‏القصّ إلى **حجبٍ تامّ**: لا شريط تمرير يدلّ على وجود شيء هناك. أي أن المهندس لا يستطيع
 * ‏اعتماد تقرير من هاتفه، ولا رسالة خطأ تدلّه على السبب.
 *
 * ‏والمقياس هنا **موضع الزرّ داخل الشاشة** لا عرض المستند: الوثيقة نفسها بمقاس A4 وتُمرَّر
 * ‏داخل إطارها عن قصد، فقياس عرض الصفحة وحده كان سيبقى أخضر بينما الزرّ محجوب.
 */
test.describe("الوصول من الهاتف — زرّ الاعتماد داخل الشاشة", () => {
  test("أزرار قرار التقرير كلّها في متناول الإبهام على ٣٩٠px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "مدير");
    await page.goto("/reports");

    // ‏أوّل `a[href^="/reports/"]` في الصفحة هو زرّ «تقرير جديد» (`/reports/new`) — يُرشَح بالمُعرّف لا بالترتيب.
    const hrefs = (await page.locator('a[href^="/reports/"]').evaluateAll((els) =>
      els.map((e) => (e as HTMLAnchorElement).getAttribute("href") ?? ""),
    )).filter((h) => /^\/reports\/[0-9a-f-]{36}$/.test(h));
    skipUnlessWritable(hrefs.length === 0, "لا تقارير على هذه البيئة");
    await page.goto(hrefs[0]);

    // ‏«اعتماد» على المسوّدة، و«إصدار شهادة اعتماد»/«الشهادة» على المعتمد — أيّها ظهر يُقاس.
    const decision = page.getByRole("button", { name: /^(اعتماد|إصدار شهادة اعتماد)/ })
      .or(page.getByRole("link", { name: "الشهادة" })).first();
    await expect(decision).toBeVisible();

    const vw = page.viewportSize()!.width;
    const box = (await decision.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(vw + 1);

    // ‏وزرّ الطباعة معه: هو مخرج التسليم حين لا يكون الحاسب في الموقع.
    const printBtn = page.getByRole("button", { name: /طباعة/ }).first();
    const pb = (await printBtn.boundingBox())!;
    expect(pb.x).toBeGreaterThanOrEqual(-1);
    expect(pb.x + pb.width).toBeLessThanOrEqual(vw + 1);

    /*
      ‏وهذا ما يُبقي القياسين أعلاه **ذوي معنى**: قياسٌ جامد لموضع زرّ يمرّ أيضًا لو صار
      ‏الشريط أقصر من الشاشة لأي سبب (حُذفت أزرار، تغيّرت الصلاحيات) — فيبقى أخضر بعد أن
      ‏يفقد معناه. فيُقاس أن الضغط الأفقي **قائم فعلًا**: مجموع عروض الأزرار يتجاوز الشاشة
      ‏(أي أن الالتفاف هو ما ينقذ، لا المصادفة)، والشريط مع ذلك يلتفّ في أكثر من سطر.
    */
    const row = await page.evaluate(() => {
      const b = [...document.querySelectorAll("button, a")]
        .find((e) => /^(اعتماد|إصدار شهادة اعتماد|الشهادة)/.test((e.textContent || "").trim()));
      const parent = b?.parentElement;
      if (!parent) return null;
      const kids = [...parent.children].map((c) => c.getBoundingClientRect());
      const sum = kids.reduce((a, r) => a + r.width, 0);
      const lines = new Set(kids.map((r) => Math.round(r.top))).size;
      return { sum, lines, parentWidth: parent.getBoundingClientRect().width };
    });
    expect(row, "تعذّر إيجاد شريط الأزرار").not.toBeNull();
    expect(row!.sum, "مجموع الأزرار لم يعد يتجاوز الشاشة ⇒ القياسات أعلاه صارت بلا معنى").toBeGreaterThan(vw);
    expect(row!.lines, "الشريط لم يلتفّ رغم تجاوز العرض").toBeGreaterThan(1);
  });

});

test.describe("عنوان الصفحة — واسمُ ملفّ الـPDF", () => {
  /**
   * ‏Chrome يقترح `document.title` اسمًا للملفّ عند «حفظ بصيغة PDF». وكانت أربعةَ عشر
   * ‏مسارًا بلا عنوانٍ خاصّ، فتقريرا عميلين مختلفين يُحفظان في مجلّد المهندس باسمٍ واحد.
   *
   * ‏وإخفاق هذه الطبقة **صامت**: خطأٌ مطبعيّ في `generateMetadata`، أو تصديرُها من مسارٍ
   * ‏فوقه `layout.tsx`، وNext يسقط إلى عنوان الأب بلا رسالةٍ ولا إخفاقِ بناء. لا `tsc`
   * ‏يراه ولا `eslint` ولا اختبارُ وحدةٍ على دالّةٍ نقيّة — لأن ما يُختبَر هنا ليس بناءَ
   * ‏النصّ بل **وصولُه إلى المتصفّح**.
   *
   * ‏وعنوانُ الجذر يُقرأ من `src/app/layout.tsx` لا يُنسخ هنا: نسخةٌ مثبَّتة تبلى بصمت
   * ‏عند أوّل تعديلٍ للجذر، فيمرّ الفحص وهو أعمى.
   */
  test("صفحات التفصيل تحمل عنوانًا يخصّ سجلّها — لا عنوان الجذر ولا عنوان جارتها", async ({ page }) => {
    const { readFileSync } = await import("node:fs");
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    const rootTitle = layout.match(/export const metadata[\s\S]*?title:\s*"([^"]+)"/)?.[1];
    // ‏تعذّرُ قراءة خطّ الأساس ليس نجاحًا: كاشفٌ لا يعرف ما يقارن به لا يشهد بشيء.
    expect(rootTitle, "تعذّر استخراج عنوان الجذر من src/app/layout.tsx").toBeTruthy();

    await loginAs(page, "مدير");

    const firstHref = async (list: string, re: RegExp) => {
      await page.goto(list);
      const links = page.locator(`a[href^="${list}/"]`);
      await links.first().waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
      return (await links.evaluateAll((els) =>
        els.map((e) => (e as HTMLAnchorElement).getAttribute("href")!),
      )).find((h) => re.test(h)) ?? null;
    };

    const testHref = await firstHref("/tests", /^\/tests\/[0-9a-f-]{36}$/);
    const reportHref = await firstHref("/reports", /^\/reports\/[0-9a-f-]{36}$/);
    skipUnlessWritable(!testHref, "لا اختبارات في هذه البيئة");

    // ‏الكشف المطبوع في المسار نفسه — وهو الوثيقة التي تُحفَظ PDF فعلًا.
    const routes = [testHref!, `${testHref}/report`, ...(reportHref ? [reportHref] : [])];
    const seen = new Map<string, string>();
    for (const route of routes) {
      await page.goto(route);
      const title = (await page.title()).trim();
      expect(title, `${route} بلا عنوان`).toBeTruthy();
      expect(title, `${route} يرث عنوان الجذر`).not.toBe(rootTitle);
      /*
       * ‏هنا تُقارَن كل الأزواج، بخلاف الكنسة التي ضُيِّقت إلى المسارات المتقاربة وحدها.
       * ‏وهو آمنٌ **بحكم القائمة لا بحكم الحظّ**: الثلاثة أنواعٌ مختلفة («اختبار» ·
       * «كشف اختبار» · «تقرير»)، فلا يتساوى عنوانان إلا بعيب. ⚠️ من يضيف مسارًا رابعًا
       * ‏من النوع نفسه (اختباران مثلًا) يُعيد الإنذارَ الكاذب الذي أُزيل من الكنسة —
       * ‏فليضيّق الشرط هنا كما ضُيِّق هناك: `src/lib/seo/title-faults.mts`.
       */
      expect(seen.get(title) ?? route, `عنوان واحد لمسارين: «${title}»`).toBe(route);
      seen.set(title, route);
    }
  });
});
