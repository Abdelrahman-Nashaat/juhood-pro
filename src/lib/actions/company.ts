"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { arDbError } from "@/lib/db-error";
import { stampUploadError } from "@/lib/company/stamp";
import type { ActionResult } from "./clients";

/**
 * ‏ختم الشركة الرسمي: رفعٌ وإزالة.
 *
 * ‏لماذا ملفٌّ مستقلّ ورفعُ الشعار في `zatca.ts`: رفع الشعار وُضِع هناك سهوًا (لا علاقة
 * ‏له بفوترة الزكاة)، ونقلُه اليوم تحريكُ استيرادات بلا فائدة للمنتج. فالجديد يُكتب في
 * ‏موضعه الصحيح، ويبقى القديم مكانه. الثابتان (300KB · PNG/WebP/JPG) توأمٌ لثابتَي
 * ‏الشعار هناك عن قصد — لكن شرط الختم هنا **دالّة نقيّة مختبَرة** لا تحقّقٌ داخل الإجراء.
 *
 * ‏والصلاحية `employees.manage` — صلاحية المدير نفسها التي تحكم الشعار: الختم علامة
 * ‏الشركة القانونية، ومن يملك تغييره يملك ما يظهر على كل وثيقة تخرج للعميل.
 */

/** Best-effort denied-attempt audit (never blocks the rejection). Mirrors reports.ts. */
async function logDenied(actorId: string | null, action: string, reason: string) {
  try {
    await createAdminClient().from("audit_log").insert({
      actor_id: actorId, action: "denied", entity_type: "company_settings", entity_id: null,
      summary: `${action}: ${reason}`, after: { action, reason },
    });
  } catch {
    /* swallow */
  }
}

export async function uploadCompanyStampAction(formData: FormData): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("employees.manage")) {
    await logDenied(ctx?.employee.id ?? null, "upload_company_stamp", "missing employees.manage");
    return { ok: false, error: "هذه العملية مخصّصة للمدير فقط." };
  }

  const file = formData.get("file") as File | null;
  const invalid = stampUploadError(file ? { type: file.type, size: file.size } : null);
  if (invalid) return { ok: false, error: invalid };

  const b64 = Buffer.from(await file!.arrayBuffer()).toString("base64");
  const supabase = await createClient();
  const { error } = await supabase
    .from("company_settings")
    .update({ stamp_url: `data:${file!.type};base64,${b64}`, updated_by: ctx.employee.id })
    .eq("id", true);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/settings");
  return { ok: true };
}

export async function clearCompanyStampAction(): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("employees.manage")) {
    await logDenied(ctx?.employee.id ?? null, "clear_company_stamp", "missing employees.manage");
    return { ok: false, error: "هذه العملية مخصّصة للمدير فقط." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("company_settings")
    .update({ stamp_url: null, updated_by: ctx.employee.id })
    .eq("id", true);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/settings");
  return { ok: true };
}
