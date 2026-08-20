import { expect, test } from "@playwright/test";
import { describeWrites } from "./guard";
import { loginAs, clickAndExpectToast, pickOption } from "./fixtures";

/**
 * الرحلة الكاملة: جسّة ← مقطع طبقي ← اختراق قياسي ← سجلّ مطبوع.
 *
 * هذه بالضبط الرحلة التي كُشفت بها ثلاثة عيوب حقيقية يدويًّا (نافذة لا تُرسَل، فترة
 * رفض تُعطّل الإكمال، رمز USCS ملتصق بالوصف) — فمكانها الطبيعي بوّابة آلية لا ذاكرتي.
 *
 * تكتب في القاعدة ⇒ لا تعمل إلا على مرجع مذكور في E2E_ALLOWED_SUPABASE_REFS.
 */

/** قيم مقيسة يدويًّا من ASTM D1586 + Youd et al. (2001) — تُنسخ من الاختبارات الذهبية. */
const INTERVALS = [
  { from: "1.5", b1: "4", b2: "6", b3: "8", n: "14", n60: "15.1" },
  { from: "3", b1: "3", b2: "5", b3: "6", n: "11", n60: "11.9" },
  { from: "4.5", b1: "1", b2: "2", b3: "2", n: "4", n60: "4.9" },
  { from: "6", b1: "1", b2: "1", b3: "2", n: "3", n60: "4.1" },
  { from: "7.5", b1: "8", b2: "14", b3: "19", n: "33", n60: "45.1" },
  { from: "9", b1: "20", b2: "28", b3: "32", n: "60", n60: "82.1" },
];

