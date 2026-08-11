import { NextResponse, type NextRequest } from "next/server";
import { PREVIEW_COOKIE, previewCookieValue, safeEqual } from "@/lib/auth/demo";

export const runtime = "nodejs";

/**
 * One-time preview-access link: /preview?k=<PREVIEW_ACCESS_KEY>
 *
 * Sets an httpOnly cookie so the role picker appears on /login for this browser only, then
 * redirects to the login page. Eng. Hamza opens the link once and afterwards signs in with a
 * single click; a visitor who merely knows the site URL sees the ordinary email/password form.
 *
 * Tradeoff, accepted deliberately: the key travels in a query string, so it can land in access
 * logs and browser history — the same exposure every "magic link" carries, and the price of a
 * link the owner can simply tap. It is mitigated, not ignored:
 *   • the response redirects immediately, so the key never sits in the address bar;
 *   • Referrer-Policy: no-referrer stops it leaking to any third party via Referer;
 *   • Cache-Control: no-store keeps it out of shared caches;
 *   • the cookie stores an HMAC, not the key, so a stolen cookie cannot be replayed here;
 *   • the key is 24 random bytes and can be rotated by changing one env var.
 * A wrong or missing key is a silent redirect — it never reveals whether a key exists.
 */
export async function GET(req: NextRequest) {
  const key = process.env.PREVIEW_ACCESS_KEY;
  const supplied = req.nextUrl.searchParams.get("k") ?? "";
  const res = NextResponse.redirect(new URL("/login", req.nextUrl.origin));
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("Cache-Control", "no-store, max-age=0");

  if (key && supplied && safeEqual(supplied, key)) {
    res.cookies.set(PREVIEW_COOKIE, previewCookieValue(key), {
      httpOnly: true,
      sameSite: "lax",
      secure: req.nextUrl.protocol === "https:",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return res;
}
