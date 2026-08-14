"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { arDbError } from "@/lib/db-error";
import type { ActionResult } from "./clients";

/**
 * التأشير على **مجموعة** أخطاء (بصمة واحدة) كمُعالَجة.
 *
 * على مستوى المجموعة لا الحادثة: الخطأ نفسه يتكرّر عشرات المرّات، وتأشير كل حدوث على
 * حدة يجعل الصندوق عملًا يدويًّا لا أحد يقوم به — فيعود غير مقروء، وهي الحالة التي
 * بُني الصندوق لإنهائها.
 */
export async function acknowledgeErrorGroupAction(fingerprint: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح. الرجاء تسجيل الدخول." };
  if (!ctx.can("audit.view") && ctx.employee.role !== "manager") {
    return { ok: false, error: "ليست لديك صلاحية الاطلاع على أخطاء النظام." };
  }
  if (!/^[0-9a-f]{16}$/.test(fingerprint)) return { ok: false, error: "بصمة غير صالحة." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("app_errors")
    .update({ acknowledged_at: new Date().toISOString(), acknowledged_by: ctx.employee.id })
    .eq("fingerprint", fingerprint)
    .is("acknowledged_at", null);
  if (error) return { ok: false, error: arDbError(error, "app_errors.ack") };

  revalidatePath("/audit/errors");
  return { ok: true, id: fingerprint };
}
