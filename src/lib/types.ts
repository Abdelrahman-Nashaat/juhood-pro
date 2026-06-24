import type { Database } from "@/lib/supabase/database.types";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type Employee = Database["public"]["Tables"]["employees"]["Row"];
export type Permission = Database["public"]["Tables"]["permissions"]["Row"];

export const ROLE_LABELS_AR: Record<AppRole, string> = {
  manager: "مدير",
  engineer: "مهندس",
  technician: "فني",
  accountant: "محاسب",
};
