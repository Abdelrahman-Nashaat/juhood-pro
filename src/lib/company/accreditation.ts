/**
 * ‏هل يجوز لهذه الوثيقة أن تحمل ادّعاء اعتماد؟ — قرارٌ واحد، في مكانٍ واحد.
 *
 * ‏**لماذا دالّة نقيّة ومركزيّة:** ادّعاء الاعتماد أخطر سطرٍ يُطبع على ورقة مختبر. إن
 * ‏طُبع بغير حقّ فهو ادّعاء كاذب على وثيقة رسمية تُسلَّم لعميل وتُرفع لجهة حكومية،
 * ‏وعقوبته سحبُ الاعتماد نفسه لا مجرّد تصحيح. وإن تكرّر منطقُه في ست وثائق انحرف في
 * ‏واحدة بصمت. فالقرار هنا وحده، ومعه اختباراتُه.
 *
 * ‏**المصدر الأوّليّ:** `GAC TN 6.0` v5.1 (7 نوفمبر 2021) — «Policy on the Use of the GAC
 * ‏logo, GAC endorsement and references to accreditation». وكل شرطٍ أدناه معه رقم بنده.
 *
 * ‏**والقاعدة الحاكمة فوقها كلّها:** ما لا يُثبَت لا يُطبع. الصفّ الغائب من جدول النطاق
 * ‏يعني «خارج النطاق»، والتاريخ المجهول يعني «لا يُدَّعى» — لا العكس. وهو نفس مبدأ
 * ‏«حقلٌ ناقص يُحذف ولا يُملأ بقيمة افتراضية»، مطبَّقًا على أعلى حقلٍ خطرًا في الصفحة.
 */

/** ‏جهةُ اعتمادٍ نعرف قواعد ذكرها. نصٌّ حرّ هنا يعني رمزًا لا نعرف شروطه. */
export type AccreditationBody = "gac" | "sac";

export const BODY_LABEL_AR: Record<AccreditationBody, string> = {
  gac: "مركز اعتماد دول مجلس التعاون (GAC)",
  sac: "المركز السعودي للاعتماد",
};

export const BODY_LABEL_EN: Record<AccreditationBody, string> = {
  gac: "GCC Accreditation Center (GAC)",
  sac: "Saudi Accreditation Center",
};

/**
 * ‏نصّ الاعتماد الذي يجيزه `TN 6.0 §4.2` للمختبرات المعتمدة على ISO/IEC 17025 —
 * **حرفيًّا كما ورد**، لأن الوثيقة تجيز هذا النصّ لا صياغةً تعادله.
 *
 * ‏(الوثيقة الأصلية تكتبها `ISOILAC` في هذا الموضع و`ISO-ILAC-IAF` في مواضع أخرى؛
 * ‏المكتوب هنا هو الصيغة الصحيحة لاسم البيان، والباقي منقولٌ بلا تصرّف.)
 */
export const GAC_ISO17025_STATEMENT_EN =
  "This laboratory is accredited in accordance with the recognized International Standard ISO/IEC 17025. " +
  "This accreditation demonstrates technical competence for a defined scope and the operation of a laboratory " +
  "quality management system (refer to joint ISO-ILAC-IAF Communiqué dated April 2017)";

/** ‏ترجمةٌ للقارئ العربيّ تُعرض **بجانب** النصّ الإنجليزيّ لا بدلًا منه. */
export const GAC_ISO17025_STATEMENT_AR =
  "هذا المختبر معتمد وفقًا للمواصفة الدولية المعترف بها ISO/IEC 17025، وهذا الاعتماد يثبت الكفاءة الفنية " +
  "لنطاقٍ محدَّد وتشغيل نظام إدارة جودةٍ مخبريّ (راجع البيان المشترك ISO-ILAC-IAF الصادر في أبريل 2017).";

/**
 * `TN 6.0 §4.2`: ‏من استعمل النصّ أعلاه **يلزمه** أن يوفّر البيان المشترك أو منفذًا إليه
 * ‏ضمن ما يُسلَّم للعميل. والورقة المطبوعة لا تحمل ملفًّا ⇒ يُطبع منفذٌ إليه.
 */
export const ISO_ILAC_IAF_COMMUNIQUE_URL =
  "https://ilac.org/publications-and-resources/ilac-documents/joint-iso-ilac-iaf-communique/";

export type AccreditationSettings = {
  accreditation_body?: string | null;
  accreditation_cert_no?: string | null;
  accreditation_name?: string | null;
  accreditation_location?: string | null;
  accreditation_standard?: string | null;
  accreditation_valid_from?: string | null;
  accreditation_valid_to?: string | null;
  accreditation_symbol_url?: string | null;
  accreditation_scope_url?: string | null;
};

