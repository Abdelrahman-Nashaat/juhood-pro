import { expect, test } from "@playwright/test";
import { describeWrites } from "./guard";
import { loginAs, clickAndExpectToast, clearToasts, pickOption, openDialog } from "./fixtures";

/**
 * ‏العمود الفقري للمختبر: **إدخال ← تاريخ تنفيذ ← أجهزة معايرة ← اعتماد ← شهادة ← تحقّق
 * ‏عام ← تقرير.** هذه هي الرحلة التي يعيش عليها عمل جهود فعلًا، ولم تكن تُنفَّذ آليًّا في
 * ‏أي بيئة — لا لأنها متروكة، بل لأن كل ما يليها كان يرتدّ إلى «لا اختبار معتمد في هذه
 * ‏البيئة» فيُقرأ نقصَ بيانات.
 *
 * ‏والقياس الذي أنشأها: تشغيل staging طبع ثمانية تخطّيات، أربعة منها (اختبار معتمد،
 * ‏شهادة، كشف مُشهَّد، تقرير) **معلَّقة كلّها على هذه السلسلة**. سلسلةٌ واحدة تفتح أربعة.
 *
 * ‏**الترتيب مقصود:** اسم الملفّ يسبق `borehole-spt` و`smoke` أبجديًّا، وPlaywright يرتّب
 * ‏ملفّات الاختبار بمسارها والعامل واحد (`workers: 1`)، فتوجد البيانات قبل من يقرؤها.
 *
 * ‏وإن تعطّل ذلك يومًا — ملفٌّ جديد يسبقها، أو `--grep` يستثنيها، أو أخفقت هي — فمن يقرؤها
 * ‏**يحمرّ ولا يتخطّى**: `skipUnlessWritable` في `guard.ts` يجعل غياب البيانة إخفاقًا على
 * ‏بيئة الكتابة (حيث السلسلة تضمنها) وتخطّيًا على الإنتاج وحده (حيث قد لا توجد بعد).
 * ‏والانحدار الصامت هنا كان سيعيد الأربعةَ إلى «متخطّاة» ويُقرأ أخضر — وهو بعينه ما
 * ‏أُنشئت هذه السلسلة لإزالته.
 *
 * ‏**الأرقام من مثال ASTM D1556 المشغول** المثبت في `field_density.golden.test.ts`
 * ‏(حجم الحفرة 1000 سم³ ← ρt=2.118 ← ρd=1.941 ← RC=98.1٪). ليست قياسًا مُختلَقًا يُنسب
 * ‏إلى موقع، ولا نتيجةً «مريحة» اختِيرت لتمرّ: هي القيم التي يتحقّق منها المحرّك أصلًا،
 * ‏فإن انحرف الحساب ظهر هنا بالضبط كما يظهر في اختبار الوحدة.
 */

/** مثال D1556 المشغول — مصدره الاختبار الذهبي في المستودع، لا قياسٌ مُصطنع. */
const D1556 = {
  wetSoil: "2118",        // WET SOIL WT. (جم)
  jarBefore: "2500",      // JAR + CONE BEFORE
  jarAfter: "500",        // JAR + CONE AFTER  ⇒ المستهلك 2000
  conePlate: "500",       // SAND IN CONE + PLATE ⇒ في الحفرة 1500 جم
  sandDensity: "1.5",     // كثافة الرمل المعايرة ⇒ الحجم 1000 سم³
  w: "9.1",               // نسبة الرطوبة
  mdd: "1.978",           // MDD المرجعية
  requiredRc: "95",
  expect: { volume: "1000", dryDensity: "1.941", rc: "98.1" },
};

