import { NextResponse, type NextRequest } from "next/server";
import { PREVIEW_COOKIE } from "@/lib/auth/demo";

export const runtime = "nodejs";

/**
 * One-time preview-access link: /preview?k=<PREVIEW_ACCESS_KEY>
 *
 * Sets an httpOnly cookie so the role picker appears on /login for this browser only, then
 * redirects to the login page. Eng. Hamza opens the link once (or bookmarks it) and afterwards
 * signs in with a single click; a visitor who merely knows the site URL sees the ordinary
 * email/password form. A wrong or missing key is a silent redirect — it never confirms whether
 * a key exists, so the endpoint cannot be used as an oracle.
 */
export async function GET(req: NextRequest) {
  const key = process.env.PREVIEW_ACCESS_KEY;
  const supplied = req.nextUrl.searchParams.get("k") ?? "";
  const res = NextResponse.redirect(new URL("/login", req.nextUrl.origin));

  if (key && supplied && timingSafeEqual(supplied, key)) {
    res.cookies.set(PREVIEW_COOKIE, key, {
      httpOnly: true,
      sameSite: "lax",
      secure: req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}

/** Length-independent constant-time-ish compare (avoids leaking the key length via timing). */
function timingSafeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
