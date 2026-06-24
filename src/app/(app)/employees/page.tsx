import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { ROLE_LABELS_AR, type AppRole } from "@/lib/types";
import { EmployeeForm } from "./employee-form";
import { EmployeeRowActions } from "./employee-row-actions";

export const metadata = { title: "الموظفون | جهود برو" };

export default async function EmployeesPage() {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("employees.manage")) redirect("/dashboard");

  const supabase = await createClient();
  const [{ data: employees }, { data: perms }, { data: rolePerms }, { data: empPerms }] = await Promise.all([
    supabase.from("employees").select("*").order("created_at", { ascending: true }),
    supabase.from("permissions").select("key, description, category"),
    supabase.from("role_permissions").select("role, permission_key"),
    supabase.from("employee_permissions").select("employee_id, permission_key, granted"),
  ]);

  const permissions = perms ?? [];
  const roleDefaultsByRole: Record<string, string[]> = {};
  for (const rp of rolePerms ?? []) (roleDefaultsByRole[rp.role] ??= []).push(rp.permission_key);
  const overridesByEmployee: Record<string, Record<string, boolean>> = {};
  for (const ep of empPerms ?? []) (overridesByEmployee[ep.employee_id] ??= {})[ep.permission_key] = ep.granted;

  return (
    <div>
      <PageHeader title="الموظفون والصلاحيات" description="إدارة فريق المختبر وأدوارهم وصلاحياتهم">
        <EmployeeForm trigger={<Button><Plus className="h-4 w-4" /> موظف جديد</Button>} />
      </PageHeader>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الاسم</TableHead>
              <TableHead>البريد الإلكتروني</TableHead>
              <TableHead>الدور</TableHead>
              <TableHead>المسمّى</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead className="w-12"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(!employees || employees.length === 0) && <TableEmpty colSpan={6}>لا يوجد موظفون.</TableEmpty>}
            {employees?.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="font-semibold text-navy">{e.full_name}</TableCell>
                <TableCell className="text-sm text-muted-foreground" dir="ltr">{e.email}</TableCell>
                <TableCell><Badge tone="gold">{ROLE_LABELS_AR[e.role as AppRole]}</Badge></TableCell>
                <TableCell className="text-sm">{e.job_title ?? "—"}</TableCell>
                <TableCell>
                  <Badge tone={e.is_active ? "success" : "neutral"}>{e.is_active ? "نشط" : "معطّل"}</Badge>
                </TableCell>
                <TableCell>
                  <EmployeeRowActions
                    employee={e}
                    permissions={permissions}
                    roleDefaults={roleDefaultsByRole[e.role] ?? []}
                    overrides={overridesByEmployee[e.id] ?? {}}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