/** ‏سطرٌ من وثيقة نطاق الاعتماد: طريقةٌ بعينها، بمدّتها. */
export type ScopeEntry = {
  test_key: string;
  standard?: string | null;
  valid_from?: string | null;
  valid_to?: string | null;
};

export type ClaimBlockReason =
  | "no_body"
  | "no_cert_no"
  | "no_expiry"
  | "not_yet_valid"
  | "expired"
  | "nothing_in_scope";

/** ‏سببٌ يُشرح لموظّف الإعدادات — ولا يُطبع على وثيقة أبدًا. */
export const BLOCK_REASON_AR: Record<ClaimBlockReason, string> = {
  no_body: "لم تُحدَّد جهة الاعتماد.",
  no_cert_no: "رقم شهادة الاعتماد فارغ — والقواعد تشترط ذكر الادّعاء مقرونًا به (TN 6.0 §4.2).",
  no_expiry: "تاريخ نهاية صلاحية الاعتماد فارغ — بدونه لا تُثبت السريان يوم الفحص.",
  not_yet_valid: "تاريخ الفحص يسبق بداية سريان الاعتماد.",
  expired: "الاعتماد منتهٍ في تاريخ الفحص — والادّعاء عن مدّةٍ غير سارية ممنوع (AC 12.0).",
  nothing_in_scope: "لا يقع أيٌّ من فحوص هذه الوثيقة داخل نطاق الاعتماد — والادّعاء حينها ممنوع (TN 6.0 §4.2).",
};

export type AccreditationClaim =
  | { ok: false; reason: ClaimBlockReason }
  | {
      ok: true;
      body: AccreditationBody;
      bodyLabelAr: string;
      bodyLabelEn: string;
      certNo: string;
      /** ‏الاسم كما في وثيقة النطاق — قد يخالف الاسم التجاري المطبوع في الترويسة. */
      name: string | null;
      location: string | null;
      /** ‏الرمز كما زوّدت به الجهة. `null` ⇒ يُذكر الاعتماد نصًّا بلا رمز. */
      symbolUrl: string | null;
      /** ‏نصّ الاعتماد إن كانت الجهة تجيز نصًّا منصوصًا؛ `null` لغيرها. */
      statementAr: string | null;
      statementEn: string | null;
      communiqueUrl: string | null;
      /** ‏فحوص هذه الوثيقة الواقعة داخل النطاق. */
      inScope: string[];
      /** ‏وما وقع خارجه — **يجب تمييزه بوضوح على الوثيقة** (TN 6.0 §4.2). */
      outOfScope: string[];
    };

function clean(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  return s === "" ? null : s;
}

/** ‏مقارنة تواريخ بصيغة `YYYY-MM-DD` نصًّا: تتفادى مناطق الزمن التي تُزحزح يومًا كاملًا. */
function dayOf(v: string | null | undefined): string | null {
  const s = clean(v);
  if (!s) return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return m ? m[1] : null;
}

/**
 * ‏هل الطريقة داخل نطاق الاعتماد **في ذلك التاريخ**؟
 *
 * ‏وتاريخُ الحكم هو **تاريخ إجراء الفحص** لا اليوم — بنفس ما استقرّ عليه حكمُ معايرة
 * ‏الجهاز في هذا المشروع. فحصٌ أُجري تحت اعتمادٍ ساري يبقى مُعتمَدًا وإن انتهى الاعتماد
 * ‏بعده، وفحصٌ أُجري بعد الانتهاء لا يصير معتمَدًا بتجديدٍ لاحق.
 */
export function isMethodInScope(scope: ScopeEntry[], testKey: string, atDate: string | null): boolean {
  const row = scope.find((s) => s.test_key === testKey);
  if (!row) return false; // ‏الصفّ الغائب = خارج النطاق. تخلّفٌ آمن بقصد.
  const at = dayOf(atDate);
  if (!at) return true; // ‏بلا تاريخ حكم، لا تُضيَّق مدّة الصفّ — تكفي البوّابة العامّة أدناه.
  const from = dayOf(row.valid_from);
  const to = dayOf(row.valid_to);
  if (from && at < from) return false;
  if (to && at > to) return false;
  return true;
}

/**
 * ‏فحصٌ واحد على وثيقة، وتاريخُ إجرائه هو.
 *
 * ‏وثيقةٌ مُجمَّعة تضمّ فحوصًا أُجريت في تواريخ مختلفة — وقد يقع بعضها داخل مدّة
 * ‏الاعتماد وبعضها خارجها. فالحكم يجري **لكلّ فحصٍ بتاريخه**، لا بتاريخٍ واحد للوثيقة
 * ‏كلّها؛ وإلّا حملت نتيجةٌ أُجريت قبل منح الاعتماد علامةً لم تكن لها يومئذٍ.
 */
