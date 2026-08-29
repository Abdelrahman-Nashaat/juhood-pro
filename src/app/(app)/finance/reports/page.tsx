import { redirect } from "next/navigation";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import {
  vatReturnSummary, receivablesAging, periodRange, type PeriodPreset, type VatDoc, type AgingDoc,
} from "@/lib/finance/reports";
import { riyadhTodayIso } from "@/lib/utils";
import { FinanceReports } from "./finance-reports";

export const metadata = { title: "التقارير المالية | جهود برو" };

const PRESETS: PeriodPreset[] = ["this_month", "this_quarter", "last_quarter", "this_year"];

export default async function FinanceReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("finance.view")) redirect("/dashboard");

  const sp = await searchParams;
  const preset: PeriodPreset = PRESETS.includes(sp.period as PeriodPreset) ? (sp.period as PeriodPreset) : "this_quarter";

  // KSA has no DST → Riyadh calendar date = UTC + 3h. Used for both the period anchor and aging "today".
  const riyadhToday = riyadhTodayIso();
  const { from, to } = periodRange(preset, riyadhToday);

  const supabase = await createClient();
  const { data: invoices, error } = await supabase
    .from("invoices")
    .select("id, invoice_number, issue_date, due_date, note_type, subtotal, vat_amount, total, paid_amount, status, zatca_status, clients(name_ar, name_en)")
    .is("deleted_at", null);
  // An ignored failure here renders an all-zero VAT return that looks like a real filing figure.
  if (error) throw new Error("تعذّر قراءة الفواتير لحساب الإقرار الضريبي — أعد تحميل الصفحة.");

  const rows = invoices ?? [];
  const vatDocs: VatDoc[] = rows.map((i) => ({
    issue_date: i.issue_date, status: i.status, note_type: i.note_type, zatca_status: i.zatca_status,
    subtotal: Number(i.subtotal), vat_amount: Number(i.vat_amount),
  }));
  const agingDocs: AgingDoc[] = rows.map((i) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const c = i.clients as any;
    return {
      id: i.id, invoice_number: i.invoice_number, client_name: c?.name_ar ?? c?.name_en ?? "—",
      issue_date: i.issue_date, due_date: i.due_date, total: Number(i.total), paid_amount: Number(i.paid_amount),
      status: i.status, zatca_status: i.zatca_status,
    };
  });

  const vat = vatReturnSummary(vatDocs, from, to);
  const aging = receivablesAging(agingDocs, riyadhToday);

  return <FinanceReports vat={vat} aging={aging} preset={preset} asOf={riyadhToday} />;
}
