import { expect, test } from "@playwright/test";
import { describeWrites } from "./guard";
import { loginAs, openDialog, pickOption } from "./fixtures";

/**
 * ‏**الفاتورة معاملةٌ لها رمزٌ وأثرٌ — كالطلب والتقرير.**
 *
 * ‏الجدول الذي وافق عليه م. حمزة في المحادثة يقول: «كل معاملة (طلب اختبار، تقرير،
 * ‏**فاتورة**) تحصل تلقائياً على رقم تسلسلي فريد + QR Code»، وله سطرٌ خاصّ:
 * ‏«🧾 الفواتير — QR للتحقق من صحة الفاتورة + **بيانات الدفع**»، ويختم بـ«سجل كامل
 * ‏لكل من فتح أو **طبع** الوثيقة».
 *
 * ‏وكانت الفاتورةُ وحدَها خارج الثلاثة كلِّها:
 *   • لا رمز — `zatca_qr` فارغٌ (وZATCA خارج النطاق بأمر المالك) فلا يُطبع مربّعٌ أصلًا.
 *   • لا تصنيف — بادئتُها `INV-` لا `JPR-`، فالماسحُ يردّ «كود غير معروف».
 *   • لا أثر — زرُّ الطباعة بلا معرّف، فتخرج وثيقةٌ ضريبية للعميل بلا سطرٍ في التدقيق.
 *
 * ‏تكتب في القاعدة ⇒ لا تعمل إلا على مرجع مذكور في `E2E_ALLOWED_SUPABASE_REFS`.
 */

