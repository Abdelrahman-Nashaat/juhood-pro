import { expect } from "@playwright/test";
import { smokeTest as test } from "./guard";
import { loginAs, openDialog } from "./fixtures";

/**
 * رحلات قراءة فقط — آمنة على أي بيئة بما فيها الإنتاج، فهي بوّابة النشر الوحيدة
 * التي تعمل قبل وجود staging.
 */

test.describe("الدخول والتنقّل", () => {
  test("منتقي الأدوار يُدخل مديرًا إلى لوحة التحكم", async ({ page }) => {
    await loginAs(page, "مدير");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("كل صفحة رئيسية تفتح بلا خطأ في الطرفية", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));

    await loginAs(page, "مدير");

    const routes = [
      "/start", "/dashboard", "/requests", "/clients", "/projects", "/certificates",
      "/samples", "/boreholes", "/tests", "/equipment", "/reports",
      "/archive", "/finance", "/employees", "/audit", "/settings",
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

test.describe("صفحة «ابدأ من هنا» — أول ما يراه المالك", () => {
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

test.describe("فحص الصحّة", () => {
  test("‏/api/health يردّ ok ويثبت وصول القاعدة", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status(), "الصحّة ليست ٢٠٠ — القاعدة غير قابلة للوصول").toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.db).toBe(true);
    // لا يكشف شيئًا: أي مفتاح غير المتوقَّع تسريبٌ محتمل.
    expect(Object.keys(body).sort()).toEqual(["checked_at", "db", "deployment", "latency_ms", "status"]);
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
