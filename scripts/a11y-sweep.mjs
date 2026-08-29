/**
 * كنسة وصول سريعة على بيئة حيّة، بعرض هاتف.
 *
 *   node scripts/a11y-sweep.mjs [https://juhood-pro.vercel.app]
 *
 * تقيس شيئين لا يكشفهما `tsc` ولا `eslint` ولا اختبار وحدة، ووجدتهما فعلًا في
 * 2026-08-15 على الإنتاج:
 *
 * ١. **أهداف اللمس دون ٢٤×٢٤** (WCAG 2.5.8). الحدّ ٢٤ لا ٤٤: الأخير إرشاد AAA
 *    وتفضيل، والأول إخفاق. وُجد منها زرّ ٢٢×٢٢ يفتح تاريخ التنفيذ — والتاريخ الغائب
 *    يمنع إصدار الشهادة — وستة عشر زرّ حذف صفٍّ ١٦×١٦ داخل حاسبات الفحص، يجاور بعضُها
 *    بعضًا في جدول يملؤه فنّيّ بإبهامه في الموقع.
 *    ⚠️ استثناء «داخل جملة» في المعيار **يُقاس هنا ولا يُدّعى**: يُعفى الرابط إن كان في
 *    أبيه نصٌّ آخر يحدّ سطره فعلًا (أبٌ flex/grid صفُّ عناصر لا جملة، فلا إعفاء).
 *
 * ٢. **عناصر تحكّم بلا اسم مقروء** (WCAG 4.1.2). كانت ٤٧ من ٥٨ منتقيًا بلا اسم،
 *    يعلنها قارئ الشاشة «combobox» فحسب — وكلّها على نماذج تُقرِّر ما يُكتب في شهادة.
 *
 * **لماذا لا تكفي القوائم — الدرس الذي استدعى إعادة كتابة هذه الأداة (2026-08-16):**
 * النسخة الأولى مشت ١٥ مسار قائمة وخرجت نظيفة، فبدا أن إصلاح الـ٤٧ منتقيًا مُتحقَّق منه.
 * لم يكن. من ٤٧ منتقيًا سُمّيت في `a9ad1c4`، **اثنان فقط** يظهران على صفحة قائمة
 * (مرشِّحا `/finance`)؛ و**أربعون** منها داخل حاسبات `/tests/{id}` — ولا يُعرض منها في
 * الصفحة الواحدة إلا حاسبة نوع الفحص وحده — والباقي خلف حوارات لا تُفتح إلا بضغطة.
 * فالكنسة «النظيفة» لم تكن تمرّ على ٩٦٪ ممّا أُصلح. لذلك صارت تمشي ثلاث طبقات:
 *
 *   القوائم  →  صفحة تفصيل حيّة من كل قائمة (ومن `/tests` **واحدة لكل نوع فحص**،
 *               فتُغطّى الحاسبات الثماني)  →  الحوار الرئيسي في كل محطة.
 *
 * وتطبع في آخرها عدد المحطات والحوارات و**العناصر المفحوصة فعلًا**: الصمت وحده يكذب،
 * أمّا «٣٠٠ عنصرًا في ٤٠ محطة بلا مخالفة» فيقول ما فُحص.
 *
 * ⚠️ **وعدّ العناصر ليس رقمًا ثابتًا.** ثلاث تشغيلات متتالية على نفس النشرة أعطت
 * ‏**945 · 925 · 949** — تذبذبٌ نحو ±٢٥. السبب أن `checked` يعدّ ما هو **ظاهر لحظتَها**،
 * ‏و`networkidle` لا يضمن أن كل حدود `Suspense` قد حُلّت ولا أن الخطوط استقرّت. فكانت
 * ‏نصيحة «راجع الرقم إن هبط فجأة» تدعو إلى إنذارٍ كاذب: طاردتُ هبوطًا ٢٠ عنصرًا ظننتُه
 * ‏انحدارًا، وكان ضجيجًا.
 *
 * ‏الأرقام **القاطعة** هي: عدد المحطات، وعدد الحوارات، وعدد العناوين — ثلاثتها ثبتت على
 * ‏53 · 9 · 53 في التشغيلات الثلاث. فأيّ هبوط فيها انحدارٌ حقيقيّ، أمّا عدّ العناصر
 * ‏فمؤشّر تغطية تقريبيّ لا خطُّ أساسٍ يُقارَن به رقمًا برقم.
 *
 * **مصائد وقعتُ فيها، مكتوبة لئلّا تتكرّر:**
 * - `getBoundingClientRect().width === 0` ليس فحص ظهور: الدرج الجانبي مخفيّ بـ
 *   `visibility: hidden` ويحتفظ بمستطيله كاملًا (٢٥٦px). الفحص الصحيح `checkVisibility`.
 * - حوارات Radix تُركَّب في `body` خارج `<main>` — فالنطاق يشمل `[role=dialog]`.
 * - و`main` وحدها ليست الصفحة: الإطار الثابت (ترويسة + تنقّل) ظاهرٌ في **كل** محطة وكان
 *   خارج كل كنسة. زرّ إنهاء الجلسة بقي بلا اسم متاح على الهاتف لهذا السبب وحده.
 * - الضغط مقصور على أزرار الإنشاء (`… جديد` / `إضافة …`)، ومحظور صراحةً على كل ما
 *   يغيّر حالة (حذف، اعتماد، إصدار، طباعة…). هذه أداة قراءة تعمل على الإنتاج.
 *
 * تُشغَّل بعد كل تغيير يمسّ تخطيطًا أو نموذجًا. لا تطبع إلا ما يخالف + سطر تغطية.
 */
