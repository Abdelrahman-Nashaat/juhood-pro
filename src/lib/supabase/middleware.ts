import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import type { Database } from "./database.types";

// /api/cron is exempt from the SESSION gate only — those routes enforce their own
// fail-closed CRON_SECRET Bearer auth (Vercel Cron has no browser session).
// /preview only sets the preview-access cookie and redirects to /login; it grants no data access.
// /api/health يقرؤه مراقب خارجي بلا جلسة؛ إعادة توجيهه إلى /login تجعله يردّ ٣٠٧
// فيُقرأ «حيّ» بينما القاعدة قد تكون ساقطة — أي مراقبة تكذب. المسار نفسه لا يكشف شيئًا.
const PUBLIC_PREFIXES = ["/login", "/verify", "/auth", "/api/cron", "/api/health", "/preview"];

function isPublic(pathname: string) {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/**
 * Refreshes the Supabase auth session on every request and gates access:
 * unauthenticated users are redirected to /login (except public routes),
 * authenticated users on /login are sent to /dashboard.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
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
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  if (!user && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    /*
     * ‏احمل الوجهة المقصودة عبر الدخول. بدونها يضيع كل مسحٍ لملصق عيّنة من هاتف غير
     * مسجَّل: الحارس يرمي الفنّي إلى /login والدخول يرميه إلى لوحة التحكّم، والكيس في
     * يده لم يقترب خطوة. `safeNextPath` هي ما يمنع تحويل هذا إلى ثغرة إعادة توجيه.
     */
    const dest = `${pathname}${request.nextUrl.search}`;
    url.search = "";
    if (safeNextPath(dest)) url.searchParams.set("next", dest);
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    // ‏من وصل إلى /login وهو مسجَّل أصلًا (مثلًا فتح ملصقًا في تبويب جديد) يُكمل إلى وجهته.
    const next = safeNextPath(request.nextUrl.searchParams.get("next"));
    url.search = "";
    url.pathname = "/dashboard";
    return NextResponse.redirect(next ? new URL(next, request.nextUrl.origin) : url);
  }

  return response;
}
