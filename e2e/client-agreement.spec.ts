import { expect, test } from "@playwright/test";
import { describeWrites } from "./guard";
import { loginAs } from "./fixtures";

/**
 * ‏**المبلغ المتّفق عليه — يراه المحاسب ولا يراه الفنّي.**
 *
 * ‏طلبُ المالك عبر واتساب نصًّا: «المبلغ يظهر للمحاسب فقط». والحجبُ مفروضٌ بـRLS على
 * `client_agreements` ‏(الهجرة 0033)، وهو مُثبَتٌ في القاعدة بانتحال ادّعاء الدخول.
 * ‏وهذا الاختبار يُثبت الطرف الآخر: أنّ **الإنسان** يصل إلى الخانة ويحفظ فيها فعلًا،
 * ‏وأنّ الفنّيّ لا يجد لها بابًا أصلًا.
 *
 * ‏بعرض ٣٩٠ بكسل: المحاسب على هاتفه.
 */

describeWrites("المبلغ المتّفق عليه مع العميل", () => {
  test("‏المحاسب يحفظ المبلغ ويرى المتبقّي — والفنّي لا يرى التبويب أصلًا", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 900 });

    // ── ١. الفنّي: لا باب ──
    await loginAs(page, "فني");
    await page.goto("/clients");
    const firstClient = page.locator('a[href^="/clients/"]').first();
    await firstClient.click();
    await page.waitForURL(/\/clients\/[0-9a-f-]{36}/, { timeout: 60_000 });
    const clientUrl = page.url();
    await expect(page.getByRole("tab", { name: /الحساب المالي/ })).toHaveCount(0);

    // ── ٢. المحاسب: يحفظ المبلغ وعدد الأقساط ──
    await loginAs(page, "محاسب");
    await page.goto(clientUrl);
    await page.getByRole("tab", { name: /الحساب المالي/ }).click();

    const amount = 45000 + (Date.now() % 1000);
    /*
     * ‏يُرسَى على البطاقة نفسها: زرُّ «تعديل» في ترويسة الصفحة يفتح بيانات العميل، ومطابقةٌ
     * ‏عامّة على الاسم كانت تلتقطه هو — فيبقى الاختبار أخضر وهو يختبر شيئًا آخر.
     */
    const card = page.locator("div").filter({ hasText: /^المبلغ المتّفق عليه/ }).first();
    await card.getByRole("button", { name: /^(إضافة|تعديل)$/ }).click();
    await page.getByLabel("المبلغ (ريال)").fill(String(amount));
    await page.getByLabel("عدد الأقساط (اختياري)").fill("4");
    await page.getByRole("button", { name: "حفظ" }).click();

    // ‏الرقم يعود من القاعدة بعد الحفظ — لا من حالة الشاشة.
    await expect(page.getByText("المتّفق عليه")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(/عدد الأقساط المتّفق عليه/)).toBeVisible();
    // ‏نفس تنسيق `formatSAR` — أرقامٌ لاتينية بفاصلة آلاف، كبقيّة بطاقات المال.
    const shown = amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    await expect(page.getByText(shown, { exact: false }).first()).toBeVisible();

    // ‏والفارق يُقال صراحةً: مبلغٌ اتُّفق عليه ولم تُفتح له فاتورة.
    await expect(page.getByText(/لم تُفتح فاتورة بـ/)).toBeVisible();

    // ── ٣. تنظيف: يُعاد العميل إلى ما كان عليه ──
    await card.getByRole("button", { name: "تعديل" }).click();
    await page.getByRole("button", { name: /حذف المبلغ/ }).click();
    await expect(page.getByText(/لم يُسجَّل مبلغٌ متّفق عليه/)).toBeVisible({ timeout: 60_000 });
  });
});