import { readFileSync } from "node:fs";
import { LAB_TOOLING_UA } from "../src/lib/cert/scan-agents.mts";
import { chromium } from "playwright";
// ‏المنطقُ النقيّ لتدقيق العناوين يعيش في `src` ويشدّه اختبار وحدة — مصدرٌ واحد لا نسخة.
// ‏(Node 24 يجرّد الأنواع، و`.mts` تعلن ESM فلا تحذير وحدات.)
import { titleFaults } from "../src/lib/seo/title-faults.mts";

const BASE = process.argv[2] ?? "https://juhood-pro.vercel.app";

/**
 * ‏عنوان الجذر — **يُقرأ** من `src/app/layout.tsx` ولا يُنسخ هنا. نسخةٌ مثبَّتة تبلى
 * ‏بصمت عند أوّل تعديلٍ للجذر فيمرّ الفحص وهو أعمى، وهو بالضبط عيب «الأداة النظيفة
 * ‏تدّعي». وإن تعذّرت القراءة تسقط الأداة بحالة ٢ ولا تُبلِّغ نجاحًا: كاشفٌ لا يعرف خطّ
 * ‏أساسه لا يشهد بشيء.
 */
const ROOT_TITLE = (() => {
  const src = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  const m = src.match(/export const metadata[\s\S]*?title:\s*"([^"]+)"/);
  if (!m) {
    console.error("✗ تعذّر استخراج عنوان الجذر من src/app/layout.tsx — لا شهادة لهذا الفحص.");
    process.exit(2);
  }
  return m[1];
})();

/** كل صفحة ثابتة يفتحها موظّف فعلًا — لا ما كان يسهل تثبيته. */
const STATIC_ROUTES = [
  "/dashboard", "/tests", "/samples", "/samples/labels", "/boreholes",
  "/equipment", "/requests", "/requests/labels", "/clients", "/projects", "/finance",
  "/finance/reports", "/certificates", "/certificates/labels", "/reports", "/reports/new",
  "/employees", "/settings", "/audit", "/audit/errors", "/archive", "/start",
  // ‏الصفحة العامّة: أكثرُ سطحٍ يواجه عميلًا في المنتج كلّه، وكانت خارج كل كنسة.
  "/verify",
  // ‏صفحة الترخيص والاعتماد: أكثفُ نموذجٍ في التطبيق (حقول + مربّعات اختيار + رفع ملفّ
  // ‏+ معاينة). وأُضيفت هنا لأن عدّ المحطّات بقي 54 بعد بنائها — وعددٌ لا يتحرّك بعد
  // ‏إضافة سطحٍ يعني تغطيةً لم تتّسع، لا سطحًا سليمًا.
  "/settings/accreditation",
  // ‏صفحةُ الإشعارات: بُنيت لأنّ الجرس كان يعرض ١٢ من ٥٤ بلا بابٍ إلى البقيّة —
  // ‏وسطحٌ جديد خارج الكنسة يجعل خُضرتَها تدّعي ما لم تقسه. ومعها مُرشّح «غير المقروء».
  "/notifications",
  "/notifications?unread=1",
  /*
   * ‏صفحةُ ما بعد الماسح `/s/<code>`. سطحٌ حقيقيّ لا تحويلٌ فقط: حين لا يُوجد السجلّ
   * ‏تُصيَّر صفحةُ شرحٍ فيها ترويسةٌ وبطاقةٌ وزرّان — ولم تُفتح في أيّ كنسةٍ قطّ.
   * ‏والحالتان تختلفان في ما يُعرض: **شكلٌ لا يطابق أيّ رقمٍ يصدره النظام** مقابل
   * ‏**رقمُ شهادةٍ صحيح الشكل بلا سجلّ** (يزيد بطاقةَ التحقّق وزرَّها).
   * ‏ورمزان مختلقان عمدًا: لا تحويلَ يقع، فالمقيسُ هو الصفحة لا وجهتُها.
   */
  "/s/NOT-A-SERIAL-0000",
  "/s/JPR-CERT-2026-99999",
];

