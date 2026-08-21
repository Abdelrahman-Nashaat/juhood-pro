/**
 * ‏ما الذي يُعرِّف اختبارًا في قائمةٍ من عشرات الاختبارات المتشابهة الاسم.
 *
 * ‏الاختبار في جهود يُعلَّق على واحدٍ من ثلاثة: **عيّنة** (فحوص المختبر)، أو **جسّة**
 * ‏(الاختراق القياسي — لا عيّنة له أصلًا)، أو **طلب خدمة** وحده. وقائمة الاختبارات كانت
 * ‏تعرض رمز العيّنة فقط، فكل فحص جسّة يظهر شَرطةً `—` بلا أي تمييز: عشرة صفوف اسمها
 * ‏«الاختراق القياسي (SPT)» وتاريخها اليوم نفسه، لا يفرّق بينها شيء. والمعلومة موجودة في
 * ‏القاعدة (`borehole_id`, `request_id`) ولم تكن تُقرأ.
 *
 * ‏الترتيب هنا من الأخصّ إلى الأعمّ: العيّنة تُعرِّف أدقّ من الجسّة، والجسّة أدقّ من الطلب.
 * ‏والسياق يأتي من الطبقة الأعلى (اسم المشروع أو عنوان الطلب) ليفرّق بين رمزين متشابهين.
 */

export type TestSubjectSource = {
  samples?: { id: string; code: string | null } | null;
  boreholes?: { id: string; code: string | null; projects?: { name_ar: string | null } | null } | null;
  service_requests?: { id: string; serial: string | null; title: string | null } | null;
};

export type TestSubject = {
  /** ‏الرمز المعروض — `null` حين لا تحمل القاعدة أي مُعرِّف (فلا يُختلق واحد). */
  code: string | null;
  /** ‏سطر تمييزٍ تحت الرمز حين يتشابه رمزان: المشروع أو عنوان الطلب. */
  context: string | null;
  /** ‏وجهة النقر — الكيان الذي جاء منه الرمز. */
  href: string | null;
  kind: "sample" | "borehole" | "request" | "none";
};

const NONE: TestSubject = { code: null, context: null, href: null, kind: "none" };

/** ‏فراغٌ أو مسافات = لا قيمة. حقلٌ ناقص يُترك ناقصًا ولا يُملأ بقيمة افتراضية. */
function clean(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  return s.length ? s : null;
}

export function testSubject(t: TestSubjectSource): TestSubject {
  const requestTitle = clean(t.service_requests?.title);

  const sampleCode = clean(t.samples?.code);
  if (sampleCode && t.samples) {
    return {
      code: sampleCode,
      context: requestTitle,
      href: `/samples/${t.samples.id}`,
      kind: "sample",
    };
  }

  const boreholeCode = clean(t.boreholes?.code);
  if (boreholeCode && t.boreholes) {
    return {
      code: boreholeCode,
      context: clean(t.boreholes.projects?.name_ar) ?? requestTitle,
      href: `/boreholes/${t.boreholes.id}`,
      kind: "borehole",
    };
  }

  const serial = clean(t.service_requests?.serial);
  if (serial && t.service_requests) {
    return {
      code: serial,
      context: requestTitle,
      href: `/requests/${t.service_requests.id}`,
      kind: "request",
    };
  }

  return NONE;
}

/**
 * ‏الرمز وحده، بترتيب `testSubject` نفسه، بلا حاجةٍ إلى المعرّفات.
 *
 * ‏عنوانُ التبويب (`generateMetadata`) يحتاج الرمز ولا يحتاج رابطًا، فاستدعاءُ `testSubject`
 * ‏هناك يفرض جلب ثلاثة `id` لا تُستعمل. والخطر الحقيقي أن ينفصل الترتيبان بمرور الوقت،
 * ‏فيُعرَّف الاختبار في القائمة بعيّنته وفي التبويب بجسّته. يشدّهما اختبارٌ يقارن الاثنين
 * ‏على المدخلات الثمانية كلّها — فالانفصال يصير إخفاقًا لا مفاجأة.
 */
export function subjectCodeOnly(t: {
  samples?: { code: string | null } | null;
  boreholes?: { code: string | null } | null;
  service_requests?: { serial: string | null } | null;
}): string | null {
  return clean(t.samples?.code) ?? clean(t.boreholes?.code) ?? clean(t.service_requests?.serial);
}
