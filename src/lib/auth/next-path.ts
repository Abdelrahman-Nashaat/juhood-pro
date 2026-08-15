/**
 * Validates the post-login destination carried through `?next=`.
 *
 * A technician scans a sample label on a phone that is not signed in. Without this the
 * scan is lost: the session guard sends them to `/login` and login sends them to a
 * dashboard, and the bag in their hand is no closer to being opened. So the destination
 * has to survive the round trip — which turns `next` into a **redirect sink** taking a
 * value straight from a URL an outsider can compose.
 *
 * Only same-origin *relative paths* are allowed out of here. Rejected, and why each one
 * is not paranoia:
 * - `https://evil.tld` — the obvious one: our login page bouncing users to someone else's.
 * - `//evil.tld` — protocol-relative; a browser reads it as another host, not a path.
 * - `/\evil.tld` and any `\` — Chrome and Safari normalise backslashes to `/`, so
 *   `/\evil.tld` leaves here looking like a path and arrives as `//evil.tld`.
 * - control characters — `\n`, `\t` and friends get stripped mid-URL by browsers, which
 *   turns `/\tevil` back into something that was never validated.
 * - `/login` and `/preview` — not attacks, just loops and no-ops.
 * - `/` — **not a destination.** `src/app/page.tsx` is a stub whose whole body is
 *   `redirect("/dashboard")`, so honouring `/` makes a server action redirect to a page that
 *   redirects again, and the client router answers that with «An unexpected response was
 *   received from the server.» Measured on production, not theorised: typing the bare domain
 *   sends you to `/login?next=%2F`, and one tap on the owner's own button then lands on the
 *   error boundary — the single likeliest way anyone opens this app was the one path that
 *   broke, and it was hit twice thirteen seconds apart before anyone knew it existed
 *   (`app_errors` refs JA5L-VW2M / Z642-ZZ4P). Dropping `/` here restores the intended
 *   landing: quick sign-in goes to `/start`, password sign-in to `/dashboard`.
 *
 *   The boundary of that claim, measured after the fix rather than assumed: a destination that
 *   renders and *then* redirects is fine — `next=/audit/errors` for a technician lands cleanly
 *   on `/dashboard`. What broke was the redirect **stub** specifically: a page that does no work
 *   at all and whose whole body is a `redirect`. So this is one entry, not a class of them.
 *

 * No `server-only` import: this is pure string logic shared by the middleware (which may
 * run on the edge), a server action and a client component — and it is exactly the kind
 * of thing that must be unit tested rather than eyeballed.
 */

const DISALLOWED_PREFIXES = ["/login", "/preview", "/auth"];

export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;

  const value = raw.trim();
  if (!value.startsWith("/")) return null;
  if (value.startsWith("//")) return null;
  if (value.includes("\\")) return null;
  // ‏محارف التحكّم مقصودة هنا حرفيًّا وليست خطأً في التعبير النمطيّ.
  if (/[\u0000-\u001F\u007F]/.test(value)) return null;

  const path = value.split(/[?#]/)[0];
  if (path === "/") return null;
  if (DISALLOWED_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) return null;

  return value;
}