/**
 * من أي قائمة نلتقط معرّفًا حيًّا. `perLabel` يعني: خذ صفحة لكل نصّ رابط مختلف —
 * على `/tests` النصّ هو اسم نوع الفحص، فتُغطّى الحاسبات الثماني بدل واحدة.
 * `then` مسارات فرعية تُبنى على المعرّف نفسه.
 */
const DETAIL_SOURCES = [
  { list: "/tests", prefix: "/tests/", perLabel: true, then: ["/report"] },
  { list: "/certificates", prefix: "/certificates/" },
  // ‏`/print` هي الوثيقة التي كلّ غرضها أن تُحفَظ PDF — ولم تُفتح في أي تشغيلٍ قبل اليوم.
  { list: "/finance", prefix: "/finance/invoices/", then: ["/print"] },
  { list: "/reports", prefix: "/reports/", then: ["/edit"] },
  { list: "/samples", prefix: "/samples/" },
  { list: "/boreholes", prefix: "/boreholes/", then: ["/log"] },
  { list: "/clients", prefix: "/clients/" },
  // ‏وسجلُّ الدكّ المجمَّع: وثيقةٌ تُطبع وتُسلَّم، فيها جدولٌ بأربعة عشر عمودًا.
  { list: "/projects", prefix: "/projects/", then: ["/compaction"] },
  { list: "/requests", prefix: "/requests/" },
  { list: "/equipment", prefix: "/equipment/" },
];

/**
 * يُضغط. ⚠️ الحارس هنا **الاسم لا الأثر**: الضغطة تقع قبل أن نعرف أنّ حوارًا سيُفتح.
 * فإن ظهر يومًا زرّ «إضافة …» ينفّذ فورًا بلا حوار، فسيُضغط. أضِفه إلى `CHANGES_STATE`.
 */
/*
 * ‏أفعالُ فتح النماذج. أُضيف «رفع» بعد أن بُني حوارُ «رفع بيانات الحقل» فلم تره الكنسة
 * ‏إطلاقًا: نظيفةٌ لأنها لم تنظر، لا لأنها لم تجد.
 */
/*
 * ‏وأُضيف «تسجيل …» و«إدارة …» بعدأن انكشف أنّ حوار تسجيل الدفعة لم يُفتح
 * ‏في أيّ تشغيل: حقلاه بلا `htmlFor`، فلا اسمَ لهما عند قارئ الشاشة —
 * ‏والكنسة خضراء لأنّها لم تنظر، لا لأنّها لم تجد. وهو نفسُ سببِ إضافة «رفع».
 *
 * ‏**وحدٌّ مقيسٌ يُقال:** شُغّلت الكنسة على الإنتاج وفيه حقلا الدفعة بلا `htmlFor`
 * ‏فمرّت **بلا مخالفة**: `axe` لا تمسك هذه الحالة هنا، والذي أمسكها هو `getByLabel`
 * ‏في رحلة Playwright. فالتوسيع زاد **مدى النظر** لا قدرةَ الكشف عن هذا الصنف.
 *
 * ⚠️ `.+` ‏مقصودة: زرُّ الإرسال داخل الحوار اسمُه «تسجيل» مجرّدًا، والأداة
 * ‏تعمل على الإنتاج — فلا يُضغط أبدًا. ومعها أُضيف «تسجيل» إلى `CHANGES_STATE`.
 */
