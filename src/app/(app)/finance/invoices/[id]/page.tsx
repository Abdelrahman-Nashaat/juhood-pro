import { notFound, redirect } from "next/navigation";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { activeZatcaEnv } from "@/lib/zatca/env";
import { zatcaQrDataUrl } from "@/lib/zatca/qr-image";
import { InvoiceDetail } from "./invoice-detail";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("invoices").select("invoice_number").eq("id", id).maybeSingle();
  return { title: pageTitle("فاتورة", data?.invoice_number) };
}

export default async function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  if (!ctx?.can("finance.view")) redirect("/dashboard");

  const supabase = await createClient();
  const { data: invoice } = await supabase.from("invoices").select("*").eq("id", id).is("deleted_at", null).single();
  if (!invoice) notFound();

  const [{ data: items }, { data: client }, { data: payments }, { data: installments }, { data: submissions }] = await Promise.all([
    supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
    supabase.from("clients").select("*").eq("id", invoice.client_id).single(),
    supabase.from("payments").select("*").eq("invoice_id", id).is("deleted_at", null).order("paid_at", { ascending: false }),
    supabase.from("installments").select("*").eq("invoice_id", id).order("seq"),
    supabase.from("zatca_submissions").select("id, kind, status, http_status, error_summary, created_at").eq("invoice_id", id).order("created_at", { ascending: false }),
  ]);

  // Is an active EGS with a production CSID present for the active environment? (admin — server-only)
  const env = activeZatcaEnv();
  const { data: egs } = await createAdminClient()
    .from("zatca_egs_units")
    .select("production_csid")
    .eq("environment", env)
    .eq("is_active", true)
    .maybeSingle();
  const egsReady = !!egs?.production_csid;

  const qrDataUrl = invoice.zatca_qr ? await zatcaQrDataUrl(invoice.zatca_qr, 200) : null;

  const originalNumber = invoice.original_invoice_id
    ? (await supabase.from("invoices").select("invoice_number").eq("id", invoice.original_invoice_id).single()).data?.invoice_number ?? null
    : null;

  return (
    <InvoiceDetail
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      invoice={invoice as any}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      items={(items ?? []) as any}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      client={client as any}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      payments={(payments ?? []) as any}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      installments={(installments ?? []) as any}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      submissions={(submissions ?? []) as any}
      qrDataUrl={qrDataUrl}
      egsReady={egsReady}
      env={env}
      originalNumber={originalNumber}
      canManage={ctx.can("finance.manage")}
    />
  );
}
