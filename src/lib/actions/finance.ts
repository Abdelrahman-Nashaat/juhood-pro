"use server";

import { arDbError } from "@/lib/db-error";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { notify, roleRecipients } from "@/lib/notify";
import { reportError } from "@/lib/observability/report";
import { formatSAR } from "@/lib/utils";
import { paymentBlockedReasonAr } from "@/lib/finance/payment-eligibility";
import type { ActionResult } from "./clients";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * ‏**من طبع الفاتورة يُسجَّل — كما يُسجَّل من طبع التقرير والكشف والشهادة.**
 *
 * ‏الجدول الذي وافق عليه م. حمزة يختم بـ«سجل كامل لكل من فتح أو **طبع** الوثيقة»،
 * ‏والفاتورةُ إحدى المعاملات الثلاث المسمّاة فيه. وكان زرُّ الطباعة هنا بلا معرّف
 * ‏فتخرج فاتورةٌ ضريبية إلى العميل **بلا أثر** — وهي أكثر وثائق المختبر حساسيةً
 * ‏من جهة المحاسبة.
 *
 * ‏ويتحقّق أوّلًا أن المستدعي **يقرأ** الفاتورة فعلًا قبل الكتابة بعميل الإدارة الذي
 * ‏يتخطّى RLS: بلا ذلك يصير سجلّ التدقيق قابلًا لأن يُبذَر بوقائع مُختلَقة. ويرمي عند
 * ‏الفشل بدل أن يبتلع — والزرّ يلتقط الرمية ويُبلّغها إلى صندوق الأخطاء.
 */
export async function logInvoicePrintAction(invoiceId: string): Promise<void> {
  const ctx = await getEmployeeContext();
  if (!ctx) return;
  if (!UUID.test(invoiceId)) return;

  const supabase = await createClient();
  const { data: visible } = await supabase.from("invoices").select("id").eq("id", invoiceId).maybeSingle();
  if (!visible) return;

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { error } = await createAdminClient().from("audit_log").insert({
    actor_id: ctx.employee.id,
    action: "invoice_print",
    entity_type: "invoices",
    entity_id: invoiceId,
    summary: "طباعة / حفظ PDF للفاتورة الضريبية",
  });
  if (error) throw new Error(arDbError(error));
}

const ItemSchema = z.object({
  description: z.string().trim().min(1, "وصف البند مطلوب"),
  test_key: z.string().trim().optional(),
  quantity: z.coerce.number().positive("الكمية يجب أن تكون أكبر من صفر"),
  unit_price: z.coerce.number().nonnegative("السعر غير صالح"),
  discount: z.coerce.number().nonnegative("الخصم لا يكون سالبًا").optional().default(0),
  vat_rate: z.coerce.number().min(0, "نسبة الضريبة لا تكون سالبة").max(100, "نسبة الضريبة لا تتجاوز 100%").optional().default(15),
});

const InvoiceSchema = z.object({
  client_id: z.string().uuid(),
  service_request_id: z.string().uuid().optional().or(z.literal("")),
  project_id: z.string().uuid().optional().or(z.literal("")),
  invoice_type: z.enum(["standard", "simplified"]).optional().default("standard"),
  issue_date: z.string().optional(),
  supply_date: z.string().optional().or(z.literal("")),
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
  supply_date?: string;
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
  const { ctx, error: permErr } = await requireFinanceManage();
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
      supply_date: inv.supply_date || null,
      due_date: inv.due_date || null,
      notes: inv.notes || null,
      // Draft until finalized. "Issue" (ZATCA clearance/reporting) locks it and moves it to
      // issued — corrections after that are credit/debit notes, never edits.
      status: "draft",
    })
    .select("id, client_id")
    .single();
  if (invErr) return { ok: false, error: arDbError(invErr) };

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
    // roll back the empty invoice to avoid orphans — and say so if even that fails
    const { error: rbErr } = await supabase.from("invoices").delete().eq("id", invoice.id);
    if (rbErr) {
      await reportError({
        source: "action", event: "finance.draft_invoice_rollback_failed", error: rbErr,
        employeeId: ctx?.employee.id ?? null, context: { invoice_id: invoice.id, item_error: itemErr },
      });
      return { ok: false, error: `${arDbError(itemErr)} — وبقيت مسودة فارغة في قائمة الفواتير؛ احذفها يدويًا.` };
    }
    return { ok: false, error: arDbError(itemErr) };
  }

  revalidatePath(`/clients/${invoice.client_id}`);
  revalidatePath("/finance");
  return { ok: true, id: invoice.id };
}

