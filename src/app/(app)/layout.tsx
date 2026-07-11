import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentEmployee } from "@/lib/auth/current-employee";
import AppShell from "@/components/app-shell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const employee = await getCurrentEmployee();
  if (!employee) {
    // Distinguish "not signed in" from "signed in but deactivated/removed" — the latter looped
    // silently between login and here with zero explanation.
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    redirect(user ? "/login?reason=inactive" : "/login");
  }

  return <AppShell employee={employee}>{children}</AppShell>;
}
