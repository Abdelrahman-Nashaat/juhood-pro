/**
 * ‏من يملك تصحيح **أثر القياس** (تاريخ التنفيذ + الأجهزة المستخدمة)، ومتى.
 *
 * ## العطل الذي وُلدت هذه الوحدة لإصلاحه
 *
 * بوابة الشهادة تُطالب بشيئين: `performed_date` مسجَّل، وجهاز معاير سارٍ **يوم التنفيذ**
 * لكل متطلَّب. وكلا الحقلين كان يُجمَّد عند `status = 'approved'`:
 *   - `setTestPerformedDateAction` → «الاختبار معتمد ولا يمكن تعديل تاريخ تنفيذه»
 *   - `setTestEquipmentAction`     → «الاختبار معتمد ولا يمكن تعديل أجهزته»
 * والإصدار لا يحدث إلا **بعد** الاعتماد. ولا يوجد في المنتج مسار «سحب اعتماد».
 *
 * فالنتيجة كانت طريقًا مسدودًا مغلقًا من طرفيه: اختبارٌ اعتُمد بلا تاريخ تنفيذ أو بلا ربط
 * أجهزة **لا يمكن أن يُشهَّد أبدًا**، والبوابة تشرح للمستخدم بالضبط ما ينقص ثم تُجمِّد كل حقل
 * طلبَته. أربعة اختبارات معتمدة على الإنتاج كانت في هذه الحالة، وكنتُ قد سجّلتُها في الذاكرة
 * على أنها «واجبٌ على م. حمزة» — والحقيقة أن المنتج كان يمنعه من أدائه.
 *
 * ## القاعدة
 *
 * حدّ التجميد هو **وجود شهادة سارية**، لا الاعتماد:
 *   - قبل الاعتماد          → `tests.enter` (كما كان — لا تغيير على مسار الإدخال).
 *   - بعده وبلا شهادة سارية → `tests.review`: من يملك الاعتماد يملك تصحيح أثره، ويُسجَّل في
 *                             سجلّ التدقيق. لا يفعلها الفنّي بعد توقيع المراجع.
 *   - وشهادةٌ سارية         → مجمَّد للجميع. اللقطة موقَّعة (`content_hash`)، وتغيير الأثر
 *                             تحتها يجعل السجلّ يكذب. المسار الصحيح: إلغاء الشهادة ثم التصحيح
 *                             ثم إعادة الإصدار — وهو مسار موجود، وهو نفسه أثرٌ مُوثَّق.
 *
 * النتائج نفسها (`raw_inputs`/`computed`/`passed`) تبقى مجمَّدة بالاعتماد كما هي؛ هذه الوحدة
 * لا تمسّها. الفرق أن تاريخ التنفيذ والأجهزة **بياناتُ كيف أُجري العمل** لا نتيجته.
 */

export type TraceabilityEditInput = {
  /** `tests.status` */
  status: string;
  /** ‏شهادة حالتها `valid` صادرة لهذا الاختبار. الملغاة والمحدَّثة لا تُجمِّد. */
  hasValidCertificate: boolean;
  canEnter: boolean;
  canReview: boolean;
};

export type TraceabilityEditPolicy = {
  editable: boolean;
  /** ‏سبب المنع بالعربية — يُعرض مكان الحقل، فلا يبقى «معطَّل بلا تفسير». */
  reason: string | null;
  /** ‏تصحيح بعد الاعتماد: يستوجب قيدًا في سجلّ التدقيق. */
  postApproval: boolean;
};

export function traceabilityEditPolicy(input: TraceabilityEditInput): TraceabilityEditPolicy {
  const { status, hasValidCertificate, canEnter, canReview } = input;

  if (hasValidCertificate) {
    return {
      editable: false,
      reason:
        "صدرت لهذا الاختبار شهادة سارية، وأثر القياس مجمَّد تحتها. لتصحيحه: ألغِ الشهادة من صفحتها، صحّح، ثم أعد الإصدار.",
      postApproval: false,
    };
  }

  if (status !== "approved") {
    return {
      editable: canEnter,
      reason: canEnter ? null : "ليست لديك صلاحية تعديل بيانات الاختبار.",
      postApproval: false,
    };
  }

  return {
    editable: canReview,
    reason: canReview
      ? null
      : "الاختبار معتمد — تصحيح تاريخ التنفيذ أو الأجهزة بعد الاعتماد يتطلب صلاحية المراجعة والاعتماد.",
    postApproval: true,
  };
}

/**
 * ‏هل تغيّرت مجموعة الأجهزة فعلًا؟ — شرطُ قيدِ التدقيق.
 *
 * ‏`setTestPerformedDateAction` تستدعي `setTestEquipmentAction` بالمجموعة نفسها بعد تصحيح
 * ‏التاريخ، لتُعيد حلّ شهادة المعايرة على اليوم الجديد. فكان كل تصحيح تاريخ يُخلِّف في السجلّ
 * ‏صفَّ «تصحيح أجهزة» بـ`before` مطابقة لـ`after` — شهادةٌ على تغييرٍ لم يقع، في الدفتر الوحيد
 * ‏الذي يقرؤه المدقّق ليعرف ما مُسَّ بعد توقيع المراجع. ونقرُ «حفظ» مرتين كان يفعلها أيضًا.
 *
 * ‏و`before === null` تعني **تعذّرت القراءة** لا «لا أجهزة»: عندها لا نستطيع إثبات عدم
 * ‏التغيير، فيُقيَّد الصفّ. الترتيب لا يهمّ — المجموعة لا الترتيب.
 */
export function instrumentSetChanged(before: string[] | null, after: string[]): boolean {
  if (before === null) return true;
  if (before.length !== after.length) return true;
  const seen = new Set(before);
  return after.some((id) => !seen.has(id));
}