export type ClaimSubject = string | { testKey: string; atDate?: string | null };

function subjectKey(s: ClaimSubject): string {
  return typeof s === "string" ? s : s.testKey;
}
function subjectDate(s: ClaimSubject, fallback: string | null): string | null {
  return typeof s === "string" ? fallback : (s.atDate ?? fallback);
}

/** ‏هل تُغطّي مدّةُ شهادة الاعتماد هذا اليوم؟ (`null` = لا تاريخ ⇒ لا تضييق). */
function labWindowCovers(settings: AccreditationSettings, day: string | null): boolean {
  if (!day) return true;
  const from = dayOf(settings.accreditation_valid_from);
  const to = dayOf(settings.accreditation_valid_to);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

/**
 * ‏قرار الادّعاء لوثيقةٍ تحمل الفحوص `subjects` ومرجعُها الزمنيّ `atDate`.
 *
 * `atDate` ‏= تاريخ إجراء الفحص للكشف المفرد، وتاريخ الإصدار للتقرير المُجمَّع
 * ‏والشهادة. و`null` يعني «لا تاريخ معلوم» ⇒ يُحكَم على المدّة العامّة وحدها.
 * ‏وكل عنصرٍ في `subjects` يجوز أن يحمل تاريخه الخاصّ فيسبق `atDate` في حكم نطاقه.
 */
export function accreditationClaim(
  settings: AccreditationSettings | null | undefined,
  scope: ScopeEntry[],
  subjects: ClaimSubject[],
  atDate: string | null,
): AccreditationClaim {
  const bodyRaw = clean(settings?.accreditation_body);
  if (bodyRaw !== "gac" && bodyRaw !== "sac") return { ok: false, reason: "no_body" };
  const body: AccreditationBody = bodyRaw;

  // §4.2 — ‏«When accompanied by the organization's GAC Certificate Number».
  const certNo = clean(settings?.accreditation_cert_no);
  if (!certNo) return { ok: false, reason: "no_cert_no" };

  // ‏شهادةُ اعتمادٍ بلا نهاية صلاحية ليست شهادة اعتماد. وبلا نهايةٍ لا يُثبت السريان.
  const to = dayOf(settings?.accreditation_valid_to);
  if (!to) return { ok: false, reason: "no_expiry" };

  const at = dayOf(atDate);
  const from = dayOf(settings?.accreditation_valid_from);
  if (at) {
    // §4.2 — ‏ممنوع الادّعاء لطالب اعتمادٍ لم يُمنح بعد.
    if (from && at < from) return { ok: false, reason: "not_yet_valid" };
    // AC 12.0 — ‏التعليق والسحب: خارج المدّة لا ادّعاء.
    if (at > to) return { ok: false, reason: "expired" };
  }

  // §4.2 — ‏ممنوع الادّعاء على وثيقةٍ **لا يقع أيٌّ من عملها** داخل النطاق.
  // ‏وكلُّ فحصٍ يُحكَم بتاريخه: مدّةُ الشهادة **ومدّةُ الطريقة** معًا يوم إجرائه.
  const seen = new Map<string, string | null>();
  for (const s of subjects) {
    const k = clean(subjectKey(s));
    if (!k) continue;
    if (!seen.has(k)) seen.set(k, subjectDate(s, atDate));
  }
  const inScope: string[] = [];
  const outOfScope: string[] = [];
  for (const [k, day] of seen) {
    const covered = labWindowCovers(settings ?? {}, day) && isMethodInScope(scope, k, day);
    (covered ? inScope : outOfScope).push(k);
  }
  if (inScope.length === 0) return { ok: false, reason: "nothing_in_scope" };

  return {
    ok: true,
    body,
    bodyLabelAr: BODY_LABEL_AR[body],
    bodyLabelEn: BODY_LABEL_EN[body],
    certNo,
    name: clean(settings?.accreditation_name),
    location: clean(settings?.accreditation_location),
    symbolUrl: clean(settings?.accreditation_symbol_url),
    // ‏النصّ المنصوص عليه في `TN 6.0` وثيقةُ **GAC** وحدها. ولا أُلبِسه لجهةٍ أخرى لم
    // ‏أقرأ سياستها — فالمركز السعودي يُذكر بجهته ورقمه، بلا نصٍّ أنسبه إليه بالقياس.
    statementAr: body === "gac" ? GAC_ISO17025_STATEMENT_AR : null,
    statementEn: body === "gac" ? GAC_ISO17025_STATEMENT_EN : null,
    communiqueUrl: body === "gac" ? ISO_ILAC_IAF_COMMUNIQUE_URL : null,
    inScope,
    outOfScope,
  };
}
