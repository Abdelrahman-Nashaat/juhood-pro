"use server";

import { arDbError } from "@/lib/db-error";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { ActionResult } from "./clients";

/**
 * Generic archive attachments (spec §4): contracts on clients, field sheets on requests,
 * photos on tests… Storage bucket «archive» is private; downloads go through short-lived
 * signed URLs. RLS: any active employee may read/upload; uploader or manager soft-deletes.
 */

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png", "image/jpeg", "image/webp", "image/gif",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel", "application/msword",
  "text/csv", "text/plain",
]);
const ENTITY_TYPES = new Set(["client", "service_request", "test", "project", "sample"]);
const DOC_TYPES = new Set(["contract", "field_sheet", "photo", "correspondence", "other"]);

export async function addAttachmentAction(
  input: { entityType: string; entityId: string; docType: string; revalidate?: string },
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ENTITY_TYPES.has(input.entityType) || !DOC_TYPES.has(input.docType)) {
    return { ok: false, error: "نوع كيان/مستند غير صالح." };
  }
  const file = formData.get("file") as File | null;
  if (!file || !file.size) return { ok: false, error: "اختر ملفًا." };
  if (file.size > MAX_BYTES) return { ok: false, error: "الحد الأقصى لحجم الملف 20MB." };
  if (!ALLOWED_MIME.has(file.type)) return { ok: false, error: "نوع الملف غير مدعوم (PDF / صور / Word / Excel / CSV)." };

  const supabase = await createClient();
  const safeName = file.name.replace(/[^\w.\-؀-ۿ ]+/g, "_").slice(0, 120) || "file";
  const path = `${input.entityType}/${input.entityId}/${crypto.randomUUID()}-${safeName}`;
  const buf = Buffer.from(await file.arrayBuffer());
  const { error: upErr } = await supabase.storage.from("archive").upload(path, buf, { contentType: file.type, upsert: false });
  if (upErr) return { ok: false, error: arDbError(upErr) };

  const { error } = await supabase.from("attachments").insert({
    entity_type: input.entityType, entity_id: input.entityId, doc_type: input.docType,
    name: file.name, storage_path: path, mime_type: file.type, size_bytes: file.size,
    uploaded_by: ctx.employee.id,
  });
  if (error) {
    await supabase.storage.from("archive").remove([path]);
    return { ok: false, error: arDbError(error) };
  }
  if (input.revalidate) revalidatePath(input.revalidate);
  revalidatePath("/archive");
  return { ok: true };
}

/** Soft delete (keeps the stored object — archival integrity; RLS: uploader or manager). */
export async function deleteAttachmentAction(id: string, revalidate?: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("attachments")
    .update({ deleted_at: new Date().toISOString() }, { count: "exact" })
    .eq("id", id)
    .is("deleted_at", null);
  if (error) return { ok: false, error: arDbError(error) };
  if (!count) return { ok: false, error: "لا يمكنك حذف هذا المرفق (لرافعه أو للمدير فقط)." };
  if (revalidate) revalidatePath(revalidate);
  revalidatePath("/archive");
  return { ok: true, id };
}

/** Short-lived signed download URL (1 hour). */
export async function attachmentUrlAction(id: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  const supabase = await createClient();
  const { data: att } = await supabase
    .from("attachments").select("storage_path").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!att) return { ok: false, error: "المرفق غير موجود." };
  const { data, error } = await supabase.storage.from("archive").createSignedUrl(att.storage_path, 3600);
  if (error || !data?.signedUrl) return { ok: false, error: error?.message ?? "تعذّر إنشاء رابط التنزيل." };
  return { ok: true, url: data.signedUrl };
}