const OPENS_FORM = /(?:جديد|جديدة)$|^إضافة|^رفع|^تسجيل .+|^إدارة .+/;
/** لا يُضغط أبدًا — الأداة تقرأ ولا تغيّر، وهي تعمل على الإنتاج. */
const CHANGES_STATE = /حذف|إلغاء|اعتماد|إصدار|رفض|تعطيل|أرشفة|طباعة|تصدير|إرسال|سحب|حفظ|تأكيد|^تسجيل$/;

/** يُنفَّذ داخل الصفحة. مفكوك عن Node: لا يرى شيئًا من الأعلى. */
const AUDIT = () => {
  /*
   * `summary` ‏مضافة بعد قياس: أُضيفت لوحة سجلّ التحقّق كـ`<details>` فبقي عدّ الكنسة
   * ‏**945 عنصرًا بلا تغيّر** — لا لأن شيئًا لم يُضَف، بل لأن `summary` ليس في هذا المحدّد.
   * ‏وهو مفتاحٌ حقيقي: يقبل التركيز ويُطوي محتوى ويحتاج اسمًا متاحًا ومساحة لمس.
   * ‏وثباتُ العدد بعد إضافة واجهة هو بعينه «الهبوط المفاجئ» الذي يحذّر منه رأس الملفّ.
   */
  const SEL = "a, button, summary, [role=button], [role=combobox], [role=switch], [role=tab]";
  const seen = new Set();
  const tiny = [];
  const nameless = [];
  let checked = 0;

  /*
   * ‏النطاق يشمل **الإطار الثابت** (الترويسة والتنقّل) لا `main` وحدها.
   *
   * ‏كان `main, [role=dialog]` فقط، فبقي شريطُ الأعلى خارج كل كنسة — وفيه زرّ إنهاء
   * ‏الجلسة: كلمتُه «خروج» مخفيّة دون ٦٤٠px (`hidden sm:inline`)، فيصير أيقونةً بلا اسم
   * ‏متاح على الهاتف بالضبط حيث تعمل هذه الأداة. لم تره لأنه ليس في `main`. الإطار الثابت
   * ‏يظهر في **كل** صفحة، فاستثناؤه أسوأ من استثناء أي صفحة مفردة.
   */
  for (const el of document.querySelectorAll(
    `header :is(${SEL}), nav :is(${SEL}), main :is(${SEL}), [role=dialog] :is(${SEL})`,
  )) {
    // ‏الظهور لا يُستدلّ عليه من المستطيل: visibility:hidden يبقي المستطيل كاملًا
    const visible = typeof el.checkVisibility === "function"
      ? el.checkVisibility({ visibilityProperty: true, opacityProperty: true, contentVisibilityAuto: true })
      : el.offsetParent !== null;
    if (!visible) continue;

    const box = el.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) continue;
    checked++;

    const labelledBy = (el.getAttribute("aria-labelledby") || "")
      .split(/\s+/).filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent?.trim() || "")
      .join(" ").trim();
    /*
     * ‏`innerText` لا `textContent` — والفرق هو الفرق بين كنسةٍ تكشف وكنسةٍ تُطمئن كذبًا.
     *
     * ‏`textContent` لا يعرف CSS: يعيد نصّ الأبناء المخفيّين بـ`display:none` كأنّهم
     * ‏ظاهرون. وشجرةُ الوصول لا تراهم. فزرٌّ نصّه `<span class="hidden sm:inline">خروج</span>`
     * ‏يقرؤه قارئ الشاشة على الهاتف «زر» بلا اسم، وتقرؤه هذه الأداة «خروج» فتمرّ.
     *
     * ‏وهذا وقع فعلًا: وُسِّع النطاق ليشمل الترويسة فبقيت الكنسة نظيفة على الإنتاج — بينما
     * ‏زرّ إنهاء الجلسة هناك بلا اسم متاح فعلًا. نطاقٌ صحيح وحسابُ اسمٍ خاطئ = صمتٌ مطمئن.
     *
     * ‏والترتيب ترتيب المواصفة: aria-labelledby ← aria-label ← المحتوى المُصيَّر ← title.
     */
    const name = labelledBy
      || el.getAttribute("aria-label")?.trim()
      || (el.innerText || "").trim()
      || el.getAttribute("title")?.trim()
      || el.querySelector("img[alt]")?.getAttribute("alt")?.trim()
      || "";

    const key = `${el.tagName}|${el.className}|${name}`;
    if (seen.has(key)) continue;
    seen.add(key);

    // ‏استثناء «داخل جملة» في 2.5.8، مقيسًا لا مُدّعى: الرابط يُعفى إن كان في أبيه نصٌّ
    // ‏آخر يحدّ سطره فعلًا. أبٌ flex/grid ليس جملة — فيه أشقّاء لا كلمات، فلا إعفاء.
    // ‏(هذا ما يعفي «صفحة العينات» داخل فقرة، ولا يعفي «المجموعة» في صفّ أزرار.)
    const parent = el.parentElement;
    const pd = parent ? getComputedStyle(parent).display : "";
    const inSentence = !!parent
      && !pd.includes("flex") && !pd.includes("grid")
      && (parent.textContent || "").replace(el.textContent || "", "").trim().length > 0;

    // ‏هامش نصف بكسل: عنصر مقاسه ٢٤ بالضبط قد يقيسه المتصفّح 23.99 بسبب الحدود
    // ‏والتقريب الفرعيّ. الإبلاغ عنه ضجيج لا إخفاق — والحدّ نفسه ٢٤ لا أقلّ منه.
    if (!inSentence && (box.width < 23.5 || box.height < 23.5)) {
      tiny.push(`${el.tagName} «${(name || "?").slice(0, 24)}» ${Math.round(box.width)}×${Math.round(box.height)}`);
    }
    if (!name) nameless.push(`${el.tagName}.${String(el.className).slice(0, 44)}`);
  }
  return { tiny, nameless, checked };
};

