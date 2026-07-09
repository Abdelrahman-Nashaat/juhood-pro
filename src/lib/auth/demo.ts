import "server-only";

/**
 * Demo quick-login (role picker on /login) is allowed outside production; in production only
 * with the explicit DEMO_LOGINS_ALLOW_PRODUCTION=true opt-in — set during Eng. Hamza's preview
 * period and REMOVED at real go-live (checklist item). Credentials themselves live only in the
 * server-side DEMO_LOGINS env var.
 */
export function demoLoginEnabled(): boolean {
  if (!process.env.DEMO_LOGINS) return false;
  if (process.env.VERCEL_ENV === "production" && process.env.DEMO_LOGINS_ALLOW_PRODUCTION !== "true") return false;
  return true;
}