/** Edit a DRAFT invoice (fields + line items). Blocked once the invoice has been issued to ZATCA
 *  (immutable — corrections go through a credit/debit note). */
export async function updateInvoiceAction(id: string, input: InvoiceInput): Promise<ActionResult> {
  const { error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };
  const parsed = InvoiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const { items, ...inv } = parsed.data;

  const supabase = await createClient();
  const { data: existing } = await supabase.from("invoices").select("status, zatca_status, client_id").eq("id", id).single();
  if (!existing) return { ok: false, error: "الفاتورة غير موجودة." };
  if (existing.status !== "draft" || (existing.zatca_status && existing.zatca_status !== "not_submitted")) {
    return { ok: false, error: "لا يمكن تعديل فاتورة مُعتمدة — أنشئ إشعارًا دائنًا/مدينًا للتصحيح." };
  }

  const { error: upErr } = await supabase
    .from("invoices")
    .update({
      client_id: inv.client_id,
      invoice_type: inv.invoice_type,
      supply_date: inv.supply_date || null,
      due_date: inv.due_date || null,
      notes: inv.notes || null,
    })
    .eq("id", id);
  if (upErr) return { ok: false, error: arDbError(upErr) };

  // If this delete fails and we insert anyway, the new items are APPENDED next to the old ones
  // and the invoice total doubles — abort instead.
  const { error: delErr } = await supabase.from("invoice_items").delete().eq("invoice_id", id);
  if (delErr) return { ok: false, error: arDbError(delErr) };
  const rows = items.map((it, i) => ({
    invoice_id: id, description: it.description, test_key: it.test_key || null,
    quantity: it.quantity, unit_price: it.unit_price, discount: it.discount ?? 0, vat_rate: it.vat_rate ?? 15, sort_order: i,
  }));
  const { error: itemErr } = await supabase.from("invoice_items").insert(rows);
  if (itemErr) return { ok: false, error: `تعذّر حفظ البنود الجديدة (${arDbError(itemErr)}) — الفاتورة الآن دون بنود؛ أعد الحفظ.` };

  revalidatePath(`/finance/invoices/${id}`);
  revalidatePath("/finance");
  return { ok: true, id };
}

const NoteSchema = z.object({
  original_invoice_id: z.string().uuid(),
  note_type: z.enum(["credit", "debit"]),
  note_reason: z.string().trim().min(1, "سبب الإشعار مطلوب"),
  items: z.array(ItemSchema).min(1, "أضف بندًا واحدًا على الأقل"),
});
export type NoteInput = z.input<typeof NoteSchema>;

/** Create a credit (381) or debit (383) note as a new DRAFT invoice referencing the original.
 *  This is the ONLY correct way to amend an issued invoice. */
