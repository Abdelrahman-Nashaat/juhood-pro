import { expect, test } from "@playwright/test";
import { describeWrites } from "./guard";
import { loginAs, clickAndExpectToast, openDialog, pickOption } from "./fixtures";

/**
 * ‏**طلبُ المالك رقم ٢٠ — من خانةِ الإدخال إلى الورقة المطبوعة.**
 *
 * ‏كان دليلُ هذا الطلب «محرّكٌ باختباراتٍ مرجعية» — أي قراءةَ كودٍ لا نظرًا في ورقة.
 * ‏وحين نُظر وُجد أنّ الكشف **لم يطبع الرمز قطّ**: يقرأ القيمة كأنّها نصٌّ وهي كائن،
 * ‏فيسقط الصفَّان بصمت. ثم طُبع فبان أنّ الاسم العربيّ بترتيبٍ إنجليزيّ.
 *
 * ‏وشاهدا الوحدة اللذان يحرسان ذلك يُصيِّران الكشف من **بيانةٍ مكتوبةٍ بيدي**. وهذا
 * ‏لا يُثبت أنّ حمزة يستطيع بلوغَه: `classify` و`gradation` كُتبا في `raw_inputs`
 * ‏مباشرةً من سكربت البذر. ولنا سابقةٌ في هذا بعينه — زرُّ «صورة» كان مبنيًّا كاملًا
 * ‏ولا سبيل إلى الضغط عليه. فالمقياس الوحيد الكافي: **المشي على النموذج**.
 *
 * ‏تكتب في القاعدة ⇒ لا تعمل إلا على مرجع مذكور في `E2E_ALLOWED_SUPABASE_REFS`.
 */

/**
 * ‏ASTM D4318 + D2487: ثلاثُ تجاربِ سيولةٍ تعطي LL = 35 و PL = 22 ⇒ PI = 13، فوق
 * ‏الخطّ A (‏0.73 × (35 − 20) = 10.95). ونعوماتٌ ٦٥٪ مع رملٍ ٣٠٪ وحصى ٥٪ ⇒ **CL**
 * ‏و«طين رملي منخفض اللدونة»، ومجموعةُ AASHTO ‏`A-6(7)`.
 * ‏(‏M_c = 0 و M_cs = 100 تجعل نسبةَ الرطوبة = M_cws − 100 بالضبط.)
 */
const LL_TRIALS = [
  { blows: "15", m_c: "0", m_cs: "100", m_cws: "139" },
  { blows: "25", m_c: "0", m_cs: "100", m_cws: "135.38" },
  { blows: "35", m_c: "0", m_cs: "100", m_cws: "133" },
];
const PL_TRIALS = [
  { m_c: "0", m_cs: "100", m_cws: "122" },
  { m_c: "0", m_cs: "100", m_cws: "122" },
];

describeWrites("تصنيف التربة — من النموذج إلى الكشف المطبوع", () => {
  test("الفنّي يؤشّر «تصنيف التربة» ويُدخل التدرّج، فيخرج الرمز على الورقة", async ({ page }) => {
    test.setTimeout(180_000);
    // ‏٣٩٠ بكسل: النموذج يُملأ من الهاتف في الموقع لا من شاشةٍ عريضة.
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, "فني");

    const marker = `حدود أتربرغ آلية — ${new Date().toISOString().slice(11, 23)}`;
    await page.goto("/tests");
    const dlg = await openDialog(page, "اختبار جديد");
    await pickOption(page, "نوع الاختبار", "حدود أتربرغ");
    await pickOption(page, "الطلب");
    await dlg.getByLabel("وصف العينة").fill(marker);
    await clickAndExpectToast(page, dlg.getByRole("button", { name: "إنشاء" }), "success");
    await page.waitForURL(/\/tests\/[0-9a-f-]{36}$/);
    const testUrl = page.url();

    // ── ١. تجارب حد السيولة: الصفُّ الثالث يُضاف بزرّه ──
    for (let i = 0; i < LL_TRIALS.length; i++) {
      if (i >= 2) await page.getByRole("button", { name: "تجربة LL" }).click();
      const t = LL_TRIALS[i];
      await page.getByLabel(`الضربات N — صف ${i + 1}`).fill(t.blows);
      await page.getByLabel(`وعاء M_c — صف ${i + 1}`).first().fill(t.m_c);
      await page.getByLabel(`وعاء+رطب — صف ${i + 1}`).first().fill(t.m_cws);
      await page.getByLabel(`وعاء+جاف — صف ${i + 1}`).first().fill(t.m_cs);
    }

    // ── ٢. تجربتا حد اللدونة ──
    /*
     * ‏`.last()` لا `.first()`: الجدولان يتشاركان تسمياتِ الخلايا الثلاث («وعاء M_c»
     * ‏…) وتختلفان بالجدول فحسب. وجدولُ اللدونة هو الثاني في الصفحة.
     */
    for (let i = 0; i < PL_TRIALS.length; i++) {
      const t = PL_TRIALS[i];
      await page.getByLabel(`وعاء M_c — صف ${i + 1}`).last().fill(t.m_c);
      await page.getByLabel(`وعاء+رطب — صف ${i + 1}`).last().fill(t.m_cws);
      await page.getByLabel(`وعاء+جاف — صف ${i + 1}`).last().fill(t.m_cs);
    }

    // ── ٣. خانةُ التصنيف — الطلبُ رقم ٢٠ بعينه ──
    const cls = page.getByLabel(/تصنيف التربة \(USCS \/ AASHTO\)/);
    await expect(cls, "لا خانةَ تصنيفٍ في النموذج — الميزة غير قابلة للبلوغ").toBeVisible();
    // ‏حقولُ التدرّج مخفيّةٌ قبل التأشير: ظهورُها بالنقر جزءٌ من السلوك المقيس.
    await expect(page.getByLabel("% ناعم <0.075")).toHaveCount(0);
    await cls.check();
    await page.getByLabel("% ناعم <0.075").fill("65");
    await page.getByLabel("% رمل").fill("30");
    await page.getByLabel("% حصى").fill("5");

    // ── ٤. النتيجة تُقرأ في الصفحة قبل الحفظ ──
    const results = page.getByText("تصنيف USCS", { exact: false }).first();
    await expect(results, "التصنيف لم يظهر في بطاقة النتائج").toBeVisible();
    await expect(page.getByText("A-6(7)").first(), "مجموعة AASHTO لم تُحسب").toBeVisible();

    await clickAndExpectToast(page, page.getByRole("button", { name: "إكمال الإدخال" }), "success");

    // ── ٥. الورقة المطبوعة — وهي وحدها ما يصل العميل ──
    await page.goto(`${testUrl}/report`);
    const sheet = page.locator("body");
    await expect(sheet, "الكشف لا يحمل رمز USCS").toContainText("USCS CLASSIFICATION");
    await expect(sheet, "الرمز المحسوب CL غائب عن الكشف").toContainText("CL");
    await expect(sheet, "مجموعة AASHTO غائبة عن الكشف").toContainText("A-6(7)");
    /*
     * ‏والاسمُ العربيّ بترتيبه الصحيح: النعتُ بعد منعوته. «رملي طين» ترجمةٌ حرفيّة
     * ‏لـ`Sandy lean clay` كانت تُطبع على ورقة العميل.
     */
    await expect(sheet, "اسمُ التربة بترتيبٍ إنجليزيّ").toContainText("طين رملي منخفض اللدونة");
    await expect(sheet.getByText("رملي طين"), "عاد الترتيب الإنجليزيّ").toHaveCount(0);
  });
});
