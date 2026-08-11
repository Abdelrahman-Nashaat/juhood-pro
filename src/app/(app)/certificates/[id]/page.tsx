import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { qrDataUrl, barcodeDataUrl, verifyUrl } from "@/lib/cert/qr";
import { CertificateDocument, type CertDocData } from "./certificate-document";
import { CertActions } from "./cert-actions";

export const metadata: Metadata = { title: "شهادة اعتماد | جهود برو" };

export default async function CertificateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  const canRevoke = ctx?.can("reports.approve") ?? false;

  const supabase = await createClient();
  const [{ data: cert }, { data: co }] = await Promise.all([
    supabase
      .from("certificates")
      .select(
        "id, cert_number, verify_token, subject_serial, title, status, issued_at, content_hash, revoke_reason, revoked_at, snapshot",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("company_settings").select("logo_url").maybeSingle(),
  ]);
  if (!cert) notFound();

  // The QR carries the OPAQUE token, never the sequential certificate number: only the token
  // returns the full record from verify_certificate, so a scan of this document shows everything
  // while someone walking JPR-CERT-2026-00001..N learns nothing but "valid / revoked".
  // The barcode stays the human-facing document id — it is for filing, not for verification.
  const url = verifyUrl(cert.verify_token);
  const [qr, barcode] = await Promise.all([
    qrDataUrl(cert.verify_token),
    barcodeDataUrl(cert.cert_number ?? cert.verify_token),
  ]);

  const docData: CertDocData = {
    cert_number: cert.cert_number ?? "—",
    subject_serial: cert.subject_serial,
    title: cert.title,
    status: cert.status,
    issued_at: cert.issued_at,
    content_hash: cert.content_hash,
    revoke_reason: cert.revoke_reason,
    revoked_at: cert.revoked_at,
    snapshot: (cert.snapshot ?? {}) as CertDocData["snapshot"],
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <Link
          href="/certificates"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground transition hover:text-navy"
        >
          <ChevronRight className="h-3.5 w-3.5" /> كل الشهادات
        </Link>
        <CertActions certId={cert.id} status={cert.status} verifyUrl={url} canRevoke={canRevoke} />
      </div>

      <CertificateDocument cert={docData} qr={qr} barcode={barcode} verifyUrl={url} logoUrl={co?.logo_url} />
    </div>
  );
}
