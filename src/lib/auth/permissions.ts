import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentEmployee } from "./current-employee";
import { logError } from "@/lib/observability/log";
import type { Employee, PermissionKey } from "@/lib/types";

export type EmployeeContext = {
  employee: Employee;
  permissions: Set<string>;
  /** Authoritative UI gate — mirrors the DB has_permission() (RLS still enforces). */
  can: (key: PermissionKey) => boolean;
};

/**
 * Signed-in employee + their effective permission set (role defaults with
 * per-employee overrides applied), computed by the my_permissions() RPC.
 * Cached per request.
 */
export const getEmployeeContext = cache(async (): Promise<EmployeeContext | null> => {
  const employee = await getCurrentEmployee();
  if (!employee) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_permissions");
  if (error) {
    // A transient DB failure must not masquerade as "denied everything" — that answer looks like
    // an RBAC decision to every caller. Throw so the page/action fails loudly and retryably.
    // ‏تُرمى بعد السطر مباشرةً، ومصفاة `instrumentation.ts` تلتقط الرمية وتحفظها —
    // ‏لكنها لا ترى خطأ المزوّد نفسه، وهو الوحيد الذي يقول *لماذا* فشلت.
    logError("auth.my_permissions_failed", { employee_id: employee.id, error });
    throw new Error("تعذّر تحميل الصلاحيات — أعد تحميل الصفحة.");
  }
  const permissions = new Set<string>((data as string[] | null) ?? []);

  return {
    employee,
    permissions,
    can: (key: PermissionKey) => permissions.has(key),
  };
});

/** Convenience: the permission set only (or empty). */
export async function getMyPermissions(): Promise<Set<string>> {
  const ctx = await getEmployeeContext();
  return ctx?.permissions ?? new Set();
}