/*
 * ‏**الانزياح الأفقي — قياسٌ لا استنتاج.**
 *
 * ‏كنسةُ الوصولية كانت عمياء عن هذا الصنف كلِّه: صفحةُ إدخال قرص التحميل على الإنتاج
 * ‏كانت **تنزاح ١٦ بكسل** بعرض ٣٩٠، وكلُّ مقاييسنا خضراء. والسبب صفٌّ واحد في بطاقة
 * ‏الأجهزة: `flex items-center` بلا `flex-wrap` ولا `min-w-0`، فاسمُ جهازٍ طويل يدفع
 * ‏الصفحةَ كلَّها.
 *
 * ‏و`scrollWidth` وحدَه **لا يكفي شاهدًا**: تحت `body{overflow-x:hidden}` قد يكذب —
 * ‏وهنا كان `body` مخفيًّا و`html` مرئيًّا، فالتمريرُ يقع على `html` والإخفاءُ لا يمنعه.
 * ‏فالمقياس هو المحاولة نفسُها: نُمرّر يمينًا ويسارًا وننظر هل تحرّك `scrollX` فعلًا.
 * ‏(وRTL يجعل الاتجاه سالبًا، فيُجرَّب الطرفان.)
 *
 * ‏ثمّ يُسمَّى الجاني: نُخفي الأبناء واحدًا واحدًا ونعيد القياس، فننزل إلى أعمق عنصرٍ
 * ‏يختفي معه الانزياح. اسمٌ بعينه لا «الصفحة تنزاح».
 */
/** ‏الشاشة التي نقيس عليها. ثابتٌ معلَن لأنّ المِسبار **يقارن به**، لا بما يقوله المتصفّح. */
const VIEWPORT = { width: 390, height: 844 };

