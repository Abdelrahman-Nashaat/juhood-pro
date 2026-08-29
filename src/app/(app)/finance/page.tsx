import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { receivablesKpis } from "@/lib/finance/receivables";
import { riyadhTodayIso } from "@/lib/utils";
import { FinanceList, type FinanceRow } from "./finance-list";

export const metadata: Metadata = { title: "الفوترة والمحاسبة | جهود برو" };

export default async function FinancePage() {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("finance.view")) redirect("/dashboard");

  const supabase = await createClient();
  const [{ data: invoices }, { data: clients }] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, invoice_number, client_id, invoice_type, note_type, issue_date, due_date, total, paid_amount, status, zatca_status, created_at, clients(name_ar, name_en)")
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase.from("clients").select("id, name_ar, name_en").is("deleted_at", null).eq("is_active", true).order("name_ar"),
  ]);

  const rows: FinanceRow[] = (invoices ?? []).map((i) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const c = i.clients as any;
    return {
      id: i.id,
      invoice_number: i.invoice_number,
      client_name: c?.name_ar ?? c?.name_en ?? "—",
      invoice_type: i.invoice_type,
      note_type: i.note_type,
      issue_date: i.issue_date,
      due_date: i.due_date,
      total: Number(i.total),
      paid_amount: Number(i.paid_amount),
      status: i.status,
      zatca_status: i.zatca_status,
    };
  });

  /*
   * ‏دلالةٌ واحدة للمستحقّات يقرأها هذا ولوحةُ التحكّم معًا، فلا تختلف الشاشتان.
   * ‏و«المستحقّ» يُحكم بحالة الفاتورة لا بحالتها لدى الزكاة: الشرطُ القديم كان يزيد
   * `zatca_status ∈ {cleared, reported}` ‏والزكاةُ خارج النطاق بأمر المالك، فكانت
   * ‏كلُّ فاتورةٍ `not_submitted` تسقط من الحساب — ٩٢٠٠ ر.س مخفيّة على الإنتاج.
   * ‏وحالةُ الزكاة تبقى في `needsAttention` وحدها: تنبيهٌ لا محوٌ للدَّين.
   */
  const today = riyadhTodayIso();
  const { outstanding, overdue, thisMonth } = receivablesKpis(rows, today);
  const needsAttention = rows.filter((r) => r.status === "draft" || r.zatca_status === "rejected" || r.zatca_status === "signed").length;

  const clientList = (clients ?? []).map((c) => ({ id: c.id, name: c.name_ar ?? c.name_en ?? "—" }));

  return (
    <FinanceList
      rows={rows}
      clients={clientList}
      canManage={ctx.can("finance.manage")}
      kpis={{ outstanding, overdue, thisMonth, needsAttention }}
    />
  );
}
