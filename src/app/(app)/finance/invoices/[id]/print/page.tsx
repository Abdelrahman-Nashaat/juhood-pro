import { notFound, redirect } from "next/navigation";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { zatcaQrDataUrl } from "@/lib/zatca/qr-image";
import { scanUrl, urlQrDataUrl } from "@/lib/cert/qr";
import { PrintButton } from "@/components/reports/print-button";
import { TaxInvoiceDocument } from "../tax-invoice-document";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("invoices").select("invoice_number").eq("id", id).maybeSingle();
  return { title: pageTitle("فاتورة ضريبية", data?.invoice_number) };
}

export default async function InvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  if (!ctx?.can("finance.view")) redirect("/dashboard");

  const supabase = await createClient();
  const { data: invoice } = await supabase.from("invoices").select("*").eq("id", id).is("deleted_at", null).single();
  if (!invoice) notFound();

  const [itemsRes, buyerRes, sellerRes] = await Promise.all([
    supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
    supabase.from("clients").select("*").eq("id", invoice.client_id).single(),
    supabase.from("company_settings").select("*").eq("id", true).single(),
  ]);
  // A legally-operative tax invoice must never print with silently-missing lines/VAT identity.
  if (itemsRes.error) throw new Error("تعذّر قراءة بنود الفاتورة — أعد تحميل الصفحة.");
  if (buyerRes.error || sellerRes.error) throw new Error("تعذّر قراءة بيانات البائع/المشتري — أعد تحميل الصفحة.");
  const { data: items } = itemsRes, { data: buyer } = buyerRes, { data: seller } = sellerRes;

  const qrDataUrl = invoice.zatca_qr ? await zatcaQrDataUrl(invoice.zatca_qr, 150) : null;
  // ‏رمزُ التتبّع بديلٌ لا مرافق — انظر شرح `trackQrDataUrl` في وثيقة الفاتورة.
  const trackQrDataUrl =
    !qrDataUrl && invoice.invoice_number ? await urlQrDataUrl(scanUrl(invoice.invoice_number), 150) : null;
  const originalNumber = invoice.original_invoice_id
    ? (await supabase.from("invoices").select("invoice_number").eq("id", invoice.original_invoice_id).single()).data?.invoice_number ?? null
    : null;

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex w-full max-w-[210mm] items-center justify-between print:hidden">
        <p className="text-sm text-muted-foreground">معاينة الطباعة — فاتورة {invoice.invoice_number ?? ""}</p>
        <PrintButton invoiceId={id} />
      </div>
      <div className="w-full overflow-x-auto rounded-lg border border-border bg-white shadow-sm print:border-0 print:shadow-none">
        <TaxInvoiceDocument invoice={invoice} items={items ?? []} buyer={buyer} seller={seller} qrDataUrl={qrDataUrl} trackQrDataUrl={trackQrDataUrl} originalNumber={originalNumber} />
      </div>
    </div>
  );
}
