"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { demoLoginEnabled } from "@/lib/auth/demo";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/**
 * Quick demo sign-in by ROLE — for Eng. Hamza's preview. Signs in server-side with the pre-seeded
 * account for the chosen role, so RLS + permissions behave exactly as production (no back door: it
 * uses the same Supabase Auth as a normal login). Credentials live only in the server-side
 * DEMO_LOGINS env var (a JSON map role → {email, password}); nothing is shipped to the browser and
 * nothing is committed. The normal email/password form stays available alongside this.
 */
export type DemoRole = "manager" | "engineer" | "technician" | "accountant";

export async function demoLogin(role: DemoRole): Promise<{ error: string } | never> {
  if (!demoLoginEnabled()) return { error: "الدخول السريع للعرض غير مُفعّل في هذه البيئة." };
  const raw = process.env.DEMO_LOGINS!;
  let creds: { email?: string; password?: string } | undefined;
  try {
    creds = (JSON.parse(raw) as Record<string, { email: string; password: string }>)[role];
  } catch {
    return { error: "إعداد الدخول السريع غير صالح." };
  }
  if (!creds?.email || !creds?.password) return { error: "هذا الدور غير متاح للعرض حاليًا." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: creds.email, password: creds.password });
  if (error) return { error: "تعذّر الدخول السريع — تحقّق من حسابات العرض." };

  redirect("/dashboard");
}
