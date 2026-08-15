/**
 * ‏قرارات الحارس الوسيط، مفصولة عن الشبكة كي تُختبَر.
 *
 * الوسيط يعمل على **كل طلب**، فكل ما يفعله يدخل في زمن كل صفحة — وكل ما يعلَق فيه
 * يصير صفحةً بيضاء. في 2026-08-15T22:51Z ردّ الإنتاج 504 مرّتين: «توقفت الدالة لأنها لم
 * تُرجع استجابة خلال ٢٥ ثانية»، على `/middleware`. السبب أن `getUser()` كان يُنادى على كل
 * طلب بلا مهلة، فإذا تباطأ Supabase علِق الطلب حتى تقتله المنصّة — على أي مسار، حتى
 * `/verify` العامّة التي لا تحتاج مستخدمًا أصلًا.
 *
 * فثلاث قواعد:
 *   ١. مسارٌ لا يحتاج مستخدمًا لا يدفع ثمن نداء مصادقة (`skipsAuth`).
 *   ٢. زائرٌ بلا كعكة جلسة مجهولٌ يقينًا — لا يُسأل عنه الخادم (`hasAuthCookie`).
 *   ٣. وما بقي يُنادى بمهلة؛ وإذا انقضت فالحالة **«لا نعلم» لا «مجهول»**، والفرق يقرّره
 *      `decide`: صفحة دخول واضحة أسوأ ما فيها ضغطتان، والصفحة البيضاء لا مخرج منها.
 */

/** ‏عامٌّ: لا يُشترط فيه تسجيل دخول. */
const PUBLIC_PREFIXES = ["/login", "/verify", "/auth", "/api/cron", "/api/health", "/preview"];

/**
 * ‏لا يحتاج معرفة المستخدم إطلاقًا — لا للحراسة ولا لإعادة توجيه.
 * `/login` ليس منها: هو عامّ لكنه يحوّل الداخل أصلًا إلى لوحته.
 * `/auth` ليس منها: هو مسار تبادل الرمز وضبط الكعكات.
 */
const NO_AUTH_NEEDED = ["/verify", "/api/health", "/api/cron", "/preview"];

const matches = (list: string[], pathname: string) =>
  list.some((p) => pathname === p || pathname.startsWith(p + "/"));

export const isPublic = (pathname: string) => matches(PUBLIC_PREFIXES, pathname);
export const skipsAuth = (pathname: string) => matches(NO_AUTH_NEEDED, pathname);

/**
 * ‏كعكة جلسة Supabase اسمها `sb-<ref>-auth-token`، وتُقسَّم إلى `.0`/`.1` حين تكبر.
 * غيابها كلّها يعني «لا جلسة» يقينًا — فلا داعي لسؤال الخادم لنعرف ما نعرفه.
 */
export const hasAuthCookie = (names: string[]) =>
  names.some((n) => n.startsWith("sb-") && n.includes("-auth-token"));

/** ‏ثلاث حالات لا اثنتان: مستخدم، أو مجهول يقينًا، أو **لم نستطع أن نعرف**. */
export type AuthState = "user" | "anonymous" | "unknown";

export type Decision =
  | { kind: "continue" }
  | { kind: "to-login" }
  | { kind: "to-dashboard" };

/**
 * ‏`unknown` على مسار محميّ يُعامَل معاملة المجهول: نغلق لا نفتح. وعلى `/login` نمرّ،
 * وإلّا دارت إعادة التوجيه على نفسها حين يتعذّر التحقّق.
 */
export function decide(state: AuthState, pathname: string): Decision {
  if (state === "user") {
    return pathname === "/login" ? { kind: "to-dashboard" } : { kind: "continue" };
  }
  if (isPublic(pathname)) return { kind: "continue" };
  return { kind: "to-login" };
}
