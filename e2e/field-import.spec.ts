import { expect, test } from "@playwright/test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describeWrites } from "./guard";
import { loginAs } from "./fixtures";
import { buildFieldTemplateWorkbook } from "../src/lib/field-import/workbook";
import { ATTERBERG_SHEET, CBR_SHEET, PLATE_LOAD_SHEET, SIEVE_SHEET, TEMPLATE_SHEETS } from "../src/lib/field-import/template";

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

/**
 * ‏كتابةُ قيمةٍ في كتلة «بيانات الكشف»: المفتاحُ الآليّ في العمود الثالث والقيمةُ في الثاني.
 *
 * ‏ولا بدّ منها في كلّ رحلة: كتلةٌ لم تُمَسّ تعني قيمَ المثال، والمستوردُ يرفضها — لأنّ
 * ‏من كتب قراءاته ونسي الكتلة كان يستورد كثافةً قصوى ونسبةَ دكٍّ من مثالٍ لا من بروكتور.
 */
function setHeader(ws: import("exceljs").Worksheet, key: string, value: string | number) {
  ws.eachRow((row) => {
    if (String(row.getCell(3).value ?? "").trim() === key) row.getCell(2).value = value;
  });
}

/** ‏نقطةُ كثافةٍ حقلية بأرقامٍ حقيقية من كشف الكحيلي، برقم نقطةٍ فريد لكلّ تشغيل. */
function filledTemplate(pointNo: string) {
  const wb = buildFieldTemplateWorkbook();
  const sheet = TEMPLATE_SHEETS.find((s) => s.testKey === "field_density")!;
  const ws = wb.getWorksheet(sheet.titleAr)!;
  setHeader(ws, "description", `دمك دفان — رحلة ${pointNo}`);
  setHeader(ws, "location", `موقع الاختبار ${pointNo}`);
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

  /**
   * ‏**ورقةٌ واحدة تحمل ثلاثة فحوصٍ من أنواعٍ مختلفة.**
   *
   * ‏القالب صار ستّ أوراق؛ والفنيّ في الموقع الواحد يأخذ عيّنةً يجري عليها التدرّج
   * ‏والحدود وCBR. فالرحلةُ الحقيقية ليست ورقةً واحدة بل مصنَّفًا فيه ما عمِله اليوم —
   * ‏ورفعةٌ واحدة تُنشئ الثلاثة، وكلٌّ منها بعيّنته.
   *
   * ‏ومعها ما لا يُقبل: خانةُ «مغمورة؟» في CBR فارغةً تُرفَض ورقتُها ويُقال السبب في
   * ‏المعاينة — لأنّ فراغَها يُطبع على الكشف «غير مغمورة»، وهي واقعةٌ لم يقلها أحد.
   */
  test("‏مصنَّفٌ بأربع أوراق ⇐ أربعةُ فحوص — وورقةٌ تُرفض بسببها المكتوب", async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "فني");

    const wb = buildFieldTemplateWorkbook();
    const stamp = Date.now().toString().slice(-6);
    const add = (titleAr: string, rows: (string | number | null)[][]) => {
      const ws = wb.getWorksheet(titleAr)!;
      // ‏الفنيّ يكتب بيانات كشفه أوّلًا — وبدونها تُرفض الورقة عن حقّ.
      setHeader(ws, "description", `${titleAr} — رحلة ${stamp}`);
      setHeader(ws, "location", `موقع ${stamp}`);
      for (const r of rows) ws.addRow(r);
    };
    // ‏أرقامٌ ليست أرقامَ المثال: صفُّ المثال لا يُستورد، فلو كُتب لمرّ الاختبار على فراغ.
    add(SIEVE_SHEET.titleAr, [
      ["#4", 4.75, 30], ["#10", 2.0, 45], ["#40", 0.425, 130], ["#200", 0.075, 42], ["القاع", 0, 20],
    ]);
    add(ATTERBERG_SHEET.titleAr, [
      ["LL", 16, 20.0, 61.5, 50.0], ["LL", 26, 20.0, 60.4, 50.0], ["LL", 34, 20.0, 59.8, 50.0],
      ["PL", null, 18.0, 45.0, 40.0], ["PL", null, 19.0, 47.0, 42.0],
    ]);
    add(CBR_SHEET.titleAr, [[0, 0, null], [2.54, 6.5, null], [5.08, 8.6, null]]);
    /*
     * ‏وقرصُ التحميل: الصفُّ فترةٌ زمنية لا مرحلة، فثلاثُ مراحلَ في تسعة صفوف.
     * ‏وقيمُ المرحلة تُكتب في أوّل صفوفها وحده — كما يفعل الفنيّ على الورق.
     */
    add(PLATE_LOAD_SHEET.titleAr, [
      ["تحميل", "A", 6.0, 10.0, null, "0:30", 0.5, 1.1, 1.3, null, null],
      ["تحميل", "A", null, null, null, "3:00", 3, 1.2, 1.4, null, null],
      ["تحميل", "A", null, null, null, "6:00", 6, 1.25, 1.45, null, null],
      ["تحميل", "B", 12.0, 20.0, null, "0:30", 0.5, 2.4, 2.6, null, null],
      ["تحميل", "B", null, null, null, "3:00", 3, 2.5, 2.7, null, null],
      ["تحميل", "B", null, null, null, "6:00", 6, 2.55, 2.75, null, null],
      ["تحميل", "C", 18.0, 30.0, null, "0:30", 0.5, 3.9, 4.1, null, null],
      ["تحميل", "C", null, null, null, "3:00", 3, 4.0, 4.2, null, null],
      ["تحميل", "C", null, null, null, "6:00", 6, 4.05, 4.25, null, null],
    ]);

    const dir = mkdtempSync(join(tmpdir(), "jpro-field-multi-"));
    const file = join(dir, "multi.xlsx");
    writeFileSync(file, Buffer.from(await wb.xlsx.writeBuffer()));

    await page.goto("/tests");
    await page.getByRole("button", { name: "رفع بيانات الحقل" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.locator("#field-file").setInputFiles(file);
    await dlg.getByRole("button", { name: /اقرأ الملفّ/ }).click();
    await expect(dlg.getByText("ما سيُنشأ — لم يُكتب شيءٌ بعد")).toBeVisible({ timeout: 60_000 });

    for (const t of [SIEVE_SHEET.titleAr, ATTERBERG_SHEET.titleAr, CBR_SHEET.titleAr, PLATE_LOAD_SHEET.titleAr]) {
      await expect(dlg.getByText(t, { exact: false }).first()).toBeVisible();
    }

    await dlg.getByRole("button", { name: /^أنشئ 4 فحص/ }).click();
    await expect(dlg.getByText(/تمّ الاستيراد/)).toBeVisible({ timeout: 120_000 });

    // ‏التدرّج يُفتح محسوبًا: معامل الانتظام رقمٌ لا خانةٌ فارغة.
    await dlg.getByRole("link", { name: new RegExp(SIEVE_SHEET.titleAr) }).click();
    await page.waitForURL(/\/tests\/[0-9a-f-]{36}/, { timeout: 60_000 });
    await expect(page.getByText(/معامل الانتظام|Cu/).first()).toBeVisible({ timeout: 60_000 });

    // ── والورقةُ التي تُرفَض: «مغمورة؟» فارغةً ──
    const wb2 = buildFieldTemplateWorkbook();
    const ws2 = wb2.getWorksheet(CBR_SHEET.titleAr)!;
    // ‏كتلةٌ معبَّأةٌ بيد الفنيّ، وخانةُ «مغمورة؟» وحدها فارغة — فالرفضُ لسببها هي.
    setHeader(ws2, "description", `CBR — رحلة ${stamp}`);
    setHeader(ws2, "location", `موقع ${stamp}`);
    setHeader(ws2, "soaked", "");
    for (const r of [[0, 0, null], [2.54, 6.5, null], [5.08, 8.6, null]]) ws2.addRow(r);
    const file2 = join(dir, "unanswered.xlsx");
    writeFileSync(file2, Buffer.from(await wb2.xlsx.writeBuffer()));

    await page.goto("/tests");
    await page.getByRole("button", { name: "رفع بيانات الحقل" }).click();
    const dlg2 = page.getByRole("dialog");
    await dlg2.locator("#field-file").setInputFiles(file2);
    await dlg2.getByRole("button", { name: /اقرأ الملفّ/ }).click();
    await expect(dlg2.getByText(/مغمورة؟/)).toBeVisible({ timeout: 60_000 });
    // ‏ولا زرَّ إنشاءٍ أصلًا: لا ورقةَ صالحة في الملفّ.
    await expect(dlg2.getByRole("button", { name: /^أنشئ/ })).toHaveCount(0);
  });
});
