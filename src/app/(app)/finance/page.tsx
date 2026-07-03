import { redirect } from "next/navigation";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { FinanceList, type FinanceRow } from "./finance-list";

export const metadata = { title: "الفوترة والمحاسبة — جهود برو" };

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

  // "Collectable" = a real, ZATCA-accepted receivable. Excludes drafts and rejected clearances
  // (issued + zatca_status=rejected is reachable — sign advances draft→issued but clearance can reject).
  const collectable = (r: FinanceRow) =>
    ["issued", "partially_paid", "paid", "overdue"].includes(r.status) && ["cleared", "reported"].includes(r.zatca_status ?? "");
  const today = new Date().toISOString().slice(0, 10);
  const outstanding = rows.filter(collectable).reduce((s, r) => s + Math.max(0, r.total - r.paid_amount), 0);
  const overdue = rows
    .filter((r) => collectable(r) && r.due_date && r.due_date < today && r.paid_amount < r.total)
    .reduce((s, r) => s + (r.total - r.paid_amount), 0);
  const monthPrefix = today.slice(0, 7);
  const thisMonth = rows.filter((r) => collectable(r) && (r.issue_date ?? "").startsWith(monthPrefix)).reduce((s, r) => s + r.total, 0);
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
