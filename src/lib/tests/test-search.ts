/**
 * ‏بناء شرط تصفية قائمة الاختبارات من مُعرِّفات مُحلّة (عيّنات · جسّات · طلبات).
 *
 * ‏لماذا سقفٌ أصلًا: PostgREST يستقبل `in.(…)` في **سطر الطلب** (GET)، وللبوّابة حدٌّ
 * ‏لطول سطر الطلب. قِيس على القاعدة نفسها لا قُدِّر:
 *
 * | مُعرِّفات لكل شرط (×٣ شروط) | طول الاستعلام | النتيجة |
 * |---|---|---|
 * | ١٠٠ | ١١٫١ ك | ✅ |
 * | ١٢٠ | ١٣٫٤ ك | ✅ |
 * | ١٤٠ | ١٥٫٦ ك | ❌ فشل الاتصال |
 * | ٣٠٠ | ٣٣٫٣ ك | ❌ Bad Request |
 * | ١٢٠٠ | ١٣٣ ك | ❌ 414 Request-URI Too Large |
 *
 * ‏فالحدّ الفعليّ بين ١٢٠ و١٤٠، والسقف ١٠٠ بهامش. **وأوّل كتابةٍ لهذا البحث اختارت ٣٠٠**
 * ‏— أي بحثٌ عن مشروعٍ كبير كان سينكسر على وجه المستخدم بلا سببٍ مفهوم.
 *
 * ‏وحين يُقتطع: **يُقال.** سقفٌ صامت يجعل نتيجةً ناقصة تُقرأ كاملة — وهي الكذبة نفسها التي
 * ‏كانت الأداة تقولها حين طبعت «لا مخالفات» وهي عمياء.
 */

/** ‏سقف مقيس (انظر الجدول أعلاه)، لا رقم مُختار. */
export const SEARCH_ID_CAP = 100;

export type SearchIdSets = {
  samples: string[];
  boreholes: string[];
  requests: string[];
};

export type SearchFilter = {
  /** ‏شرط `or` جاهز لـPostgREST، أو `null` حين لا شيء يُصفّى به. */
  filter: string | null;
  /** ‏طابق البحث أكثر ممّا يسع الاستعلام — النتيجة ناقصة ويجب أن يُقال ذلك. */
  truncated: boolean;
  /** ‏لم يطابق البحث شيئًا: صفر نتائج، **لا** القائمة كاملة. */
  matchless: boolean;
};

export function buildSearchFilter(sets: SearchIdSets): SearchFilter {
  let truncated = false;
  const clause = (column: string, ids: string[]) => {
    const unique = [...new Set(ids)];
    if (unique.length > SEARCH_ID_CAP) truncated = true;
    const capped = unique.slice(0, SEARCH_ID_CAP);
    return capped.length ? `${column}.in.(${capped.join(",")})` : null;
  };

  const clauses = [
    clause("sample_id", sets.samples),
    clause("borehole_id", sets.boreholes),
    clause("request_id", sets.requests),
  ].filter((c): c is string => c !== null);

  return {
    filter: clauses.length ? clauses.join(",") : null,
    truncated,
    matchless: clauses.length === 0,
  };
}