export async function createNoteAction(input: NoteInput): Promise<ActionResult> {
  const { ctx, error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };
  const parsed = NoteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const n = parsed.data;

  const supabase = await createClient();
  const { data: orig } = await supabase
    .from("invoices")
    .select("client_id, invoice_type, service_request_id, project_id")
    .eq("id", n.original_invoice_id)
    .single();
  if (!orig) return { ok: false, error: "الفاتورة الأصلية غير موجودة." };

  const { data: note, error: invErr } = await supabase
    .from("invoices")
    .insert({
      client_id: orig.client_id,
      service_request_id: orig.service_request_id,
      project_id: orig.project_id,
      invoice_type: orig.invoice_type,
      note_type: n.note_type,
      note_reason: n.note_reason,
      original_invoice_id: n.original_invoice_id,
      status: "draft",
    })
    .select("id")
    .single();
  if (invErr) return { ok: false, error: arDbError(invErr) };

  const rows = n.items.map((it, i) => ({
    invoice_id: note.id, description: it.description, test_key: it.test_key || null,
    quantity: it.quantity, unit_price: it.unit_price, discount: it.discount ?? 0, vat_rate: it.vat_rate ?? 15, sort_order: i,
  }));
  const { error: itemErr } = await supabase.from("invoice_items").insert(rows);
  if (itemErr) {
    const { error: rbErr } = await supabase.from("invoices").delete().eq("id", note.id);
    if (rbErr) {
      await reportError({
        source: "action", event: "finance.draft_note_rollback_failed", error: rbErr,
        employeeId: ctx?.employee.id ?? null, context: { invoice_id: note.id, item_error: itemErr },
      });
      return { ok: false, error: `${arDbError(itemErr)} — وبقي إشعار فارغ في قائمة الفواتير؛ احذفه يدويًا.` };
    }
    return { ok: false, error: arDbError(itemErr) };
  }

  revalidatePath("/finance");
  return { ok: true, id: note.id };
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
  const { ctx, error: permErr } = await requireFinanceManage();
  if (permErr || !ctx) return { ok: false, error: permErr ?? "غير مصرح." };

  const parsed = PaymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const p = parsed.data;

  const supabase = await createClient();

  /*
   * ‏**حالةُ الفاتورة تُقرأ قبل الكتابة.** لم يكن هنا شرطٌ إطلاقًا: الحمايةُ الوحيدة
   * ‏كانت زرًّا مخفيًّا في صفحة الفاتورة (وشرطُه كان الزكاة، وهي خارج النطاق فلم يظهر
   * ‏الزرّ أصلًا)، **وتبويبُ العميل يتيح الإجراء بلا شرط**. فدفعةٌ على فاتورةٍ ملغاة
   * ‏كانت تمرّ. والقاعدةُ نفسُها يقرأها زرُّ الواجهة — نسخةٌ واحدة في
   * `lib/finance/payment-eligibility`.
   */
  if (p.invoice_id) {
    const { data: inv, error: invErr } = await supabase
      .from("invoices").select("status").eq("id", p.invoice_id).is("deleted_at", null).maybeSingle();
    // ‏تعذّرُ القراءة ليس إذنًا: لا تُكتب حركةُ مالٍ على حالةٍ لا نعرفها.
    if (invErr) return { ok: false, error: arDbError(invErr) };
    const blocked = paymentBlockedReasonAr(inv?.status ?? null);
    if (blocked) return { ok: false, error: blocked };
  }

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
  if (error) return { ok: false, error: arDbError(error) };

  // Bell: managers hear incoming money (unless the manager recorded it themselves).
  await notify({
    recipients: await roleRecipients(["manager"], ctx.employee.id),
    kind: "payment_recorded",
    title: `سُجّلت دفعة بمبلغ ${formatSAR(p.amount)}`,
    entityType: "payments", href: `/clients/${p.client_id}`,
  });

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

  // ‏وخطّةُ أقساطٍ على فاتورةٍ ملغاة مثلُ الدفعة عليها — نفسُ الحكم، نفسُ المصدر.
  const { data: inv, error: invErr } = await supabase
    .from("invoices").select("status").eq("id", invoiceId).is("deleted_at", null).maybeSingle();
  if (invErr) return { ok: false, error: arDbError(invErr) };
  const blockedInst = paymentBlockedReasonAr(inv?.status ?? null);
  if (blockedInst) return { ok: false, error: blockedInst };

  const { error } = await supabase.rpc("gen_installments", {
    p_invoice: invoiceId,
    p_count: count,
    p_start: startDate,
    p_frequency: frequency,
  });
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

export async function deleteInvoiceAction(id: string, clientId: string): Promise<ActionResult> {
  const { error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };
  const supabase = await createClient();
  // A ZATCA-issued invoice is immutable — it cannot be deleted (correct with a credit/debit note).
  const { data: existing } = await supabase.from("invoices").select("zatca_icv").eq("id", id).single();
  if (existing?.zatca_icv != null) {
    return { ok: false, error: "لا يمكن حذف فاتورة مُعتمدة لدى الزكاة — أنشئ إشعارًا دائنًا للتصحيح." };
  }
  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "invoices", p_id: id });
  if (error) return { ok: false, error: arDbError(error) };
  revalidatePath(`/clients/${clientId}`);
  revalidatePath("/finance");
  return { ok: true };
}