describeWrites("جسّة ← اختراق قياسي ← سجلّ الجسّة", () => {
  test("الرحلة الكاملة بقيم محسوبة يدويًّا", async ({ page }) => {
    test.setTimeout(180_000);
    await loginAs(page, "مدير");

    // ── ١. الجسّة ──
    /*
     * ‏موقعٌ فريد لكل تشغيل، وبه تُفتح الجسّة التي أُنشئت **للتوّ** بعينها.
     *
     * ‏كان الاختبار يفتح `first()` من روابط `BH-` — أي أوّل جسّة في القائمة لا التي أنشأها.
     * ‏على قاعدة فيها جسّة واحدة يبدو ذلك صحيحًا، وعلى قاعدة فيها ثلاث ينكسر بصمت في
     * ‏اتجاهٍ خبيث: الطبقات تُضاف إلى جسّة، والاختراق القياسي إلى جسّة أخرى، ثم يُقرأ
     * ‏سجلّ الثالثة فيُتَّهم المنتج بأنه «لا يطبع قراءات SPT». لم يظهر هذا قبل اليوم لأن
     * ‏الرحلة لم تُنفَّذ قطّ — وأوّل تنفيذ لها على بيئة فيها بيانات كشفه.
     */
    const site = `موقع اختبار آلي — ${new Date().toISOString().slice(11, 23)}`;
    await page.goto("/boreholes");
    await page.getByRole("button", { name: "جسّة جديدة" }).click();
    const dlg = page.getByRole("dialog");
    await pickOption(page, dlg.getByRole("combobox", { name: "المشروع" }));  // أول مشروع متاح
    await dlg.getByLabel("موقع الجسّة").fill(site);
    await dlg.getByLabel("العمق الكلي (م)").fill("12");
    await dlg.getByLabel("منسوب المياه الجوفية (م)").fill("3.5");
    await clickAndExpectToast(page, dlg.getByRole("button", { name: "إضافة الجسّة" }), "success");

    const bhRow = page.getByRole("row").filter({ hasText: site });
    const code = bhRow.getByRole("link", { name: /^BH-\d+$/ });
    await expect(code, "الجسّة المُنشأة لم تظهر في القائمة بموقعها").toBeVisible();
    const bhCode = (await code.innerText()).trim();   // يُلتقط قبل النقر — بعده يختفي الصفّ
    // ‏اسم المشروع (العمود الثاني) — يُستعمل في §٧ لإثبات أن سطر السياق يُصيَّر فعلًا.
    const projectName = (await bhRow.getByRole("cell").nth(1).innerText()).trim();
    await code.click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("الجسّة");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(bhCode);

    // ── ٢. طبقتان، والثانية متداخلة عمدًا لإثبات رفض التداخل ──
    await page.getByRole("button", { name: "طبقة", exact: true }).click();
    let s = page.getByRole("dialog");
    await s.getByLabel("العمق من (م)").fill("0");
    await s.getByLabel("العمق إلى (م)").fill("1.5");
    await s.getByLabel("وصف الطبقة").fill("ردم حصوي مدكوك");
    await s.getByLabel("رمز USCS").fill("GP");
    await clickAndExpectToast(page, s.getByRole("button", { name: "إضافة", exact: true }), "success");
    // ‏انغلاق النافذة هو الدليل الذي لا يُعار: تنبيهٌ قد يكون تنبيه خطوة سابقة، أما النافذة
    // ‏المفتوحة فتحجب ما بعدها فعلًا — وهي ما أوقف هذه الرحلة أول مرّة نُفِّذت.
    await expect(s).toBeHidden();

    await page.getByRole("button", { name: "طبقة", exact: true }).click();
    s = page.getByRole("dialog");
    await s.getByLabel("العمق من (م)").fill("1");
    await s.getByLabel("العمق إلى (م)").fill("4");
    await s.getByLabel("وصف الطبقة").fill("تداخل متعمّد");
    await clickAndExpectToast(page, s.getByRole("button", { name: "إضافة", exact: true }), "error", "تتداخل");

    // تصحيح الحدّ ثم الحفظ
    await s.getByLabel("العمق من (م)").fill("1.5");
    await s.getByLabel("وصف الطبقة").fill("سبخة: طين سلتي رخو مع بلورات ملحية");
    await s.getByLabel("رمز USCS").fill("CL");
    await clickAndExpectToast(page, s.getByRole("button", { name: "إضافة", exact: true }), "success");

    const boreholeUrl = page.url();

    // ── ٣. اختبار الاختراق القياسي ──
    await page.goto("/tests");
    await page.getByRole("button", { name: /اختبار جديد/ }).click();
    const t = page.getByRole("dialog");
    await pickOption(page, "نوع الاختبار", "الاختراق القياسي");

    // بلا جسّة يُرفض — الاختراق القياسي بلا جسّة سجلٌّ بلا أرض.
    await clickAndExpectToast(page, t.getByRole("button", { name: "إنشاء" }), "error", "الجسّة");

    await pickOption(page, "الجسّة", bhCode);   // ‏هذه الجسّة بعينها، لا أوّل «BH-» في القائمة
    await clickAndExpectToast(page, t.getByRole("button", { name: "إنشاء" }), "success");
    await page.waitForURL(/\/tests\/[0-9a-f-]{36}$/);

    // ── ٤. رأس الكشف + الفترات ──
    await page.getByLabel("نسبة طاقة المطرقة ER (%)").fill("72");
    await page.getByLabel("قطر الجسّة (مم)").fill("100");
    await page.getByLabel("منسوب المياه (م)").fill("3.5");
    await page.getByLabel("الوزن الوحدي γ (kN/m³)").fill("18");
    await page.getByLabel("الوزن المشبع γ_sat (kN/m³)").fill("19.5");
    await pickOption(page, "الآخذة", "بلا بطانة");

    for (let i = 1; i < INTERVALS.length + 1; i++) {
      if (i > 1) await page.getByRole("button", { name: "إضافة فترة" }).click();
    }
    for (let i = 0; i < INTERVALS.length; i++) {
      const iv = INTERVALS[i], n = i + 1;
      await page.getByLabel(`العمق من (م) — صف ${n}`).fill(iv.from);
      await page.getByLabel(`ضربات الزيادة ١ — صف ${n}`).fill(iv.b1);
      await page.getByLabel(`ضربات الزيادة ٢ — صف ${n}`).fill(iv.b2);
      await page.getByLabel(`ضربات الزيادة ٣ — صف ${n}`).fill(iv.b3);
    }

    // فترة الرفض: ٥٠ ضربة خلال ٧٥ مم، بلا زيادة ثالثة — D1586 توقف الدقّ.
    await page.getByRole("button", { name: "إضافة فترة" }).click();
    const last = INTERVALS.length + 1;
    await page.getByLabel(`العمق من (م) — صف ${last}`).fill("10.5");
    await page.getByLabel(`ضربات الزيادة ١ — صف ${last}`).fill("12");
    await page.getByLabel(`ضربات الزيادة ٢ — صف ${last}`).fill("50");
    await page.getByLabel(`اختراق الزيادة ٢ — صف ${last}`).fill("75");

    // ── ٥. القيم المحسوبة ──
    for (const iv of INTERVALS) {
      await expect(page.getByText(`N₆₀ ${iv.n60}`).first(), `N₆₀ للفترة ${iv.from} م`).toBeVisible();
    }
    await expect(page.getByText("50/75mm").first(), "الرفض يُبلَّغ بصيغة ضربات/مم").toBeVisible();

    /*
     * ‏**جسم** البطاقة لا ترويستها. `ancestor::div[1]` من العنوان هو `CardHeader`، ولا
     * ‏يحوي إلا العنوان نفسه، فكانت المطابقة تقارن «10.5» بالسلسلة «النتائج» وتفشل دائمًا.
     * ‏لم يظهر ذلك قبل اليوم لأن هذه الرحلة **لم تُنفَّذ قطّ**: حارس الكتابة كان يتخطّاها في
     * ‏كل بيئة لعدم وجود مرجع مسموح — فبقي الخلل مخبوءًا خلف «متخطّاة» تُقرأ خضراء.
     * ‏والقيم المتوقَّعة أدناه لم تُمَسّ.
     */
    const results = page
      .getByRole("heading", { name: "النتائج" })
      .locator("xpath=ancestor::div[1]/following-sibling::div[1]");
    await expect(results).toContainText("10.5"); // عمق أول رفض
    await expect(results).toContainText("27.2"); // متوسط N60
    await expect(results).toContainText("28.5"); // متوسط (N1)60

    // ⛔ الانحدار الأساسي: فترة الرفض لا تمنع الإكمال.
    const finish = page.getByRole("button", { name: "إكمال الإدخال" });
    await expect(finish, "فترة الرفض عطّلت إكمال الإدخال — عاد العيب").toBeEnabled();
    await clickAndExpectToast(page, finish, "success");

    // ── ٦. السجلّ المطبوع ──
    await page.goto(`${boreholeUrl}/log`);
    const card = page.locator(".max-w-\\[820px\\]");
    await expect(card).toContainText("BORING LOG");
    // رمز USCS منفصل عن الوصف — لا «GPردم».
    await expect(card).toContainText("GP ردم حصوي مدكوك");
    await expect(card).toContainText("50/75mm");
    await expect(card).toContainText("ASTM D1586");

    /*
     * ── ٧. أن يكون الاختبار مُدرَكًا: يُعرَّف بجسّته في القائمة ويُوجَد ببحثها ──
     *
     * ‏قبل هذا الحارس كان بحث `/tests` على رمز العيّنة وحده بضمٍّ داخليّ. وفحص الاختراق
     * ‏القياسي لا عيّنة له بحكم النموذج، فكان **يسقط من النتيجة مهما كُتب في المربّع**،
     * ‏ويظهر في القائمة شَرطةً `—` لا تفرّقه عن عشرة صفوف مثله. على بيئة الاختبار كان ١١
     * ‏من ١٧ صفًّا كذلك — أي أكثر من نصف سجلّ المختبر لا يُدرَك بالنظر ولا بالبحث.
     */
    await page.goto(`/tests?q=${encodeURIComponent(bhCode)}`);
    const found = page.getByRole("row").filter({ hasText: bhCode });
    await expect(found, `الاختبار لم يُوجَد بالبحث عن جسّته ${bhCode}`).toBeVisible();
    await expect(found, "الصفّ لا يُعرّف نفسه بنوعه").toContainText("الاختراق القياسي");
    // ‏الرمز وحده لا يكفي: سطر السياق هو ما يفرّق BH-09 في مشروعٍ عن BH-09 في آخر.
    await expect(found, "سطر سياق المشروع لم يُصيَّر").toContainText(projectName);

    // ‏والبحث باسم المشروع يبلغه أيضًا — لا برمز الجسّة وحده.
    await page.goto(`/tests?q=${encodeURIComponent(projectName)}`);
    await expect(
      page.getByRole("row").filter({ hasText: bhCode }),
      `البحث باسم المشروع «${projectName}» لم يبلغ اختبار ${bhCode}`,
    ).toBeVisible();
  });
});
