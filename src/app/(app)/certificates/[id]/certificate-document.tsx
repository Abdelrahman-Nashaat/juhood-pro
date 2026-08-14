import { BadgeCheck, ShieldX, RefreshCw } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { CertificateStatus } from "@/lib/types";

type Snapshot = {
  client_name?: string | null;
  client_name_en?: string | null;
  client_code?: string | null;
  project_name?: string | null;
  request_title?: string | null;
  summary?: string | null;
  /** Single-test certificates. Report certificates carry a date per test in `report_tests`. */
  performed_date?: string | null;
  report_tests?: { test_type?: string | null; sample_code?: string | null; performed_date?: string | null }[] | null;
  issued_by_name?: string | null;
  company?: { name_ar?: string; name_en?: string; phone?: string; web?: string; slogan?: string } | null;
  signatories?: { role?: string; name?: string }[] | null;
};

export type CertDocData = {
  cert_number: string;
  subject_serial: string | null;
  title: string;
  status: CertificateStatus;
  issued_at: string;
  content_hash: string;
  revoke_reason?: string | null;
  revoked_at?: string | null;
  snapshot: Snapshot;
};

/**
 * The official printable "معتمد" certificate document (A4). Server-rendered; receives
 * pre-generated QR/barcode data URLs. The same visual is what the public verify page
 * conceptually mirrors. All facts come from the immutable snapshot, never live joins.
 */
