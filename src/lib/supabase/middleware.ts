import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { decide, hasAuthCookie, skipsAuth, type AuthState } from "./middleware-policy";
import type { Database } from "./database.types";

/**
 * ‏مهلة نداء المصادقة. المنصّة تقتل الطلب عند ٢٥ ثانية وتردّ 504 — صفحةً بيضاء لا رسالة
 * فيها ولا مخرج. أربع ثوانٍ فوق أيّ زمن استجابة سويّ بمراحل، ودونها بما يكفي لأن يرى
 * المستخدم شاشة دخول بدل جدار البوّابة.
 */
const AUTH_TIMEOUT_MS = 4_000;

/** ‏يقطع الاتصال نفسه لا انتظاره فحسب — وإلّا بقي المقبس معلّقًا بعد انقضاء المهلة. */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(AUTH_TIMEOUT_MS);
  // ‏`AbortSignal.any` حديثة؛ إن غابت عن زمن التشغيل نُبقي المهلة — فهي الضمانة —
  // ‏ونتنازل عن إشارة المنادي، لا العكس.
  const signal = init?.signal && typeof AbortSignal.any === "function"
    ? AbortSignal.any([init.signal, timeout])
    : timeout;
  return fetch(input, { ...init, signal });
};

/**
 * Refreshes the Supabase auth session and gates access. See `middleware-policy.ts`
 * for the three-state decision and why a timeout here is not optional.
 */
export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;
  let response = NextResponse.next({ request });

  // ‏(١) مسار لا يحتاج مستخدمًا: لا نداء شبكة، فلا شيء يعلَق.
  if (skipsAuth(pathname)) return response;

  // ‏(٢) بلا كعكة جلسة = مجهول يقينًا. كان كل زائر مجهول يدفع دورة شبكة كاملة
  //     ‏ليُعاد توجيهه إلى /login — ثمنٌ على أبطأ لحظة في التجربة بلا مقابل.
  if (!hasAuthCookie(request.cookies.getAll().map((c) => c.name))) {
    return respond(decide("anonymous", pathname), request, response);
  }

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: fetchWithTimeout },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // IMPORTANT: do not run code between createServerClient and getUser().
  let state: AuthState;
  try {
    const { data, error } = await supabase.auth.getUser();
    // ‏خطأٌ مع وجود كعكة = عجزٌ عن التحقّق (انقضت المهلة، أو الخدمة متعثّرة)، لا نفيٌ
    // ‏للجلسة. تسميته «مجهولًا» تطرد موظفًا مسجَّلًا على أول تعثّر شبكة.
    state = error ? "unknown" : data.user ? "user" : "anonymous";
  } catch {
    state = "unknown";
  }

  return respond(decide(state, pathname), request, response);
}

function respond(
  decision: ReturnType<typeof decide>,
  request: NextRequest,
  response: NextResponse,
) {
  if (decision.kind === "continue") return response;

  const url = request.nextUrl.clone();

  if (decision.kind === "to-dashboard") {
    // ‏من وصل إلى /login وهو مسجَّل أصلًا (مثلًا فتح ملصقًا في تبويب جديد) يُكمل إلى وجهته.
    const next = safeNextPath(request.nextUrl.searchParams.get("next"));
    url.search = "";
    url.pathname = "/dashboard";
    return NextResponse.redirect(next ? new URL(next, request.nextUrl.origin) : url);
  }

  /*
   * ‏احمل الوجهة المقصودة عبر الدخول. بدونها يضيع كل مسحٍ لملصق عيّنة من هاتف غير
   * مسجَّل: الحارس يرمي الفنّي إلى /login والدخول يرميه إلى لوحة التحكّم، والكيس في
   * يده لم يقترب خطوة. `safeNextPath` هي ما يمنع تحويل هذا إلى ثغرة إعادة توجيه.
   */
  const dest = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  url.pathname = "/login";
  url.search = "";
  if (safeNextPath(dest)) url.searchParams.set("next", dest);
  return NextResponse.redirect(url);
}