/**
 * ‏حذفُ دفعة — ناعمٌ عبر `app_soft_delete` (المسموحُ لـ`finance.manage`).
 *
 * ‏و`invoiceId` أُضيف لأنّ الحذف لم يكن يُحدِّث إلّا صفحةَ العميل، بينما هجرةُ `0035`
 * ‏تقول للمحاسب على **صفحة الفاتورة**: «احذف الدفعات أوّلًا». فطريقٌ يُرشَد إليه ولا
 * ‏يُحدِّث الصفحة التي أرشدت إليه طريقٌ نصفُ مفتوح.
 */
/**
 * ‏**إلغاءُ فاتورة.** لم يكن له مسارٌ في المنتج إطلاقًا: `INVOICE_STATUS_AR` تعرف
 * ‏«ملغاة»، والقاعدةُ تحرسها، و`canRecordPaymentOn` تُبنى عليها — ولا زرَّ يصل إليها.
 * ‏فمسودّةٌ نقيّة تُحذف، وفاتورةٌ صدرت خطأً تبقى قائمةً إلى الأبد. وانكشف حين مشيتُ
 * ‏حارسَ `0035` الجديد فوجدتُ أنّ الطريق الذي يحرسه لا يسلكه أحد.
 *
 * ‏والسببُ مطلوب: وثيقةٌ ضريبية تُلغى بلا سببٍ مكتوب لا يُدافَع عنها أمام مراجع.
 * ‏يُلحق بالملاحظات فيراه المحاسبُ على الشاشة، ويلتقطه `audit_log` مع الحالة.
 *
 * ‏ومنعُ الإلغاء على فاتورةٍ عليها دفعات يعيش في القاعدة (`0035`) لا هنا: رسالتُه
 * ‏عربيّةٌ فتمرّ عبر `arDbError` كما هي، وتقول للمحاسب المخرجَ — وهو موجودٌ ومُقاس.
 */
export async function cancelInvoiceAction(id: string, reason: string): Promise<ActionResult> {
  const { error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };
  const why = reason.trim();
  if (why.length < 3) return { ok: false, error: "اكتب سبب الإلغاء — وثيقةٌ ضريبية لا تُلغى بلا سبب." };

  const supabase = await createClient();
  const { data: current, error: readErr } = await supabase
    .from("invoices").select("status, notes, zatca_icv").eq("id", id).is("deleted_at", null).maybeSingle();
  if (readErr) return { ok: false, error: arDbError(readErr) };
  if (!current) return { ok: false, error: "الفاتورة غير موجودة." };
  if (current.status === "cancelled") return { ok: false, error: "الفاتورة ملغاة أصلًا." };
  // ‏وفاتورةٌ صادرةٌ لدى الهيئة لا تُلغى — تُصحَّح بإشعارٍ دائن. (لا أثر له اليوم: الزكاة مُطفأة.)
  if (current.zatca_icv != null)
    return { ok: false, error: "الفاتورة صادرة لدى هيئة الزكاة — لا تُلغى، وتُصحَّح بإشعارٍ دائن." };

  const notes = [current.notes?.trim(), `سبب الإلغاء: ${why}`].filter(Boolean).join("\n");
  const { error } = await supabase.from("invoices").update({ status: "cancelled", notes }).eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };
  revalidatePath(`/finance/invoices/${id}`);
  revalidatePath("/finance");
  return { ok: true };
}

export async function deletePaymentAction(id: string, clientId: string, invoiceId?: string): Promise<ActionResult> {
  const { error: permErr } = await requireFinanceManage();
  if (permErr) return { ok: false, error: permErr };
  const supabase = await createClient();
  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "payments", p_id: id });
  if (error) return { ok: false, error: arDbError(error) };
  revalidatePath(`/clients/${clientId}`);
  if (invoiceId) revalidatePath(`/finance/invoices/${invoiceId}`);
  revalidatePath("/finance");
  return { ok: true };
}