const SIDEWAYS = (vw) => {
  const de = document.documentElement;
  const x0 = window.scrollX, y = window.scrollY;
  window.scrollTo(-2000, y); const left = window.scrollX;
  window.scrollTo(2000, y);  const right = window.scrollX;
  window.scrollTo(x0, y);
  const byScroll = Math.round(Math.abs(right - left));
  /*
   * ‏والمقياسُ الثاني هو الحاسم هنا: `scrollWidth` يُقارن بـ**العرض المطلوب** لا
   * ‏بـ`clientWidth` ولا `innerWidth`. سببُه مقيسٌ لا مفترَض: تحت `isMobile: true`
   * ‏(وهي إعدادُ هذه الكنسة) **يوسّع كروم شاشةَ التخطيط لتسع المحتوى** — فصارت
   * `innerWidth = 396` ‏على شاشةٍ طلبناها ٣٩٠، فلم يتحرّك `scrollX` قيد أنملة
   * ‏وطبعت الكنسة «٠ انزياحًا» بينما الصفحة أعرض من الجهاز فعلًا. وبإطفاء
   * `isMobile` ‏ظهر الانزياح ٦px على الصفحة نفسِها. أي أنّ مِسبار التمرير وحدَه
   * ‏**أداةٌ نظيفة تدّعي**، وهو الصنفُ الذي أُصلح مرّتين قبل اليوم.
   */
  const byWidth = Math.round(Math.max(de.scrollWidth, document.body.scrollWidth) - vw);
  const px = Math.max(byScroll, byWidth);
  if (px < 2) return { px: 0, culprit: null };

  const W = () => de.scrollWidth;
  const start = W();
  let node = document.querySelector("main") || document.body;
  for (let depth = 0; depth < 30; depth++) {
    let next = null;
    for (const c of [...node.children]) {
      const prev = c.style.display;
      c.style.display = "none";
      const w = W();
      c.style.display = prev;
      if (w < start) { next = c; break; }
    }
    if (!next) break;
    node = next;
  }
  const cls = String(node.className || "").slice(0, 60);
  const txt = (node.textContent || "").trim().slice(0, 40);
  return { px, culprit: node.tagName + (cls ? "." + cls : "") + (txt ? " «" + txt + "»" : "") };
};

const browser = await chromium.launch();
/*
 * ‏ترويسةٌ تُعرّف الكنسة بنفسها. سببها أن هذه الأداة تفتح `/verify/<token>` عمدًا لتفحص
 * ‏صفحة النتيجة، و**كل فتحةٍ تُسجَّل مسحًا** في `certificate_scans` — فعادت سبعة صفوف
 * ‏إلى سجلٍّ فُرّغ للتوّ، وكانت ستتراكم في كل تشغيل. الصفوف تبقى محفوظة، وتُستثنى عند
 * ‏العرض وحده (`isLabTooling`) — فلا يقرأ صاحب المختبر مرورَ أدواتي عملًا لعملائه.
 */
