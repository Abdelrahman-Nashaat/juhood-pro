import { createHmac } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * منتقي الأدوار محميّ ببوّابتين (src/lib/auth/demo.ts): متغيّر البيئة، **وكعكة معاينة**
 * تُنال مرّة من `/preview?k=<key>`. متصفّح اختبار جديد لا يحملها، فلا يرى إلا نموذج
 * البريد وكلمة المرور — وهذا تصميم سليم لا عطل.
 *
 * لذلك تُشتقّ الكعكة هنا من `PREVIEW_ACCESS_KEY` بنفس خوارزمية الخادم، بلا زيارة
 * `/preview?k=` — فلا يمرّ المفتاح في عنوان ولا في أمر ولا في سجلّ.
 */
const PREVIEW_COOKIE = "jpro_preview";

function previewCookieValue(key: string): string {
  return createHmac("sha256", key).update("jpro-preview-v1").digest("hex");
}

/** يمنح السياق كعكة المعاينة إن توفّر المفتاح. يعيد false إن لم يتوفّر. */
export async function grantPreviewAccess(page: Page): Promise<boolean> {
  const key = process.env.PREVIEW_ACCESS_KEY;
  if (!key) return false;
  // ‏المضيف يجب أن يطابق `playwright.config.ts` حرفًا بحرف: الكعكة تُمنَح لمضيف بعينه،
  // ‏و`127.0.0.1` ليس `localhost`. اختلافُ حرفٍ هنا يمنح الكعكة لمضيفٍ لا يزوره أحد.
  const base = new URL(
    process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_STAGING === "1" ? 3200 : 3000}`,
  );
  await page.context().addCookies([{
    name: PREVIEW_COOKIE,
    value: previewCookieValue(key),
    domain: base.hostname,
    path: "/",
    httpOnly: true,
    secure: base.protocol === "https:",
    sameSite: "Lax",
  }]);
  return true;
}

const ROLE_ENV: Record<string, string> = {
  "مدير": "MANAGER", "مهندس": "ENGINEER", "فني": "TECHNICIAN", "محاسب": "ACCOUNTANT",
};

/** الوجهات المشروعة بعد دخول ناجح. الدخول السريع يهبط على /start، والنموذج على /dashboard. */
const LANDED = /\/(start|dashboard|requests)/;

/**
 * ‏يخرج من جلسةٍ قائمة إن وُجدت، ليصير الدخول بدورٍ آخر ممكنًا.
 *
 * ⚠️ **العطب الذي أوجب هذا:** زيارة `/login` بجلسةٍ قائمة تُحوَّل إلى لوحة التحكم — سلوكٌ
 * ‏صحيح — فلا يظهر منتقي الأدوار، فيقرأ `loginAs` ذلك «لا وسيلة دخول» **ويتخطّى الاختبار
 * ‏بصمت**. رحلة الاعتماد كاملة (فنّي يُدخل ثم مدير يعتمد) ركضت ٢٧ ثانية ثم تبخّرت عند
 * ‏تبديل الدور، وظهرت في التقرير «متخطّاة» بلا سبب مرئي في مُخرَج القائمة. أي أن أوّل تبديل
 * ‏دورٍ في المجموعة كان سيُنتج تغطيةً وهمية.
 *
 * ‏والخروج بالزرّ نفسه لا بمسح الكعكات: مسحُها يلتفّ على المنتج، والنقر يمرّ على إجراء
 * ‏الخروج الحقيقي — فيغطّيه بالمجّان.
 */
async function signOutIfSignedIn(page: Page) {
  if (new URL(page.url()).pathname.startsWith("/login")) return;
  // ‏الاسمان معًا: `aria-label="تسجيل الخروج"` أُضيف في هذا الالتزام، وقبله كان الاسم
  // ‏المتاح هو نصّ الزرّ «خروج». مطابقةٌ على الجديد وحده تعني ٣٠ ثانية انتظارٍ ثم إخفاقًا
  // ‏على أي بناءٍ أقدم — الإنتاج قبل النشر، أو معاينة من التزام سابق.
  await page.getByRole("button", { name: /^(تسجيل الخروج|خروج)$/ }).click();
  await page.waitForURL(/\/login/, { timeout: 30_000 });
}

/**
 * الدخول بدور. يجرّب منتقي الأدوار أولًا (طريقة الدخول التي طلبها المالك)، ثم يسقط
 * إلى البريد وكلمة المرور من البيئة. وإن لم يتوفّر أيّهما **يتخطّى الاختبار بسببه
 * معلنًا** — لأن «أخضر» بلا تسجيل دخول ليس تغطية.
 *
 * ⚠️ لا يُشترط نجاح `grantPreviewAccess` لتجربة المنتقي: حين تُزال `PREVIEW_ACCESS_KEY`
 * من البيئة تُفتح البوّابة للجميع (`previewAccessGranted` تعيد true بلا مفتاح)، فيظهر
 * المنتقي بلا كعكة. اشتراط الكعكة كان سيحوّل المجموعة كلّها إلى تخطٍّ صامت يُقرأ أخضر
 * في اللحظة التي يصير فيها الدخول أسهل. المرجع الوحيد المعتبَر: هل الزرّ في الصفحة؟
 */
export async function loginAs(page: Page, role: "مدير" | "مهندس" | "فني" | "محاسب") {
  await grantPreviewAccess(page);
  await page.goto("/login");
  await signOutIfSignedIn(page);

  // ⚠️ زرّ المالك اسمه المتاح «م. حمزة أبو تركي مالك المختبر — مدير النظام» ويسبق أزرار
  // الأدوار في DOM، فمطابقة جزئية على «مدير» كانت تلتقطه هو. المجموعة تبقى خضراء (المالك
  // مديرٌ فعلًا) بينما لم تعد تختبر ما يقوله اسمها. الإرساء على بداية الاسم يفصل بينهما:
  // اسم المالك يبدأ بـ«م.» لا بـ«مدير».
  const picker = page.getByRole("button", { name: new RegExp(`^${role}`) }).first();
  if (await picker.isVisible().catch(() => false)) {
    await picker.click();
    await page.waitForURL(LANDED, { timeout: 30_000 });
    return;
  }

  const suffix = ROLE_ENV[role];
  const email = process.env[`E2E_${suffix}_EMAIL`];
  const password = process.env[`E2E_${suffix}_PASSWORD`];
  test.skip(
    !email || !password,
    `لا وسيلة دخول لدور «${role}»: لا منتقي أدوار ولا E2E_${suffix}_EMAIL/PASSWORD`,
  );

  await page.getByLabel("البريد الإلكتروني").fill(email!);
  await page.getByLabel("كلمة المرور").fill(password!);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(LANDED, { timeout: 30_000 });
}

/**
 * يفتح نافذة حوار بزرّها ويتأكّد أنها ظهرت فعلًا.
 *
 * الزرّ موجود في HTML المُقدَّم من الخادم قبل أن تُركّب React مُعالِجه، وفحوص Playwright
 * لا تنتظر التركيب — فنقرة مبكّرة تصيب زرًّا بلا سلوك ولا يحدث شيء. المستخدم لا يسبق
 * الصفحة بهذه السرعة، لكن الآلة تسبقها. الإعادة هنا تعالج سباق التركيب لا عطلًا.
 */
export async function openDialog(page: Page, buttonName: string) {
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await page.getByRole("button", { name: buttonName }).first().click();
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  return dialog;
}

/**
 * ينتظر اختفاء كل التنبيهات الظاهرة، ليكون التنبيه التالي **تنبيه الفعل التالي وحده**.
 *
 * ⚠️ بلا هذا يصير `expectToast` تأكيدًا كاذبًا: تنبيه sonner يبقى ثوانٍ، فإن جاء الفعل
 * التالي سريعًا التقط `expectToast` تنبيه الخطوة **السابقة** ومضى — والفعل الذي يُفترض
 * أنه نجح لم يقع بعد. كلّف ذلك رحلة الجسّة فشلًا متقطّعًا: «إضافة الطبقة» رصدت نجاح
 * «إنشاء الجسّة»، فمضى الاختبار والنافذة ما تزال مفتوحة تحجب ما بعدها.
 */
export async function clearToasts(page: Page) {
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0, { timeout: 15_000 });
}

/**
 * ينتظر تنبيه sonner ويعيد نصّه.
 *
 * التنبيه يختفي خلال ثوانٍ، فقراءته لقطةً بعد النقر غير موثوقة — الانتظار صراحةً هو
 * الفرق بين اختبار يرصد الرفض واختبار يظنّ أن شيئًا لم يحدث.
 *
 * ‏ونظّف قبل الفعل بـ`clearToasts` كلّما كان التنبيه هو دليلك الوحيد على وقوعه.
 */
export async function expectToast(page: Page, kind: "success" | "error", contains?: string) {
  const toast = page.locator(`[data-sonner-toast][data-type="${kind}"]`).first();
  await expect(toast).toBeVisible({ timeout: 20_000 });
  if (contains) await expect(toast).toContainText(contains);
  return (await toast.innerText()).trim();
}

/**
 * ينقر فعلًا **دليلُه تنبيهٌ**، بعد تنظيف الساحة — والاثنان لا ينفصلان.
 *
 * ‏تنبيه sonner يبقى ٤ ثوانٍ (الافتراضي، ولا `duration` في `ui/sonner.tsx`). فإن وقع الفعل
 * ‏التالي قبل انقضائها، رصد `expectToast` تنبيه الخطوة **السابقة** ومضى — والفعل الذي
 * ‏يُفترض أنه نجح لم يقع بعد.
 *
 * ‏وهذا ليس تنظيرًا: رحلة الجسّة أخفقت بهذا بالضبط، والقاعدة أعطت الرقم. الفجوة بين إنشاء
 * ‏اختبار الاختراق وحفظ فتراته:
 *
 *   BH-07 → ٧٫٥ ثانية ⇒ نجحت · BH-08 → ٥٫١ ⇒ نجحت · **BH-09 → ٤٫٢ ⇒ أخفقت**
 *
 * ‏فحين هبطت الفجوة دون عمر التنبيه، طابق `expectToast` تنبيهَ الإنشاء القديم، فانتقلت
 * ‏الرحلة إلى سجلّ الجسّة **قبل** أن تُكتب النتائج، فطبع السجلّ «لا توجد قراءات SPT» —
 * ‏عرَضٌ يشبه انحدارًا في المنتج تمامًا، والمنتج سليم (قيس بعدها: الصفحة تعرض القراءات).
 *
 * ‏فُصِّل الاقتران في دالّة واحدة كي لا يُنسى في موضع: كان في هذا الملفّ أربعة مواضع
 * ‏محروسة وخامسٌ منسيّ — وهو وحده الذي انكسر.
 */
export async function clickAndExpectToast(
  page: Page,
  target: Locator,
  kind: "success" | "error",
  contains?: string,
) {
  await clearToasts(page);
  await target.click();
  return expectToast(page, kind, contains);
}

/**
 * يفتح منتقي Radix **باسمه المتاح** ويختار خيارًا بنصّه.
 *
 * الأسماء تأتي من aria-label على المُشغِّل — لا ترتيب `nth()`، فترتيب المنتقيات يتغيّر
 * بتغيّر النموذج بينما الاسم هو ما يراه المستخدم ويقرؤه القارئ الشاشي.
 *
 * ‏وبلا `optionText` يُختار أوّل خيار متاح — تُستعمل حين تكون **أيّ** قيمة صالحة (أوّل
 * ‏مشروع، أوّل طلب)، لا حين يهمّ أيّها بعينه.
 */
export async function pickOption(page: Page, name: string | Locator, optionText?: string) {
  const combo = typeof name === "string" ? page.getByRole("combobox", { name }) : name;
  await combo.click();
  const opt = optionText
    ? page.getByRole("option").filter({ hasText: optionText }).first()
    : page.getByRole("option").first();
  await opt.click();
}

/**
 * دخول المالك بحسابه الشخصي — الزرّ الذي يستعمله المهندس حمزة فعليًا.
 *
 * التخطّي معلَّق على وجود الزرّ لا على وجود المفتاح، للسبب نفسه المشروح في `loginAs`.
 */
export async function loginAsOwner(page: Page) {
  await grantPreviewAccess(page);
  await page.goto("/login");
  await signOutIfSignedIn(page);
  const owner = page.getByRole("button", { name: /^م\. حمزة/ });
  test.skip(!(await owner.isVisible().catch(() => false)), "منتقي الحسابات غير ظاهر — لا سبيل لدخول المالك");
  await owner.click();
  await page.waitForURL(LANDED, { timeout: 30_000 });
}