describeWrites("الاعتماد ← الشهادة ← التحقّق ← التقرير", () => {
  test("رحلة الكثافة الحقلية كاملة: فنّي يُدخل، مدير يعتمد ويُصدر، والعميل يتحقّق", async ({ page }) => {
    test.setTimeout(240_000);

    // ── ١. الفنّي يُنشئ الاختبار مربوطًا بطلب ──
    /*
     * ‏الربط بطلب ليس تفصيلًا: لقطة الأطراف على الشهادة تُقرأ من الطلب، فاختبارٌ بلا طلب
     * ‏يُصدر شهادةً بلا اسم عميل — تمرّ البوّابة وتخرج وثيقةٌ ناقصة حيث يهمّ.
     */
    await loginAs(page, "فني");
    const marker = `كثافة حقلية آلية — ${new Date().toISOString().slice(11, 23)}`;
    await page.goto("/tests");
    // ‏`openDialog` لا `click` مباشرة: الزرّ موجود في HTML الخادم قبل أن تُركّب React
    // ‏مُعالِجه، ونقرة مبكّرة تصيب زرًّا بلا سلوك فلا يحدث شيء.
    const dlg = await openDialog(page, "اختبار جديد");
    await pickOption(page, "نوع الاختبار", "الكثافة الحقلية");
    await pickOption(page, "الطلب");                       // أوّل طلب متاح — أيّها كان صالحًا
    await dlg.getByLabel("وصف العينة").fill(marker);
    await clickAndExpectToast(page, dlg.getByRole("button", { name: "إنشاء" }), "success");
    await page.waitForURL(/\/tests\/[0-9a-f-]{36}$/);
    const testUrl = page.url();

    // ── ٢. كشف المخروط الرملي ──
    await page.getByLabel(/^وزن التربة الرطبة/).fill(D1556.wetSoil);
    await page.getByLabel(/^الوعاء \+ المخروط قبل/).fill(D1556.jarBefore);
    await page.getByLabel(/^الوعاء \+ المخروط بعد/).fill(D1556.jarAfter);
    await page.getByLabel(/^رمل المخروط \+ القاعدة/).fill(D1556.conePlate);
    await page.getByLabel(/^كثافة الرمل المعايرة/).fill(D1556.sandDensity);
    await page.getByLabel(/^أو: نسبة الرطوبة مباشرة/).fill(D1556.w);
    await page.getByLabel("MDD القصوى (جم/سم³)").fill(D1556.mdd);
    await page.getByLabel("نسبة الدك المطلوبة (%)").fill(D1556.requiredRc);

    // ‏القيم المحسوبة تُقرأ من الجدول قبل الحفظ: الحساب في المتصفّح يجب أن يطابق الخادم.
    const sheet = page.locator("table").first();
    await expect(sheet, "حجم الحفرة المحسوب انحرف عن مثال D1556").toContainText(D1556.expect.volume);
    await expect(sheet, "الكثافة الجافة انحرفت").toContainText(D1556.expect.dryDensity);
    await expect(sheet, "نسبة الدك انحرفت").toContainText(D1556.expect.rc);

    await clickAndExpectToast(page, page.getByRole("button", { name: "إكمال الإدخال" }), "success");

    // ── ٣. تاريخ التنفيذ — مرساة بوّابة المعايرة، وبدونه لا شهادة ──
    await page.getByRole("button", { name: "تعديل تاريخ التنفيذ" }).click();
    // ‏«حفظ» مجرَّدة تتكرّر في الصفحة (الأجهزة، مسوّدة الكشف)، فيُرسى النطاق على الحقل
    // ‏نفسه لا على النصّ: زرٌّ يحمل الاسم نفسه في بطاقة أخرى يجعل الاختبار يقيس غير ما يقول.
    const dateBox = page.locator("#performed-date").locator("xpath=..");
    await dateBox.getByRole("button", { name: "اليوم" }).click();
    await clickAndExpectToast(page, dateBox.getByRole("button", { name: "حفظ", exact: true }), "success", "تاريخ التنفيذ");

    // ── ٤. ربط الأجهزة المعايرة (ميزان + مخروط رملي) ──
    /*
     * ‏الفئتان هنا هما بالضبط ما يطلبه `REQUIRED_EQUIPMENT.field_density`. وحين كانت
     * ‏فئات البذرة خارج قائمة المنتج (`spt`/`molds`) لم يكن أيّ ربط يُشبع المتطلَّب، فبقيت
     * ‏بوّابة الإصدار مغلقة على staging إلى الأبد — بلا خطأ أحمر، بتخطٍّ أخضر.
     */
    const eqCard = page.getByTestId("equipment-card");
    for (const code of ["EQ-ST-01", "EQ-ST-05"]) {
      await eqCard.locator("label").filter({ hasText: code }).locator('input[type="checkbox"]').check();
    }
    await clickAndExpectToast(page, eqCard.getByRole("button", { name: "حفظ الأجهزة" }), "success");
    await expect(
      eqCard.getByText("لا معايرة سارية يوم التنفيذ").or(eqCard.getByText("غير مربوط")),
      "متطلّب لم يُستوفَ رغم ربط الجهازين — بوّابة المعايرة ستمنع الإصدار",
    ).toHaveCount(0);

    // ── ٥. المدير يعتمد ──
    await loginAs(page, "مدير");
    await page.goto(testUrl);
    await clickAndExpectToast(page, page.getByRole("button", { name: "اعتماد", exact: true }), "success", "اعتماد");

    // ── ٦. إصدار الشهادة ──
    /*
     * ‏الزرّ يُعطَّل ويكتب أسبابه حين تُغلق بوّابة. فإن كان معطَّلًا هنا فالسبب مقروء في
     * ‏الصفحة نفسها — وهو أنفع بكثير من «انتهت المهلة» على زرّ لا يُنقر.
     */
    const issue = page.getByRole("button", { name: "إصدار شهادة اعتماد" });
    await expect(issue, "زرّ الإصدار غائب — الاختبار لم يُعتمد أو الصفحة تغيّرت").toBeVisible();
    if (!(await issue.isEnabled())) {
      const why = await page.getByText("لا يمكن الإصدار بعد:").locator("xpath=..").innerText();
      throw new Error(`بوّابة إصدار الشهادة مغلقة على بيئة الاختبار:\n${why}`);
    }
    await clearToasts(page);
    await issue.click();
    await page.waitForURL(/\/certificates\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    // ‏`.first()` لأن الرقم صار يُطبع مرّتين على الوثيقة: في خانة «رقم الشهادة»
    // ‏وفي سطر التحقّق الجديد «أو أدخل الرقم … على <النطاق>». والتوكيد هنا
    // ‏«للشهادة رقم متسلسل ظاهر» لا «يظهر مرّة واحدة» — والتكرار مقصود.
    await expect(page.getByText(/JPR-CERT-\d{4}-\d+/).first(), "الشهادة بلا رقم متسلسل").toBeVisible();
    await expect(page.getByText("تاريخ تنفيذ الاختبار"), "الشهادة بلا تاريخ تنفيذ (ISO 17025 §7.8.2.1)").toBeVisible();

    // ── ٧. ما يراه العميل: الكشف المطبوع ثم صفحة التحقّق العامة ──
    await page.goto(`${testUrl}/report`);
    // ‏الرمز يُقرأ من العنصر الحامل له لا من سطرٍ مطبوع: `data-verify-url` هي عين
    // ‏السلسلة التي شُفِّرت في الصورة (`certQrPayload`)، والورقة صارت تحمل تعليمةً
    // ‏للإنسان بدل أربعين خانةً سداسية.
    const qrImg = page.locator("img[data-verify-url]").first();
    await expect(qrImg, "الكشف المُشهَّد بلا رمز تحقّق").toBeVisible();
    await expect(page.getByText("امسح للتحقّق").first(), "الرمز المطبوع بلا تسمية تقول ما هو").toBeVisible();
    const printed = (await qrImg.getAttribute("data-verify-url")) ?? "";
    // ‏الرقم المتسلسل على الورقة = سطح تعداد؛ الرمز المبهم هو الصحيح.
    expect(printed, "الكشف المطبوع يحمل الرقم المتسلسل لا الرمز المبهم").not.toContain("JPR-CERT-");
    const token = printed.match(/\/verify\/([0-9a-f]{24,})/)?.[1];
    expect(token, "تعذّر استخراج رمز التحقّق من الرمز المطبوع").toBeTruthy();

    /*
     * ‏صفحة التحقّق تُفتح في **سياق بلا جلسة**: هذا ما يراه العميل الماسح للـQR فعلًا،
     * ‏وفتحُها بجلسة مديرٍ كان سيخفي أي اعتماد على تسجيل الدخول.
     */
    const anon = await page.context().browser()!.newContext({ locale: "ar-SA" });
    try {
      const guest = await anon.newPage();
      await guest.goto(`${new URL(page.url()).origin}/verify/${token}`);
      await expect(guest.getByText("العميل"), "صفحة التحقّق لا تعرض حقل العميل").toBeVisible();
      await expect(
        guest.getByText("عميل بيئة الاختبار"),
        "الشهادة صدرت بلا اسم عميل — الاختبار غير مربوط بطلب (ISO 17025 §7.8.2.1)",
      ).toBeVisible();
    } finally {
      await anon.close();
    }

    // ── ٨. تقرير — الوثيقة التي تُسلَّم، وعليها يقع قرار الاعتماد من الهاتف ──
    await page.goto("/reports/new");
    await clickAndExpectToast(page, page.getByRole("button", { name: /إنشاء ومتابعة التحرير/ }), "success");
    await page.waitForURL(/\/reports\/[0-9a-f-]{36}\/edit$/, { timeout: 30_000 });

    // ── ٩. شروط ما بعد الرحلة تُقاس، لا تُفترض ──
    /*
     * ‏سلسلةٌ تنكسر في منتصفها تترك من بعدها يتخطّى بصمت فتُقرأ المجموعة خضراء — وهو نفس
     * ‏العطب الذي أنشأ هذا الملفّ. فتُقاس هنا صراحةً: شهادة موجودة، وتقرير موجود.
     */
    await page.goto("/certificates");
    await expect(
      page.locator('a[href^="/certificates/"]').first(),
      "لا شهادة في القائمة بعد إصدارها — من يلي هذه الرحلة سيتخطّى بصمت",
    ).toBeVisible();

    await page.goto("/reports");
    const reportLinks = page.locator('a[href^="/reports/"]');
    await expect(reportLinks.first()).toBeVisible();
    const real = (await reportLinks.evaluateAll((els) =>
      els.map((e) => (e as HTMLAnchorElement).getAttribute("href") ?? ""),
    )).filter((h) => /^\/reports\/[0-9a-f-]{36}$/.test(h));
    expect(real.length, "لا تقرير في القائمة بعد إنشائه").toBeGreaterThan(0);
  });

  /*
   * ‏الطرف الذي تصدر له الشهادة — العنصر الذي **لا** تمنعه بوّابة المعايرة ويوجبه
   * ‏ISO 17025 §7.8.2.1(e).
   *
   * ‏اسم العميل يصل إلى لقطة الشهادة عبر `tests.request_id` وحده، ونافذة إنشاء الاختبار
   * ‏تختار «بدون ربط بطلب» **افتراضًا**. فالمسار الأسهل يُنتج شهادةً بلا عميل: تمرّ
   * ‏البوّابة، وتحذف صفحةُ التحقّق العامة صفَّ العميل بصمت، فتبدو الوثيقة سليمة وهي ناقصةٌ
   * ‏عنصرًا واجبًا. قِيس على الإنتاج: `JPR-CERT-2026-00014` سارية ولقطتها بلا عميل.
   *
   * ‏و`request_id` كان يُكتب عند الإنشاء وحده — فلا سبيل إلى الإصلاح بعدها. الرفض عند
   * ‏الإصدار وحده كان سيصنع طريقًا مسدودًا (عطبُ `traceability-edit.ts` نفسه)، فالعلاج:
   * ‏يُقال النقص حيث يُرى، ومعه وسيلة رفعه.
   */
  test("اختبار بلا طلب يُعلن نقص طرف الشهادة — ويُربط من مكانه", async ({ page }) => {
    test.setTimeout(120_000);
    await loginAs(page, "فني");

    const marker = `بلا طلب — ${new Date().toISOString().slice(11, 23)}`;
    await page.goto("/tests");
    const dlg = await openDialog(page, "اختبار جديد");
    await pickOption(page, "نوع الاختبار", "محتوى الرطوبة");
    // ‏«الطلب» يُترك على قيمته الافتراضية عمدًا — هذا هو المسار الأسهل الذي يسلكه الفنّي.
    await dlg.getByLabel("وصف العينة").fill(marker);
    await clickAndExpectToast(page, dlg.getByRole("button", { name: "إنشاء" }), "success");
    await page.waitForURL(/\/tests\/[0-9a-f-]{36}$/);

    const info = page.getByText("لن تحمل الشهادة اسم العميل");
    await expect(info, "اختبار بلا طلب لا يقول شيئًا عن نقص طرف الشهادة").toBeVisible();
    await expect(page.getByText("7.8.2.1"), "النقص لا يُسمّي المعيار الذي يوجبه").toBeVisible();

    // ‏ووسيلة الرفع تعمل فعلًا — نقصٌ يُقال بلا سبيلٍ إلى رفعه شكوى لا إصلاح.
    await page.getByRole("button", { name: "ربط الاختبار بطلب خدمة" }).click();
    await pickOption(page, "طلب الخدمة");
    await clearToasts(page);
    await page.getByRole("button", { name: "حفظ", exact: true }).click();
    await expect(
      page.getByRole("link", { name: /^JPR-\d{4}-\d{5}/ }),
      "الربط لم يظهر في بطاقة معلومات الاختبار",
    ).toBeVisible();
    await expect(info, "تحذير نقص الطرف بقي بعد الربط").toBeHidden();
  });
});
