"use server";

import { arDbError } from "@/lib/db-error";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { ActionResult } from "./clients";

async function requireManage() {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ctx: null, error: "غير مصرح." };
  if (!ctx.can("employees.manage")) return { ctx: null, error: "هذه العملية للمدير فقط." };
  return { ctx, error: null };
}

const CreateSchema = z.object({
  full_name: z.string().trim().min(2, "اسم الموظف مطلوب"),
  email: z.string().trim().email("بريد إلكتروني غير صالح"),
  password: z.string().min(8, "كلمة المرور 8 أحرف على الأقل"),
  role: z.enum(["manager", "engineer", "technician", "accountant"]),
  phone: z.string().trim().optional(),
  job_title: z.string().trim().optional(),
});

export type CreateEmployeeInput = z.infer<typeof CreateSchema>;

export async function createEmployeeAction(input: CreateEmployeeInput): Promise<ActionResult> {
  const { error: permErr } = await requireManage();
  if (permErr) return { ok: false, error: permErr };

  const parsed = CreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const p = parsed.data;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email: p.email,
    password: p.password,
    email_confirm: true,
    // Deliberately NO role in user_metadata: handle_new_user ignores it (migration 0015) and
    // nothing may ever trust a client-writable field for privileges.
    user_metadata: { full_name: p.full_name },
  });
  if (error) return { ok: false, error: arDbError(error) };

  // handle_new_user created the row as 'technician' (least privilege); this manager-gated,
  // service-role UPDATE sets the real role + the extra fields.
  if (data.user) {
    const { error: updErr } = await admin
      .from("employees")
      .update({ role: p.role, phone: p.phone || null, job_title: p.job_title || null })
      .eq("id", data.user.id);
    if (updErr) return { ok: false, error: `أُنشئ الحساب لكن تعذّر ضبط الدور (${arDbError(updErr)}) — عدّل الموظف يدويًا.` };
  }

  revalidatePath("/employees");
  return { ok: true, id: data.user?.id };
}

const UpdateSchema = z.object({
  full_name: z.string().trim().min(2, "اسم الموظف مطلوب"),
  role: z.enum(["manager", "engineer", "technician", "accountant"]),
  phone: z.string().trim().optional(),
  job_title: z.string().trim().optional(),
  is_active: z.boolean(),
});

export type UpdateEmployeeInput = z.infer<typeof UpdateSchema>;

export async function updateEmployeeAction(id: string, input: UpdateEmployeeInput): Promise<ActionResult> {
  const { ctx, error: permErr } = await requireManage();
  if (permErr || !ctx) return { ok: false, error: permErr ?? "غير مصرح." };

  const parsed = UpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const p = parsed.data;

  // Guard: a manager cannot strip their own manager role or deactivate themselves
  // (prevents accidental lock-out).
  if (id === ctx.employee.id && (p.role !== "manager" || !p.is_active)) {
    return { ok: false, error: "لا يمكنك تغيير دورك أو تعطيل حسابك بنفسك." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("employees")
    .update({ full_name: p.full_name, role: p.role, phone: p.phone || null, job_title: p.job_title || null, is_active: p.is_active })
    .eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/employees");
  return { ok: true, id };
}

export type PermState = "inherit" | "allow" | "deny";

export async function setPermissionAction(
  employeeId: string,
  permissionKey: string,
  state: PermState
): Promise<ActionResult> {
  const { ctx, error: permErr } = await requireManage();
  if (permErr || !ctx) return { ok: false, error: permErr ?? "غير مصرح." };
  // Self-lockout guard (mirrors updateEmployeeAction): the per-employee override beats the
  // role default, so a manager denying themselves employees.manage would be irreversible.
  if (employeeId === ctx.employee.id && permissionKey === "employees.manage" && state === "deny") {
    return { ok: false, error: "لا يمكنك سحب صلاحية إدارة الموظفين من نفسك." };
  }

  const supabase = await createClient();
  if (state === "inherit") {
    const { error } = await supabase
      .from("employee_permissions")
      .delete()
      .eq("employee_id", employeeId)
      .eq("permission_key", permissionKey);
    if (error) return { ok: false, error: arDbError(error) };
  } else {
    const { error } = await supabase
      .from("employee_permissions")
      .upsert(
        { employee_id: employeeId, permission_key: permissionKey, granted: state === "allow" },
        { onConflict: "employee_id,permission_key" }
      );
    if (error) return { ok: false, error: arDbError(error) };
  }

  revalidatePath("/employees");
  return { ok: true };
}
