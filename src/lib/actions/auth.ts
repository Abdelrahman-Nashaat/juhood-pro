"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { quickLoginAvailable } from "@/lib/auth/demo";
import { safeNextPath } from "@/lib/auth/next-path";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/**
 * Quick sign-in by ROLE. Signs in server-side with the account mapped to the chosen role, so RLS
 * and permissions behave exactly as any other login — it is a real Supabase Auth sign-in, only
 * without the password step. Credentials live solely in the server-side DEMO_LOGINS env var
 * (a JSON map role → {email, password}); nothing is shipped to the browser and nothing is
 * committed. The normal email/password form stays available alongside this.
 *
 * `owner` is Eng. Hamza's OWN account — one click, and every action he takes is attributed to him
 * in the audit log rather than to a shared demo identity.
 *
 * Both gates are re-checked here, not just in the page: a server action is a public endpoint, so
 * without this a caller could POST to it directly and bypass the preview-access cookie.
 */
export type DemoRole = "owner" | "manager" | "engineer" | "technician" | "accountant";

export async function demoLogin(role: DemoRole, next?: string): Promise<{ error: string } | never> {
  if (!(await quickLoginAvailable())) return { error: "الدخول السريع غير متاح في هذه البيئة." };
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

  // ‏وجهة مقصودة تسبق كل شيء: من فتح رابطًا بعينه — مسح ملصق عيّنة مثلًا — جاء لأجله لا
  // لأجل صفحة تعريفية. `safeNextPath` تُسقط أي وجهة خارجية قبل أن تصل إلى هنا.
  const dest = safeNextPath(next);
  if (dest) redirect(dest);

  // الدخول السريع هو مسار التجربة: من يدخل به يدخل ليُقيّم لا ليُدير يومه. فيبدأ من صفحة
  // المقارنة لا من لوحة أرقام لا تقول له ما الذي تغيّر. لوحة التحكم على بُعد نقرة في القائمة،
  // ودخول البريد وكلمة المرور يبقى على /dashboard كما هو.
  redirect("/start");
}
