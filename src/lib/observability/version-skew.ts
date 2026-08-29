/**
 * ‏**خطأُ فارق النسخة: صفحةٌ مفتوحة من إصدارٍ نُشر فوقه إصدارٌ آخر.**
 *
 * ‏وقع فعلًا على الإنتاج ووصل صندوق `/audit/errors`: مرّتان على **`/login`** يوم
 * ‏٢٠٢٦-٠٨-١٤ من النشرة `bd3ca96`، برسالةٍ إنجليزيّة خامّ يراها المستخدم:
 * «An unexpected response was received from the server.» ‏— وهي رسالةُ Next حين يُرسَل
 * ‏إجراءُ خادمٍ من حزمةٍ قديمة إلى نشرةٍ جديدة: مُعرّف الإجراء تغيّر فلا يُوجد له مُقابل.
 *
 * ‏**ولماذا لم يكن زرّ «إعادة المحاولة» يُصلحها:** `reset()` يُعيد التصيير من **نفس**
 * ‏الحزمة القديمة، ومعرّفُ الإجراء فيها هو المفقود. فالزرّ يُعيد الخطأ نفسَه بلا نهاية —
 * ‏دربٌ مسدود يبدو مخرجًا. الذي يُصلحها تحميلٌ كاملٌ يجلب الحزمة الجديدة.
 *
 * ‏و«حماية الفارق» في Vercel تُلغي الصنف من أصله، لكنّها ميزةٌ في خطّة مدفوعة —
 * ‏فالعلاج هنا داخل التطبيق، ويعمل على أيّ خطّة.
 *
 * ⚠️ **وحدُّه المُعلَن:** الرسالة نفسُها تخرج أيضًا حين يُرجع إجراءُ خادمٍ خطأ ٥٠٠.
 * ‏فالتحميل لا يُعاد إلّا **مرّة واحدة** في النافذة؛ وإن عاد الخطأ ظهرت الشاشةُ برمز
 * ‏المتابعة. تحميلٌ يتكرّر بلا حدّ أسوأ من الخطأ الذي يداويه.
 */

/** ‏نافذةُ منع التكرار: تحميلٌ واحدٌ في الدقيقة لكل تبويب. */
const WINDOW_MS = 60_000;
const KEY = "jpro:skew-reload-at";

const SKEW_RE =
  /An unexpected response was received from the server|Failed to find Server Action|Connection closed\b/i;

export function isVersionSkewError(error: { message?: string; digest?: string } | null | undefined): boolean {
  if (!error) return false;
  return SKEW_RE.test(`${error.message ?? ""} ${error.digest ?? ""}`);
}

/**
 * ‏يُعيد التحميل مرّةً واحدة إن كان الخطأ من هذا الصنف. يُعيد `true` إن قرّر التحميل —
 * ‏فتمتنع الشاشةُ عن الوميض قبل أن يبدأ.
 *
 * ‏والوقتُ يُحفَظ في `sessionStorage`: تبويبٌ واحد، وينتهي بإغلاقه. و`try` حوله لأنّ
 * ‏المتصفّح قد يمنع التخزين (تصفّحٌ خاصّ، أو منعُ بيانات المواقع) — وحينها لا نُعيد
 * ‏التحميل إطلاقًا: الامتناع أسلمُ من حلقةٍ لا تُوقفها ذاكرة.
 */
export function reloadOnVersionSkew(error: { message?: string; digest?: string } | null | undefined): boolean {
  if (typeof window === "undefined" || !isVersionSkewError(error)) return false;
  let last = 0;
  try {
    last = Number(window.sessionStorage.getItem(KEY) ?? 0);
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  if (Number.isFinite(last) && Date.now() - last < WINDOW_MS) return false;
  window.location.reload();
  return true;
}
