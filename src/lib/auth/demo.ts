import "server-only";
import { cookies } from "next/headers";

/**
 * Quick sign-in by ROLE (the picker on /login). It is a genuine Supabase Auth sign-in — same RLS,
 * same permissions as any other login — but it removes the password step, which is what the lab
 * owner asked for. Credentials live only in the server-side DEMO_LOGINS env var (JSON map
 * role → {email, password}); nothing reaches the browser and nothing is committed.
 *
 * Two independent gates must BOTH pass:
 *   1. environment  — DEMO_LOGINS present, and in production the explicit
 *                     DEMO_LOGINS_ALLOW_PRODUCTION=true opt-in.
 *   2. access link  — when PREVIEW_ACCESS_KEY is set, the visitor must carry the preview cookie
 *                     (obtained once via /preview?k=<key>). Without it the login page shows only
 *                     the normal email/password form, so the picker is not a public back door on
 *                     a URL anyone can guess. Leaving PREVIEW_ACCESS_KEY unset disables gate 2 —
 *                     intended for local development only.
 */

export const PREVIEW_COOKIE = "jpro_preview";

export function demoLoginEnabled(): boolean {
  if (!process.env.DEMO_LOGINS) return false;
  if (process.env.VERCEL_ENV === "production" && process.env.DEMO_LOGINS_ALLOW_PRODUCTION !== "true") return false;
  return true;
}

/** Gate 2: does this visitor hold the preview access cookie? */
export async function previewAccessGranted(): Promise<boolean> {
  const key = process.env.PREVIEW_ACCESS_KEY;
  if (!key) return true; // no key configured → gate disabled (local dev)
  const jar = await cookies();
  return jar.get(PREVIEW_COOKIE)?.value === key;
}

/** Both gates — the single check every caller should use. */
export async function quickLoginAvailable(): Promise<boolean> {
  return demoLoginEnabled() && (await previewAccessGranted());
}