describeWrites("الفاتورة — رمزُ تتبّع وأثرُ طباعة", () => {
  test("المحاسب يُنشئ فاتورة، فتحمل رمزًا يُمسح فيفتحها، وطباعتُها تُسجَّل", async ({ page }) => {
    test.setTimeout(240_000);
    // ‏٣٩٠ بكسل: المحاسب على هاتفه، كبقيّة رحلات المال.
    await page.setViewportSize({ width: 390, height: 900 });
    await loginAs(page, "محاسب");

    // ── ١. فاتورة جديدة ──
    const marker = `خدمة اختبار آلية — ${new Date().toISOString().slice(11, 23)}`;
    await page.goto("/finance");
    const dlg = await openDialog(page, "فاتورة جديدة");
    await pickOption(page, "العميل");                       // أوّل عميل متاح
    await dlg.getByPlaceholder("وصف الخدمة").first().fill(marker);
    /*
     * ‏الخانات الرقمية بلا تسمياتٍ مستقلّة (الترويسة صفٌّ واحد فوق الجدول)، فيُرسى
     * ‏على ترتيبها داخل الصفّ: الكمية ثمّ سعر الوحدة ثمّ نسبة الضريبة.
     */
    const nums = dlg.locator('input[type="number"]');
    await nums.nth(0).fill("1");
    await nums.nth(1).fill("1000");
    await dlg.getByRole("button", { name: "إنشاء الفاتورة" }).click();
    await expect(dlg).toBeHidden({ timeout: 60_000 });

    // ── ٢. الرقم التسلسليّ بشكله المعلن ──
    const row = page.getByRole("row").filter({ hasText: marker }).first();
    const link = (await row.count())
      ? row.locator('a[href^="/finance/invoices/"]').first()
      : page.locator('a[href^="/finance/invoices/"]').first();
    await expect(link, "الفاتورة المُنشأة لم تظهر في القائمة").toBeVisible({ timeout: 60_000 });
    const number = (await link.innerText()).trim();
    expect(number, `رقم الفاتورة «${number}» لا يطابق INV-YYYY-NNNNN`).toMatch(/^INV-\d{4}-\d+$/);
    const invoiceHref = (await link.getAttribute("href"))!;

    // ── ٣. الورقة المطبوعة: رمزٌ حاضر، ولا رمزَ زكاةٍ بجانبه ──
    await page.goto(`${invoiceHref}/print`);
    const doc = page.locator("#invoice");
    await expect(doc, "وثيقة الفاتورة لم تُصيَّر").toBeVisible();
    await expect(doc.getByText(number, { exact: false }).first()).toBeVisible();

    const track = doc.getByAltText(`رمز تتبّع الفاتورة ${number}`);
    await expect(track, "الفاتورة تُطبع بلا أيّ رمز").toBeVisible();
    // ‏ولا يجتمعان: مربّعان على فاتورةٍ ضريبية يجعل القارئ يمسح الخطأ ويظنّ أنه
    // ‏تحقّق من الزكاة. فما دام لا رمزَ زكاةٍ، الرمزُ المطبوع واحدٌ يقول ما هو.
    await expect(doc.getByAltText("رمز QR المعتمد من هيئة الزكاة")).toHaveCount(0);
    await expect(doc.getByText("تتبّع داخليّ", { exact: false })).toBeVisible();

    /*
     * ‏**وفاتورةٌ لم يُدفع منها شيء لا تحمل سطرَي دفع.** الغيابُ جزءٌ من السلوك لا
     * ‏صدفةٌ: سطرٌ يقول «المدفوع 0.00» على فاتورةٍ جديدة ضجيجٌ يُقرأ حكمًا.
     */
    await expect(doc.getByText("المدفوع / Paid"), "سطرُ الدفع يظهر على فاتورةٍ بلا دفعة").toHaveCount(0);
    await expect(doc.getByText("المتبقّي / Outstanding")).toHaveCount(0);

    /*
     * ── ٤. دفعةٌ جزئية ⇒ «بيانات الدفع» على الورقة ──
     *
     * ‏سطرُ طلبك في الجدول: «🧾 الفواتير — QR للتحقق من صحة الفاتورة + **بيانات الدفع**».
     * ‏وكان المدفوعُ والمتبقّي داخل التطبيق للمحاسب وحده، فالعميلُ الذي دفع دفعةً يستلم
     * ‏ورقةً تقول الإجمالَ وكأنه لم يدفع. والإجماليُّ هنا ١٠٠٠ + ١٥٪ = ١١٥٠.
     */
    await page.goto(invoiceHref);
    await page.getByRole("button", { name: "تسجيل دفعة" }).click();
    const payDlg = page.getByRole("dialog");
    await payDlg.getByLabel("المبلغ (ر.س)").fill("460");
    await payDlg.getByRole("button", { name: "تسجيل" }).click();
    await expect(payDlg).toBeHidden({ timeout: 60_000 });

    await page.goto(`${invoiceHref}/print`);
    const paid = page.locator("#invoice");
    await expect(paid.getByText("المدفوع / Paid"), "الدفعةُ لا تظهر على الورقة").toBeVisible();
    await expect(paid.getByText("المتبقّي / Outstanding")).toBeVisible();
    // ‏والرقمان محسوبان لا منقولان: ١١٥٠ − ٤٦٠ = ٦٩٠.
    await expect(paid.getByText("460.00", { exact: false }).first()).toBeVisible();
    await expect(paid.getByText("690.00", { exact: false }).first(), "المتبقّي لا يطابق الإجمالي ناقص المدفوع").toBeVisible();

    // ── ٥. مسحُ الرقم يفتح الفاتورة نفسها ──
    await page.goto(`/s/${number}`);
    await expect(page, "مسح رقم الفاتورة لم يفتحها").toHaveURL(new RegExp(`${invoiceHref}$`));

    // ── ٦. الطباعة تُسجَّل — والأثر يُقرأ من سجلّ التدقيق لا من نيّة الزرّ ──
    await page.goto(`${invoiceHref}/print`);
    /*
     * ‏`window.print()` يحجب الخيط في متصفّحٍ حقيقيّ، فيُعطَّل قبل النقر. والمقيس هنا
     * ‏هو ما **يسبقه**: تسجيلُ الطباعة. وهو الترتيب نفسه الذي أُصلح في `PrintButton`
     * ‏(كان يُطلق التسجيل ولا ينتظره، فيموت الطلب مع حجب الطباعة).
     */
    await page.addInitScript(() => { window.print = () => {}; });
    await page.reload();
    await page.getByRole("button", { name: /طباعة \/ PDF/ }).click();
    await expect(page.getByRole("button", { name: /طباعة \/ PDF/ })).toBeEnabled({ timeout: 30_000 });

    await loginAs(page, "مدير");
    await page.goto("/audit");
    /*
     * ‏**الصفُّ لا نصُّ الصفحة.** أوّل صيغةٍ كتبتُها `getByText("طباعة فاتورة").first()`
     * ‏فالتقطت `<option>` داخل مُنتقي «العملية» — عنصرًا مخفيًّا في قائمة تصفية، لا
     * ‏سجلًّا. ومطابقةٌ حرّة على صفحةٍ فيها مُنتقٍ بأسماء العمليات كلِّها تجد اسمَ أيّ
     * ‏عمليةٍ سواءٌ وقعت أم لم تقع.
     */
    /*
     * ‏**ومربوطٌ بهذه الفاتورة بالذات.** صيغةٌ تبحث عن أيّ سطرِ «طباعة فاتورة» تمرّ
     * ‏بسطرٍ خلّفه تشغيلٌ سابق — فتبدو خضراء والطباعةُ في هذا التشغيل لم تُسجَّل.
     * ‏وعمودُ المعرّف يعرض أوّل ثماني خاناتٍ من `entity_id`، فبها يُقيَّد.
     */
    const invoiceId = invoiceHref.split("/").pop()!;
    const auditRow = page
      .getByRole("row")
      .filter({ hasText: "طباعة / حفظ PDF للفاتورة الضريبية" })
      .filter({ hasText: invoiceId.slice(0, 8) })
      .first();
    await expect(
      auditRow,
      "لا سطرَ طباعةٍ للفاتورة في سجلّ التدقيق — الوثيقة خرجت بلا أثر",
    ).toBeVisible({ timeout: 60_000 });
    await expect(auditRow.getByText("طباعة فاتورة"), "السطر بلا تسمية عربية للعملية").toBeVisible();
    await expect(auditRow.getByText("فاتورة", { exact: true }), "السطر لا ينسب الأثر إلى الفواتير").toBeVisible();
  });
});

