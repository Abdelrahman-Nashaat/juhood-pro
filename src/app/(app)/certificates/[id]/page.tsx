import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Sticker } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { qrDataUrl, barcodeDataUrl, verifyUrl } from "@/lib/cert/qr";
import { PrintedHostCard } from "@/components/printed-host-card";
import { Button } from "@/components/ui/button";
import { CertificateDocument, type CertDocData } from "./certificate-document";
import { CertificateScanLog } from "./scan-log";
import { CertActions } from "./cert-actions";

import { pageTitle } from "@/lib/seo/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("certificates").select("cert_number, subject_serial").eq("id", id).maybeSingle();
  return { title: pageTitle("شهادة اعتماد", data?.cert_number, data?.subject_serial) };
}

export default async function CertificateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  const canRevoke = ctx?.can("reports.approve") ?? false;
  // ‏يطابق حرفيًّا شرطَ سياسة `cert_scans_select` في القاعدة: `is_manager() OR audit.view`.
  // ‏ولولا هذه البوّابة لرأى مَن لا يملك الصلاحية قائمةً فارغة — لأن RLS تُصفّي الصفوف
  // ‏ولا تُخطئ — فيقرأ «لم تُفتح قطّ»، وهو جوابٌ خاطئ لا رفضُ صلاحية.
  const canSeeScans = ctx?.employee.role === "manager" || (ctx?.can("audit.view") ?? false);

  const supabase = await createClient();
  const [{ data: cert }, { data: co }] = await Promise.all([
    supabase
      .from("certificates")
      .select(
        "id, cert_number, verify_token, subject_serial, title, status, issued_at, content_hash, revoke_reason, revoked_at, snapshot",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("company_settings").select("logo_url, stamp_url").maybeSingle(),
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
          className="-my-1.5 inline-flex items-center gap-1 py-1.5 text-xs text-muted-foreground transition hover:text-navy"
        >
          <ChevronRight className="h-3.5 w-3.5" /> كل الشهادات
        </Link>
        <div className="flex items-center gap-2">
          {/* ‏الملصق اللاصق الذي طلبه المالك — يُلصَق على المعاملة. لا يُعرَض على شهادة
              ‏ملغاة أو مستبدَلة: «معتمد» فوق ملغاة نقيضُ الغرض من النظام كلّه. */}
          {cert.status === "valid" && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/certificates/labels?ids=${cert.id}`}>
                <Sticker className="h-4 w-4" /> ملصق «معتمد»
              </Link>
            </Button>
          )}
          <CertActions certId={cert.id} status={cert.status} verifyUrl={url} canRevoke={canRevoke} />
        </div>
      </div>

      {/*
        يظهر فقط إذا كان النطاق المطبوع في الـQR لا يفتح النظام — أي قبل الطباعة بلحظة،
        وهو الموضع الوحيد الذي يمنع خروج ورقة برمز ميّت.

        ⚠️ داخل Suspense إلزامًا: البطاقة تطلب `/api/health` من النطاق المُهيَّأ عبر الشبكة
        (بسقف ٤ ثوانٍ)، وبلا حدٍّ خاصّ بها يصير أقرب حدّ هو `loading.tsx` للمسار كلّه —
        فتنتظر الشهادةُ نفسَها فحصًا لا علاقة له بها. تحذيرٌ يؤخّر ما يُحذّر بشأنه.
      */}
      <Suspense fallback={null}>
        <div className="print:hidden">
          <PrintedHostCard onlyWhenBroken />
        </div>
      </Suspense>

      {/* ‏فوق الوثيقة لا تحتها: القياس بعرض الجوّال وضعها على بُعد 1758px تحتها. */}
      {canSeeScans && (
        <Suspense fallback={null}>
          <CertificateScanLog certId={cert.id} />
        </Suspense>
      )}

      <CertificateDocument
        cert={docData}
        qr={qr}
        barcode={barcode}
        verifyUrl={url}
        logoUrl={co?.logo_url}
        stampUrl={co?.stamp_url ?? null}
        /* ‏الشرط الحالة لا مجرّد وجود الشهادة: شهادةٌ ملغاة تُطبع بلا ختم بجوار
           ‏لافتة إلغائها. ختمُ الشركة على وثيقةٍ سحبتها الشركة هو اتجاه الخطأ الأسوأ. */
        endorsed={docData.status === "valid"}
      />
    </div>
  );
}
