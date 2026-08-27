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

/**
 * ‏**المبلغ المتّفق عليه مع العميل** — طلبُ المالك عبر واتساب: «عند إضافة العميل يُدخَل
 * ‏معه المبلغ، ويظهر **للمحاسب فقط**، ويتتبّع النظام الدفعات وعدد الأقساط».
 *
 * ‏الحفظُ في `client_agreements` لا في `clients`: «للمحاسب فقط» شرطُ وصولٍ يفرضه RLS على
 * ‏صفوف جدولٍ مستقلّ، لا إخفاءٌ في الواجهة. انظر الهجرة 0033.
 *
 * ‏ولا تُقاس هنا صلاحيةٌ ثانية بعد `finance.manage`: مَن يملكها يملك تعديل الفواتير
 * ‏والدفعات أصلًا، فاشتراطُ `clients.manage` معها يمنع المحاسبَ من عمله بلا سبب.
 */
export async function setClientAgreementAction(
  clientId: string,
  input: { agreed_amount: number | null; installments_count?: number | null; notes?: string },
): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("finance.manage")) return { ok: false, error: "المبلغ المتّفق عليه يديره المحاسب." };

  const supabase = await createClient();

  /*
   * ‏مبلغٌ فارغ = إلغاءُ الاتّفاق، حذفًا ليّنًا ليبقى الأثر في سجلّ التدقيق.
   *
   * ‏ويمرّ بـ`app_soft_delete` لا بتحديثٍ مباشر: قِسْتُه فرسب التحديثُ المباشر بـ42501 —
   * ‏سياسةُ القراءة تشترط `deleted_at is null`، فالصفُّ **بعد** التحديث يخرج من نطاق
   * ‏الرؤية فيُرفض. وهو نفسه سببُ وجود هذا الإجراء لبقيّة جداول النظام.
   */
  if (input.agreed_amount == null) {
    const { data: row } = await supabase
      .from("client_agreements")
      .select("id").eq("client_id", clientId).is("deleted_at", null).maybeSingle();
    if (!row) return { ok: true, id: clientId };   // ‏لا اتّفاق أصلًا — لا شيء يُحذف.
    const { error } = await supabase.rpc("app_soft_delete", { p_entity: "client_agreements", p_id: row.id });
    if (error) return { ok: false, error: arDbError(error) };
    revalidatePath(`/clients/${clientId}`);
    revalidatePath("/clients");
    return { ok: true, id: clientId };
  }

  if (!Number.isFinite(input.agreed_amount) || input.agreed_amount < 0) {
    return { ok: false, error: "المبلغ يجب أن يكون رقمًا موجبًا." };
  }
  const n = input.installments_count ?? null;
  if (n != null && (!Number.isInteger(n) || n < 1 || n > 60)) {
    return { ok: false, error: "عدد الأقساط يجب أن يكون بين 1 و 60." };
  }

  const row = {
    client_id: clientId,
    agreed_amount: input.agreed_amount,
    installments_count: n,
    notes: input.notes?.trim() || null,
    created_by: ctx.employee.id,
  };

  const { data: existing } = await supabase
    .from("client_agreements")
    .select("id").eq("client_id", clientId).is("deleted_at", null).maybeSingle();

  const { error } = existing
    ? await supabase.from("client_agreements").update(row).eq("id", existing.id)
    : await supabase.from("client_agreements").insert(row);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath(`/clients/${clientId}`);
  revalidatePath("/clients");
  return { ok: true, id: clientId };
}