/**
 * ‏**الحارسُ والمخرجُ معًا — على المسار الذي يمشيه إنسان.**
 *
 * `0035` ‏تمنع الدفعةَ على فاتورةٍ ملغاة **وتمنع إلغاءَ فاتورةٍ عليها دفعات**، ورسالتُها
 * ‏تقول «احذف الدفعات أوّلًا». وحين مشيتُ ذلك المخرج رجع `unknown entity payments`:
 * ‏خريطةُ `app_soft_delete` كانت تُسقط كياناتٍ في كلّ هجرةٍ تُعيد كتابتها، فخمسةُ أزرارِ
 * ‏حذفٍ لم تعمل مرّةً. و`0036` تُصلحها.
 *
 * ‏وانكشف معها أنّ **الإلغاء نفسَه بلا زرّ**: المنتج يعرف الحالة في ثلاثة مواضع ولا
 * ‏يملك طريقًا إليها. فهذه الرحلة تمشي الثلاثة في نسقٍ واحد: منعٌ ⇐ مخرجٌ ⇐ نجاح.
 */
describeWrites("الفاتورة — المنعُ ومخرجُه", () => {
  test("لا تُلغى فاتورةٌ عليها دفعة، وبعد حذفها من صفحتها تُلغى فعلًا", async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 390, height: 900 });
    await loginAs(page, "محاسب");

    const marker = `إلغاء — ${new Date().toISOString().slice(11, 23)}`;
    await page.goto("/finance");
    const dlg = await openDialog(page, "فاتورة جديدة");
    await pickOption(page, "العميل");
    await dlg.getByPlaceholder("وصف الخدمة").first().fill(marker);
    const nums = dlg.locator('input[type="number"]');
    await nums.nth(0).fill("1");
    await nums.nth(1).fill("200");
    await dlg.getByRole("button", { name: "إنشاء الفاتورة" }).click();
    await expect(dlg).toBeHidden({ timeout: 60_000 });

    const row = page.getByRole("row").filter({ hasText: marker }).first();
    const link = (await row.count())
      ? row.locator('a[href^="/finance/invoices/"]').first()
      : page.locator('a[href^="/finance/invoices/"]').first();
    await expect(link).toBeVisible({ timeout: 60_000 });
    const href = (await link.getAttribute("href"))!;

    // ── دفعةٌ عليها ──
    await page.goto(href);
    await page.getByRole("button", { name: "تسجيل دفعة" }).click();
    const payDlg = page.getByRole("dialog");
    await payDlg.getByLabel("المبلغ (ر.س)").fill("50");
    await payDlg.getByRole("button", { name: "تسجيل" }).click();
    await expect(payDlg).toBeHidden({ timeout: 60_000 });

    // ── المنع: الإلغاء يُرفض، ويقول المخرج ──
    await page.getByRole("button", { name: "إلغاء الفاتورة" }).click();
    const cancelDlg = page.getByRole("dialog");
    await cancelDlg.getByLabel("سبب الإلغاء").fill("صدرت لعميل خطأ");
    await cancelDlg.getByRole("button", { name: "تأكيد الإلغاء" }).click();
    await expect(
      page.getByText("احذف الدفعات أوّلًا", { exact: false }),
      "القاعدة سمحت بإلغاء فاتورةٍ عليها دفعة — أو منعت بلا أن تقول المخرج",
    ).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Escape");

    // ── المخرج: زرُّ الحذف **في هذه الصفحة**، لا في تبويبٍ آخر ──
    await page.getByRole("button", { name: "حذف الدفعة" }).first().click();
    const delDlg = page.getByRole("dialog");
    await delDlg.getByRole("button", { name: "نعم، حذف" }).click();
    await expect(delDlg).toBeHidden({ timeout: 60_000 });
    await expect(
      page.getByText("لا مدفوعات."),
      "الدفعة لم تُحذف — وهذا هو `unknown entity payments` عائدًا",
    ).toBeVisible({ timeout: 60_000 });

    // ── وبعده يُلغى فعلًا: لا فاتورةٌ محبوسةٌ إلى الأبد ──
    await page.getByRole("button", { name: "إلغاء الفاتورة" }).click();
    const again = page.getByRole("dialog");
    await again.getByLabel("سبب الإلغاء").fill("صدرت لعميل خطأ");
    await again.getByRole("button", { name: "تأكيد الإلغاء" }).click();
    await expect(again).toBeHidden({ timeout: 60_000 });
    await expect(page.getByText("ملغاة").first(), "الحالة لم تصر «ملغاة»").toBeVisible({ timeout: 60_000 });
    // ‏والسببُ محفوظٌ على الوثيقة لا في نيّة الزرّ.
    await expect(page.getByText("سبب الإلغاء: صدرت لعميل خطأ", { exact: false })).toBeVisible();
    // ‏وزرُّ الدفعة يختفي: الحكمُ نفسُه في الواجهة والخادم والقاعدة.
    await expect(page.getByRole("button", { name: "تسجيل دفعة" })).toHaveCount(0);
  });
});