const ctx = await browser.newContext({
  viewport: VIEWPORT, isMobile: true, hasTouch: true, locale: "ar-SA",
  userAgent: `${LAB_TOOLING_UA} (a11y sweep)`,
});
const page = await ctx.newPage();
const crashes = [];
page.on("pageerror", (e) => crashes.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") crashes.push(m.text()); });

let findings = 0;
let checked = 0;
let dialogs = 0;
/** ‏هل كُنِست `/login` فعلًا؟ لا تُعدّ في `STATIC_ROUTES` لأنّها تُزار قبل الدخول. */
let loginSwept = false;
/** ‏محطاتٌ تنزاح أفقيًّا — صنفٌ لا تراه قواعد الوصولية، ويُعطّل الاستعمال بيدٍ واحدة. */
let sideways = 0;
/** ‏عنوان كل محطة — يُدقَّق دفعةً واحدة في الآخر، فالتكرار لا يُرى إلا بالمقارنة. */
const titles = [];
const report = (where, r) => {
  checked += r.checked;
  if (!r.tiny.length && !r.nameless.length) return;
  findings += r.tiny.length + r.nameless.length;
  console.log(`\n${where}`);
  r.tiny.forEach((t) => console.log(`  هدف صغير: ${t}`));
  r.nameless.forEach((n) => console.log(`  بلا اسم:  ${n}`));
};

/** ‏يقيس الانزياح الأفقي في المحطة الحالية ويُسمّي جانيه. */
async function reportSideways(where) {
  const r = await page.evaluate(SIDEWAYS, VIEWPORT.width);
  if (!r.px) return;
  sideways++; findings++;
  console.log(`\n${where}\n  انزياح أفقي: ${r.px}px — ${r.culprit ?? "الجاني لم يُحدَّد"}`);
}

/** يفتح الحوار الرئيسي إن وُجد، ويكنس داخله، ثم يغلقه. لا يضغط ما يغيّر حالة. */
async function probeDialog(where) {
  const names = await page.$$eval("main button", (els) =>
    els.map((e) => (e.textContent || "").trim()).filter(Boolean));
  /*
   * ‏**كلُّ** حوارٍ في الصفحة لا أوّلُه. كانت تفتح واحدًا وتمضي، فصفحةُ الاختبارات فيها
   * ‏حواران («اختبار جديد» و«رفع بيانات الحقل») ولم يُكنَس إلا الأوّل — والعدد المطبوع
   * ‏يبقى كما هو فلا شيء يشي بأنّ شيئًا فات.
   */
  const targets = [...new Set(names.filter((n) => OPENS_FORM.test(n) && !CHANGES_STATE.test(n)))];
  for (const target of targets) {
    try {
      await page.getByRole("button", { name: target, exact: true }).first().click({ timeout: 5_000 });
      await page.waitForSelector("[role=dialog]", { timeout: 5_000 });
      dialogs++;
      report(`${where} → حوار «${target}»`, await page.evaluate(AUDIT));
      await page.keyboard.press("Escape");
      await page.waitForSelector("[role=dialog]", { state: "detached", timeout: 5_000 });
    } catch {
      /* ‏لا حوار خلف الزر، أو لم يُغلق بـEscape — الثانية عيب حقيقي يظهر في مشية يدوية */
    }
  }
}

async function visit(route) {
  try {
    await page.goto(BASE + route, { waitUntil: "networkidle", timeout: 45_000 });
    // ‏المسار **بعد** التحويل: مساران يهبطان على صفحةٍ واحدة تحويلٌ لا تكرارُ عنوان.
    titles.push({ path: new URL(page.url()).pathname, title: (await page.title()).trim() });
    report(route, await page.evaluate(AUDIT));
    await reportSideways(route);
    await probeDialog(route);
  } catch (e) {
    findings++;
    console.log(`\n${route}\n  تعذّرت الزيارة: ${String(e).split("\n")[0]}`);
  }
}

/*
 * ‏**٠. `/login` — قبل الدخول.** أوّلُ صفحةٍ يراها كلُّ من يفتح النظام، **ولم تُكنَس
 * ‏مرّةً واحدة**: الكنسة كانت تمرّ عليها لتضغط زرّ الدور ثم تمضي، فلا تُدقّق. وسطحٌ
 * ‏تعبره الأداةُ ليس سطحًا فحصته — وهذا هو عيبُ `/notifications` نفسُه في موضعٍ أقدم.
 * ‏ولا يمكن زيارتُها بعد الدخول (تُحوّل إلى اللوحة)، فموضعُها هنا بالضبط لا في القائمة.
 */
await page.goto(BASE + "/login", { waitUntil: "networkidle", timeout: 45_000 });
titles.push({ path: new URL(page.url()).pathname, title: (await page.title()).trim() });
report("/login", await page.evaluate(AUDIT));
loginSwept = true;

await page.getByRole("button", { name: /^م\. حمزة/ }).click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 45_000 });

// ‏١. القوائم والصفحات الثابتة
for (const route of STATIC_ROUTES) await visit(route);

