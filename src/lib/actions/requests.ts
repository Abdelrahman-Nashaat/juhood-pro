"use server";

import { arDbError } from "@/lib/db-error";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { notify, roleRecipients } from "@/lib/notify";
import type { Database } from "@/lib/supabase/database.types";
import type { ActionResult } from "./clients";

type RequestWrite = Database["public"]["Tables"]["service_requests"]["Insert"];

const RequestSchema = z
  .object({
    client_id: z.string().uuid("اختر العميل"),
    project_id: z.string().uuid().optional().or(z.literal("")),
    title: z.string().trim().min(2, "عنوان الطلب مطلوب"),
    request_type: z.string().trim().optional(),
    description: z.string().trim().optional(),
    priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
    received_date: z.string().optional(),
    due_date: z.string().optional().or(z.literal("")),
    assigned_to: z.string().uuid().optional().or(z.literal("")),
  })
  .refine((r) => !r.received_date || !r.due_date || r.due_date >= r.received_date, {
    message: "الموعد النهائي لا يسبق تاريخ الاستلام",
  });

export type RequestInput = {
  client_id: string;
  project_id?: string;
  title: string;
  request_type?: string;
  description?: string;
  priority?: "low" | "normal" | "high" | "urgent";
  received_date?: string;
  due_date?: string;
  assigned_to?: string;
};

function clean(obj: Record<string, unknown>): RequestWrite {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[k] = v === "" || v === undefined ? null : v;
  return out as RequestWrite;
}

export async function createRequestAction(input: RequestInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("requests.create")) return { ok: false, error: "ليست لديك صلاحية إنشاء الطلبات." };

  const parsed = RequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("service_requests").insert(clean(parsed.data)).select("id, serial, title").single();
  if (error) return { ok: false, error: arDbError(error) };

  // Bell: the assigned engineer (or all engineers) + managers hear about new work.
  const extra = parsed.data.assigned_to ? [parsed.data.assigned_to] : await roleRecipients(["engineer"], ctx.employee.id);
  await notify({
    recipients: [...(await roleRecipients(["manager"], ctx.employee.id)), ...extra],
    kind: "request_created",
    title: `طلب اختبار جديد ${data.serial ?? ""}`.trim(),
    body: data.title ?? undefined,
    entityType: "service_requests", entityId: data.id, href: `/requests/${data.id}`,
  });

  revalidatePath("/requests");
  return { ok: true, id: data.id };
}

export async function updateRequestAction(id: string, input: RequestInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("requests.edit")) return { ok: false, error: "ليست لديك صلاحية تعديل الطلبات." };

  const parsed = RequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  const supabase = await createClient();
  const { error } = await supabase.from("service_requests").update(clean(parsed.data)).eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/requests");
  revalidatePath(`/requests/${id}`);
  return { ok: true, id };
}

export async function updateRequestStatusAction(
  id: string,
  status: Database["public"]["Enums"]["request_status"]
): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("requests.edit")) return { ok: false, error: "ليست لديك صلاحية تعديل الطلبات." };

  const supabase = await createClient();
  const { error } = await supabase.from("service_requests").update({ status }).eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/requests");
  revalidatePath(`/requests/${id}`);
  return { ok: true, id };
}

export async function deleteRequestAction(id: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("requests.delete")) return { ok: false, error: "ليست لديك صلاحية حذف الطلبات." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "service_requests", p_id: id });
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/requests");
  return { ok: true, id };
}