export function CertificateDocument({
  cert,
  qr,
  barcode,
  verifyUrl,
  logoUrl,
}: {
  cert: CertDocData;
  qr: string;
  barcode: string;
  verifyUrl: string;
  /** Live company logo (branding, not attested content — the snapshot stays authoritative for facts). */
  logoUrl?: string | null;
}) {
  const s = cert.snapshot ?? {};
  const company = s.company ?? {};
  const isValid = cert.status === "valid";

  return (
    <div
      id="certificate"
      className="mx-auto w-full max-w-[820px] overflow-hidden rounded-2xl border border-navy/15 bg-white shadow-sm print:max-w-none print:rounded-none print:border print:shadow-none"
    >
      {/* gold rule */}
      <div className="h-1.5 w-full bg-gold" />

      <div className="relative p-8 sm:p-10">
        {/* watermark seal */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.04]">
          <BadgeCheck className="h-[28rem] w-[28rem] text-navy" />
        </div>

        {/* header */}
        <div className="relative flex items-start justify-between gap-4 border-b border-navy/10 pb-6">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoUrl ?? "/logo.png"} alt="جهود برو" className="h-14 w-14 rounded-xl border border-gold/40 object-cover" />
            <div className="leading-tight">
              <p className="font-display text-lg font-bold text-navy">{company.name_ar ?? "شركة جهود برو المحدودة"}</p>
              <p className="text-xs text-muted-foreground">{company.name_en ?? "Juhood Pro Company Limited"}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {company.phone ?? "+966 55 929 9897"} · {company.web ?? "www.jpro.sa"} · الدمام
              </p>
            </div>
          </div>
          <div className="text-end">
            <p className="text-[11px] text-muted-foreground">رقم الشهادة</p>
            <p className="font-mono text-sm font-bold text-navy">{cert.cert_number}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">تاريخ الإصدار: {formatDate(cert.issued_at)}</p>
          </div>
        </div>

        {/* title + seal */}
        <div className="relative mt-7 flex flex-col items-center text-center">
          <div
            className={`mb-3 flex h-20 w-20 items-center justify-center rounded-full border-4 ${
              isValid ? "border-gold bg-gold/10 text-gold-600" : "border-red-300 bg-red-50 text-red-500"
            }`}
          >
            {cert.status === "valid" && <BadgeCheck className="h-10 w-10" />}
            {cert.status === "revoked" && <ShieldX className="h-10 w-10" />}
            {cert.status === "superseded" && <RefreshCw className="h-9 w-9" />}
          </div>
          <h1 className="font-display text-2xl font-bold text-navy">شهادة اعتماد</h1>
          <p className="text-sm text-muted-foreground">Certificate of Approval</p>
          <span
            className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-4 py-1 text-sm font-bold ${
              isValid ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
            }`}
          >
            {isValid ? "✓ معتمدة" : cert.status === "revoked" ? "✗ ملغاة" : "↻ محدّثة بنسخة أحدث"}
          </span>
        </div>

        {/* revoked / superseded banner */}
        {!isValid && (
          <div
            className={`relative mt-5 rounded-lg border p-3 text-center text-sm font-medium ${
              cert.status === "revoked"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-orange-200 bg-orange-50 text-orange-700"
            }`}
          >
            {cert.status === "revoked"
              ? `هذه الشهادة ملغاة${cert.revoke_reason ? ` — السبب: ${cert.revoke_reason}` : ""}.`
              : "صدرت نسخة أحدث من هذه الشهادة؛ يُعتمد الإصدار الأحدث."}
          </div>
        )}

        {/* body */}
        <div className="relative mt-7 grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto]">
          <div>
            <p className="text-sm leading-7 text-navy">
              {s.summary ?? "تشهد شركة جهود برو المحدودة باعتماد المرجع المذكور وصحة بياناته الصادرة عنها."}
            </p>

            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4">
              <Field label="العميل" value={s.client_name} sub={s.client_code} />
              <Field label="المشروع" value={s.project_name} />
              <Field label="المرجع" value={cert.subject_serial} mono />
              <Field label="الموضوع" value={s.request_title ?? cert.title} />
              {/* ISO 17025 §7.8.2.1(g). Sits BEFORE the issue date deliberately: the day the
                  work was done is what ties this document to a pour or a layer; the day it was
                  printed is administrative. Certificates issued before this field existed
                  render «—» rather than being backfilled — the snapshot is the attestation and
                  is never rewritten (decision F). */}
              <Field label="تاريخ تنفيذ الاختبار" value={performedLabel(s)} />
              <Field label="أصدرها" value={s.issued_by_name} />
              <Field label="تاريخ الإصدار" value={formatDate(cert.issued_at)} />
            </dl>
          </div>

          {/* QR */}
          <div className="flex flex-col items-center justify-start gap-2 sm:w-44">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR للتحقق" className="h-40 w-40 rounded-lg border border-navy/10 p-1" />
            <p className="text-center text-[11px] font-medium text-navy">امسح للتحقق من الأصالة</p>
            <p dir="ltr" className="text-center font-mono text-[10px] text-muted-foreground break-all">{verifyUrl}</p>
          </div>
        </div>

        {/* barcode */}
        <div className="relative mt-6 flex justify-center border-t border-navy/10 pt-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={barcode} alt={cert.cert_number} className="h-14" />
        </div>

        {/* signatures */}
        <div className="relative mt-8 grid grid-cols-3 gap-6">
          {[
            { role: "الفني المسؤول", key: "technician" },
            { role: "المهندس المراجع", key: "engineer" },
            { role: "مدير الجودة", key: "quality_manager" },
          ].map((sig) => {
            const named = (s.signatories ?? []).find((x) => x.role === sig.key)?.name;
            return (
              <div key={sig.key} className="text-center">
                <div className="mb-1 h-10 border-b border-dashed border-navy/30" />
                <p className="text-xs font-semibold text-navy">{sig.role}</p>
                {named && <p className="text-[11px] text-muted-foreground">{named}</p>}
              </div>
            );
          })}
        </div>

        {/* footer */}
        <div className="relative mt-8 border-t border-navy/10 pt-4 text-center">
          <p className="font-display text-sm font-semibold text-gold-600">
            {company.slogan ?? "جودة نختبرها.. وثقة نبني عليها"}
          </p>
          <p className="mt-2 text-[10px] text-muted-foreground">
            للتحقق من صحة هذه الشهادة امسح رمز QR أو ادخل رقمها على{" "}
            <span dir="ltr" className="font-mono">{verifyUrl}</span>
          </p>
          <p dir="ltr" className="mt-1 break-all font-mono text-[9px] text-muted-foreground/70">
            SHA-256: {cert.content_hash}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * One date for a single-test certificate; for a study covering several tests, the span they
 * were carried out over. A range is stated as a range rather than collapsed to one day —
 * printing a single date for six tests run across a fortnight would be a false statement on
 * an attestation.
 */
function performedLabel(s: Snapshot): string | null {
  if (s.performed_date) return formatDate(s.performed_date);
  const dates = [...new Set((s.report_tests ?? []).map((t) => t?.performed_date).filter((d): d is string => !!d))].sort();
  if (!dates.length) return null;
  if (dates.length === 1) return formatDate(dates[0]);
  return `${formatDate(dates[0])} — ${formatDate(dates[dates.length - 1])}`;
}

function Field({ label, value, sub, mono }: { label: string; value?: string | null; sub?: string | null; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className={`text-sm font-semibold text-navy ${mono ? "font-mono" : ""}`}>
        {value ?? "—"}
        {sub ? <span className="ms-1 font-mono text-[11px] font-normal text-muted-foreground">({sub})</span> : null}
      </dd>
    </div>
  );
}
