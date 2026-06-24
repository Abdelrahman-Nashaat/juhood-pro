import { redirect } from "next/navigation";
import { getCurrentEmployee } from "@/lib/auth/current-employee";
import AppShell from "@/components/app-shell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const employee = await getCurrentEmployee();
  if (!employee) redirect("/login");

  return <AppShell employee={employee}>{children}</AppShell>;
}