// ‏٢. صفحات التفصيل — بمعرّفات حيّة تُلتقط من القوائم نفسها
const details = [];
for (const src of DETAIL_SOURCES) {
  await page.goto(BASE + src.list, { waitUntil: "networkidle", timeout: 45_000 });
  const links = await page.$$eval(
    `main a[href^="${src.prefix}"]`,
    (els, prefix) => els
      .map((e) => ({ href: new URL(e.href).pathname, label: (e.textContent || "").trim() }))
      .filter((l) => l.href !== prefix.replace(/\/$/, "") && l.href.length > prefix.length),
    src.prefix,
  );
  /*
   * ‏رابطٌ هو نفسه **مسارٌ ثابت** ليس تفصيلًا. كشفه فحصُ العناوين نفسه لحظةَ إضافته:
   * `/reports` تُظهر زرّ «تقرير جديد» ← `/reports/new`، فالتُقط معرّفًا، فزار الفحصُ
   * `/reports/new/edit` — وهي صفحة ٤٠٤ ترث عنوان الجذر. أي أن **`/reports/{id}`
   * ‏وتحريره لم يُكنسا قطّ**، وكان العدّ يقول ٤٩ محطة فيبدو أنهما فيها. ونفس المصيدة
   * ‏تنصبها `/samples/labels` تحت `/samples/`.
   */
  const detailLinks = links.filter((l) => !STATIC_ROUTES.includes(l.href));
  if (links.length && !detailLinks.length) {
    console.log(`\n${src.list}\n  كل الروابط مسارات ثابتة — لا تفصيل يُكنس من هنا.`);
  }
  const picked = [];
  const labels = new Set();
  for (const l of detailLinks) {
    if (src.perLabel) {
      if (labels.has(l.label)) continue;
      labels.add(l.label);
    }
    picked.push(l.href);
    if (!src.perLabel) break;
  }
  if (!picked.length) console.log(`\n${src.list}\n  لا صفوف — التفصيل غير مفحوص من هنا.`);
  for (const href of picked) {
    details.push(href);
    for (const suffix of src.then ?? []) details.push(href + suffix);
  }
}
for (const route of details) await visit(route);

/*
 * ‏٣. **صفحة نتيجة التحقّق** — ما يفتحه عميلُ حمزة حين يمسح الـQR من الورقة، على هاتفه،
 * ‏وغالبًا بلا حساب. لم تكن في أي كنسة: ليست في القائمة الجانبية ولا في قائمةٍ يُقرأ منها
 * ‏معرّف. وأوّل زيارةٍ لها وجدت رابط «تحقّق من رقم آخر» بارتفاع ٢٠px.
 * ‏والرمز يُلتقط من صفحة الشهادة («صفحة التحقق العامة») فلا يُكتب هنا ولا يُطبع.
 */
const certRoute = details.find((d) => /^\/certificates\/[0-9a-f-]{36}$/.test(d));
if (certRoute) {
  await page.goto(BASE + certRoute, { waitUntil: "networkidle", timeout: 45_000 });
  const verifyPath = await page
    .$eval('a[href*="/verify/"]', (e) => new URL(e.href).pathname)
    .catch(() => null);
  if (verifyPath) {
    details.push(verifyPath);
    await visit(verifyPath);
  } else {
    console.log(`\n${certRoute}\n  لا رابط تحقّق ظاهر — صفحة النتيجة العامّة غير مفحوصة.`);
  }
} else {
  console.log(`\n/certificates\n  لا شهادات — صفحة النتيجة العامّة غير مفحوصة.`);
}

/*
 * ‏٤. **عنوان الصفحة.** لا يراه `tsc` ولا `eslint` ولا اختبارُ وحدة، وإخفاقه صامت:
 * ‏خطأٌ مطبعيّ في `generateMetadata`، أو تصديرُها من مسارٍ فوقه `layout.tsx` — وNext
 * ‏يسقط إلى عنوان الأب بلا رسالةٍ ولا إخفاق. والأثر يُقاس في مجلّد المهندس: Chrome
 * ‏يقترح `document.title` اسمًا لملفّ الـPDF، فتقريرا عميلين يُحفظان باسمٍ واحد.
 *
 * ‏والمخالفات الثلاث وشرطُ «المسارات المتقاربة» موصوفةٌ في `src/lib/seo/title-faults.mts`.
 */
const faults = titleFaults(titles, ROOT_TITLE);
if (faults.length) {
  findings += faults.length;
  console.log("\nعناوين الصفحات");
  faults.forEach((f) => console.log(`  ${f}`));
}

const stops = STATIC_ROUTES.length + details.length + (loginSwept ? 1 : 0);
console.log(
  findings === 0
    ? `\n✔ ${stops} محطة · ${dialogs} حوارًا · ${checked} عنصرًا · ${titles.length} عنوانًا · ${sideways} انزياحًا · لا مخالفات.`
    : `\n✗ ${findings} مخالفة — من ${stops} محطة · ${dialogs} حوارًا · ${checked} عنصرًا · ${titles.length} عنوانًا · ${sideways} انزياحًا.`,
);
if (crashes.length) console.log("انهيارات:", [...new Set(crashes)].join(" | "));
await browser.close();
process.exit(findings === 0 && crashes.length === 0 ? 0 : 1);
