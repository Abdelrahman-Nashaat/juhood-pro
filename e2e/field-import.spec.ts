import { expect, test } from "@playwright/test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describeWrites } from "./guard";
import { loginAs } from "./fixtures";
import { buildFieldTemplateWorkbook } from "../src/lib/field-import/workbook";
import { TEMPLATE_SHEETS } from "../src/lib/field-import/template";

/**
 * ‏**رحلةُ الفنيّ الحقيقية:** ينزّل القالب، يعبّئه في الموقع، يرفعه — فتُنشأ الفحوص محسوبة.
 *
 * ‏هذه هي طلبُ م. حمزة عبر واتساب («التقرير يتولّد تلقائيًّا من البيانات المرفوعة من
 * ‏الموقع»)، وكان في النظام نصفُها: قالبٌ يُنزَّل ومحوِّلٌ يُحوِّل، ولا شيء يقرأ الملفّ
 * ‏العائد. واختبارُ الوحدة يُثبت أنّ القراءة صحيحة؛ **وحده هذا** يُثبت أنّ الإنسان يصل
 * ‏إليها — أنّ الزرّ موجود، وأنّ المعاينة تسبق الكتابة، وأنّ الفحص المُنشأ يفتح محسوبًا.
 *
 * ‏وبعرض ٣٩٠ بكسل: الفنيّ في الموقع على هاتفه لا على شاشة ٢٧ بوصة.
 */

/** ‏نقطةُ كثافةٍ حقلية بأرقامٍ حقيقية من كشف الكحيلي، برقم نقطةٍ فريد لكلّ تشغيل. */
function filledTemplate(pointNo: string) {
  const wb = buildFieldTemplateWorkbook();
  const sheet = TEMPLATE_SHEETS.find((s) => s.testKey === "field_density")!;
  const ws = wb.getWorksheet(sheet.titleAr)!;
  ws.addRow(sheet.exampleRows[0].map((v, i) => (i === 0 ? pointNo : v)));
  const dir = mkdtempSync(join(tmpdir(), "jpro-field-"));
  const file = join(dir, "field.xlsx");
  return { wb, file };
}

describeWrites("رفع ورقة الحقل ← فحوص محسوبة", () => {
  test("‏القالب يُعبَّأ ويُرفع فيُنشئ فحصًا محسوبًا — بعرض ٣٩٠", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "فني");

    const pointNo = `AUTO-${Date.now().toString().slice(-6)}`;
    const { wb, file } = filledTemplate(pointNo);
    writeFileSync(file, Buffer.from(await wb.xlsx.writeBuffer()));

    await page.goto("/tests");
    await page.getByRole("button", { name: "رفع بيانات الحقل" }).click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByText("رفع ورقة الحقل المعبّأة")).toBeVisible();

    await dlg.locator("#field-file").setInputFiles(file);
    await dlg.getByRole("button", { name: /اقرأ الملفّ/ }).click();

    // ‏المعاينة تسبق الكتابة، وتقول صراحةً كم صفَّ مثالٍ تُخطَّى — لا استيرادَ قياسٍ لم يقع.
    await expect(dlg.getByText("ما سيُنشأ — لم يُكتب شيءٌ بعد")).toBeVisible({ timeout: 60_000 });
    await expect(dlg.getByText(/الكثافة الحقلية/)).toBeVisible();
    await expect(dlg.getByText(/تُخطِّي \d+ صفَّ مثال/)).toBeVisible();

    await dlg.getByRole("button", { name: /^أنشئ \d+ فحص/ }).click();
    await expect(dlg.getByText(/تمّ الاستيراد/)).toBeVisible({ timeout: 60_000 });

    // ‏الفحصُ يُفتح ويُرى محسوبًا — لا مجرّد صفٍّ في القاعدة.
    await dlg.getByRole("link", { name: /الكثافة الحقلية/ }).click();
    await page.waitForURL(/\/tests\/[0-9a-f-]{36}/, { timeout: 60_000 });
    await expect(page.getByText("نسبة الدك").first()).toBeVisible({ timeout: 60_000 });

    /*
     * ‏وحالتُه «قيد الإدخال» لا «مكتمل»: القالب لا يحمل تاريخ التنفيذ، ولا يُختلق تاريخ.
     * ‏هذه ليست نقصًا في الاستيراد بل شرطُ ألّا تُخترَع واقعةُ قياس.
     */
    await expect(page.getByText("قيد التنفيذ").first()).toBeVisible();
  });
});
