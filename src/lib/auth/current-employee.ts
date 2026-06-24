import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Employee } from "@/lib/types";

/**
 * Returns the signed-in, active employee profile (or null).
 * Cached per request so multiple callers share one query.
 */
export const getCurrentEmployee = cache(async (): Promise<Employee | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("employees")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!data || !data.is_active || data.deleted_at) return null;
  return data;
});
