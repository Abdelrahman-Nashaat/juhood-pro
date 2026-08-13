import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static assets and image files.
     *
     * ‏robots.txt مستثنًى صراحةً: حارس الجلسة كان يعيد توجيهه إلى /login بحالة 307،
     * فلا يرى الزاحف قاعدة المنع أصلًا ويعامل الموقع كأنّه بلا robots.
     */
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
