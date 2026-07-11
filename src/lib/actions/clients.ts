"use server";

import { arDbError } from "@/lib/db-error";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { Database } from "@/lib/supabase/database.types";

type ClientWrite = Database["public"]["Tables"]["clients"]["Insert"];

export type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

const ClientSchema = z.object({
  name_ar: z.string().trim().min(2, "اسم العميل (عربي) مطلوب"),
  name_en: z.string().trim().optional(),
  client_type: z.enum(["individual", "company", "government", "consultant", "contractor"]),
  cr_number: z.string().trim().optional(),
  vat_number: z
    .string()
    .trim()
    .regex(/^\d{15}$/, "الرقم الضريبي يجب أن يكون 15 رقمًا")
    .optional()
    .or(z.literal("")),
  phone: z.string().trim().optional(),
  email: z.string().trim().email("بريد إلكتروني غير صالح").optional().or(z.literal("")),
  city: z.string().trim().optional(),
  district: z.string().trim().optional(),
  national_address: z.string().trim().optional(),
  contact_person: z.string().trim().optional(),
  contact_phone: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export type ClientInput = z.infer<typeof ClientSchema>;

/** Turn "" into null so optional DB columns stay clean. */
function clean(obj: Record<string, unknown>): ClientWrite {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[k] = v === "" || v === undefined ? null : v;
  return out as ClientWrite;
}

export async function createClientAction(input: ClientInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح. الرجاء تسجيل الدخول." };
  if (!ctx.can("clients.manage")) return { ok: false, error: "ليست لديك صلاحية إدارة العملاء." };

  const parsed = ClientSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("clients").insert(clean(parsed.data)).select("id").single();
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/clients");
  return { ok: true, id: data.id };
}

export async function updateClientAction(id: string, input: ClientInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("clients.manage")) return { ok: false, error: "ليست لديك صلاحية إدارة العملاء." };

  const parsed = ClientSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  const supabase = await createClient();
  const { error } = await supabase.from("clients").update(clean(parsed.data)).eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/clients");
  revalidatePath(`/clients/${id}`);
  return { ok: true, id };
}

export async function deleteClientAction(id: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("clients.manage")) return { ok: false, error: "ليست لديك صلاحية حذف العملاء." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "clients", p_id: id });
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/clients");
  return { ok: true, id };
}
