"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { ActionResult } from "./clients";

const ItemSchema = z.object({
  description: z.string().trim().min(1, "وصف البند مطلوب"),
  test_key: z.string().trim().optional(),
  quantity: z.coerce.number().positive("الكمية يجب أن تكون أكبر من صفر"),
  unit_price: z.coerce.number().nonnegative("السعر غير صالح"),
  discount: z.coerce.number().nonnegative().optional().default(0),
  vat_rate: z.coerce.number().min(0).max(100).optional().default(15),
});

const InvoiceSchema = z.object({
  client_id: z.string().uuid(),
  service_request_id: z.string().uuid().optional().or(z.literal("")),
  project_id: z.string().uuid().optional().or(z.literal("")),
  invoice_type: z.enum(["standard", "simplified"]).optional().default("standard"),
  issue_date: z.string().optional(),
  due_date: z.string().optional().or(z.literal("")),
  notes: z.string().trim().optional(),
  items: z.array(ItemSchema).min(1, "أضف بندًا واحدًا على الأقل"),
});

export type InvoiceInput = {
  client_id: string;
  service_request_id?: string;
  project_id?: string;
  invoice_type?: "standard" | "simplified";
  issue_date?: string;
  due_date?: string;
  notes?: string;
  items: { description: string; test_key?: string; quantity: number; unit_price: number; discount?: number; vat_rate?: number }[];
};

async function requireFinanceManage() {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ctx: null, error: "غير مصرح. الرجاء تسجيل الدخول." };
  if (!ctx.can("finance.manage")) return { ctx: null, error: "هذه العملية مخصّصة للمحاسب فقط." };
  return { ctx, error: null };
}

export async function createInvoiceAction(input: InvoiceInput): Promise<ActionResult> {
  const { error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };

  const parsed = InvoiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const { items, ...inv } = parsed.data;

  const supabase = await createClient();
  const { data: invoice, error: invErr } = await supabase
    .from("invoices")
    .insert({
      client_id: inv.client_id,
      service_request_id: inv.service_request_id || null,
      project_id: inv.project_id || null,
      invoice_type: inv.invoice_type,
      issue_date: inv.issue_date || undefined,
      due_date: inv.due_date || null,
      notes: inv.notes || null,
      status: "issued",
    })
    .select("id, client_id")
    .single();
  if (invErr) return { ok: false, error: invErr.message };

  const rows = items.map((it, i) => ({
    invoice_id: invoice.id,
    description: it.description,
    test_key: it.test_key || null,
    quantity: it.quantity,
    unit_price: it.unit_price,
    discount: it.discount ?? 0,
    vat_rate: it.vat_rate ?? 15,
    sort_order: i,
  }));
  const { error: itemErr } = await supabase.from("invoice_items").insert(rows);
  if (itemErr) {
    // roll back the empty invoice to avoid orphans
    await supabase.from("invoices").delete().eq("id", invoice.id);
    return { ok: false, error: itemErr.message };
  }

  revalidatePath(`/clients/${invoice.client_id}`);
  return { ok: true, id: invoice.id };
}

const PaymentSchema = z.object({
  client_id: z.string().uuid(),
  invoice_id: z.string().uuid().optional().or(z.literal("")),
  installment_id: z.string().uuid().optional().or(z.literal("")),
  amount: z.coerce.number().positive("المبلغ يجب أن يكون أكبر من صفر"),
  method: z.enum(["cash", "bank_transfer", "cheque", "card", "pos", "other"]),
  reference: z.string().trim().optional(),
  paid_at: z.string().optional(),
  notes: z.string().trim().optional(),
});

export type PaymentInput = {
  client_id: string;
  invoice_id?: string;
  installment_id?: string;
  amount: number;
  method: "cash" | "bank_transfer" | "cheque" | "card" | "pos" | "other";
  reference?: string;
  paid_at?: string;
  notes?: string;
};

export async function recordPaymentAction(input: PaymentInput): Promise<ActionResult> {
  const { error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };

  const parsed = PaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const p = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("payments").insert({
    client_id: p.client_id,
    invoice_id: p.invoice_id || null,
    installment_id: p.installment_id || null,
    amount: p.amount,
    method: p.method,
    reference: p.reference || null,
    paid_at: p.paid_at ? new Date(p.paid_at).toISOString() : undefined,
    notes: p.notes || null,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath(`/clients/${p.client_id}`);
  return { ok: true };
}

export async function createInstallmentsAction(
  invoiceId: string,
  clientId: string,
  count: number,
  startDate: string,
  frequency: "monthly" | "biweekly" = "monthly"
): Promise<ActionResult> {
  const { error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };
  if (!Number.isInteger(count) || count < 1 || count > 60)
    return { ok: false, error: "عدد الأقساط يجب أن يكون بين 1 و 60." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("gen_installments", {
    p_invoice: invoiceId,
    p_count: count,
    p_start: startDate,
    p_frequency: frequency,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

export async function deleteInvoiceAction(id: string, clientId: string): Promise<ActionResult> {
  const { error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };
  const supabase = await createClient();
  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "invoices", p_id: id });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

export async function deletePaymentAction(id: string, clientId: string): Promise<ActionResult> {
  const { error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };
  const supabase = await createClient();
  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "payments", p_id: id });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}
