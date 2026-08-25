import { BadgeCheck, ShieldX, RefreshCw } from "lucide-react";
import { verifyHomeLabel } from "@/lib/cert/site-url";
import { formatDate } from "@/lib/utils";
import { performedLabel } from "@/lib/cert/performed-label";
import type { CertificateStatus } from "@/lib/types";
import { CompanyStamp } from "@/components/company/company-stamp";
import type { StampSource } from "@/lib/company/stamp";
import { ContactLine } from "@/components/company/contact-line";
import { LetterheadBand, PaperClamp } from "@/components/company/letterhead";
import type { FrozenAccreditation, FrozenDecisionRule } from "@/lib/company/accreditation-snapshot";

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
  company?: {
    name_ar?: string; name_en?: string; phone?: string; web?: string; slogan?: string;
    /** ‏رخصة المزاولة. `accreditation_no` مفتاحُ اللقطات ما قبل 0030 — يُقرأ عند الغياب. */
    lab_license_no?: string | null;
    accreditation_no?: string | null;
    aramco_vendor_no?: string | null;
  } | null;
  signatories?: { role?: string; name?: string }[] | null;
  /** ‏قرارُ الاعتماد مجمَّدًا يوم الإصدار — لا يُعاد حسابه عند المسح. */
  accreditation?: FrozenAccreditation | null;
  decision_rule?: FrozenDecisionRule | null;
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
  stampUrl,
  endorsed,
}: {
  cert: CertDocData;
  qr: string;
  barcode: string;
  verifyUrl: string;
  /** Live company logo (branding, not attested content — the snapshot stays authoritative for facts). */
  logoUrl?: string | null;
} & StampSource) {
  const s = cert.snapshot ?? {};
  const company = s.company ?? {};
  const isValid = cert.status === "valid";

  /*
   * ‏**الشهادة ورقةٌ واحدة — وكانت ورقتين.**
   *
   * ‏والسببُ ليس ما ظننتُه أوّلًا. قِستُ ارتفاعها `1126px` فقارنتُه بـ`1122.5px`
   * ‏(ارتفاع A4 عند 96dpi) وشددتُ الإيقاع الرأسيّ إلى `1034px`… فبقيت ورقتين.
   * ‏لأن الرقم الذي يجب أن تُقاس عليه ليس ارتفاع **الورقة** بل ارتفاع **المتاح**:
   * `globals.css` ‏يفرض `@page { margin: 16mm 12mm }` فيبقى `1002px` لا `1122.5px`.
   * ‏**قِستُ ضدّ الرقم الخطأ فأعلنتُ سلامةً لم تقع.**
   *
   * ‏والحلّ `PaperClamp`: الهامش يصير حشوةَ الوثيقة لا هامشَ الصفحة، فيصير المتاح
   * ‏كامل الورقة (`1123px`) ناقصًا حشوة ١٠مم علوًا وسفلًا ⇒ `1047px` لمتنٍ ارتفاعه
   * `978px`. ‏والإيقاع المشدود يبقى — هو الذي أعطى هذا الهامش.
   *
   * ⚠️ ‏**الحالة المعتمَدة تُقاس عند وصول الأرقام ولا تُفترض:** كتلةُ الإسنادين
   * ‏تضيف نحو ١٥٠px إلى `978`، فتقارب `1047` ولا يُدرى أتتجاوزه أم لا حتى تُصيَّر.
   * ‏وإن تجاوزت فالصفحة الثانية تحمل مضمونًا (الإسنادان والتذييل) لا بياضًا.
   */

  return (
    <div
      id="certificate"
      data-print-root
      className="mx-auto w-full max-w-[820px] overflow-hidden rounded-2xl border border-navy/15 bg-white shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none"
    >
      <PaperClamp id="certificate" />
      {/* gold rule */}
      <div className="paper-bleed h-1.5 w-full bg-gold" />

      <div className="relative p-8 sm:p-10 print:p-0">
        {/* watermark seal */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.04]">
          <BadgeCheck className="h-[28rem] w-[28rem] text-navy" />
        </div>

        {/* ‏شريط الورق الرسميّ نفسه الذي يعلو كل وثيقة تخرج من المختبر — الشهادة أولاها
            ‏بذلك، فهي الورقة التي تُمسح وتُعرَض. ولقطة الشهادة مجمَّدة، فما لا تحمله
            ‏(العنوان وسطر الخدمات) يسقط من الشريط ولا يُستكمل من الإعدادات الحيّة. */}
        <div className="relative">
          <LetterheadBand company={{ name_ar: company.name_ar, name_en: company.name_en, logo_url: logoUrl }} bleed="-mx-8 sm:-mx-10 print:mx-0" />
        </div>
        <div className="relative mt-4 flex items-start justify-between gap-4 border-b border-navy/10 pb-6">
          <ContactLine
            className="text-[11px] text-muted-foreground"
            parts={[company.phone, company.web, "الدمام"]}
          />
          <div className="text-end">
            <p className="text-[11px] text-muted-foreground">رقم الشهادة</p>
            <p className="font-mono text-sm font-bold text-navy">{cert.cert_number}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">تاريخ الإصدار: {formatDate(cert.issued_at)}</p>
          </div>
        </div>

        {/* title + seal */}
        <div className="relative mt-5 flex flex-col items-center text-center">
          <div
            className={`mb-2 flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full border-4 ${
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
            {/* ‏النقطة تسبق السبب ولا تلحقه: السبب نصٌّ يكتبه إنسان وغالبًا ينتهي بنقطته،
                ‏فإلحاق أخرى يُخرج «…لهذا العمل..» على وثيقةٍ يقرؤها العميل. */}
            {cert.status === "revoked"
              ? `هذه الشهادة ملغاة.${cert.revoke_reason ? ` السبب: ${cert.revoke_reason}` : ""}`
              : "صدرت نسخة أحدث من هذه الشهادة؛ يُعتمد الإصدار الأحدث."}
          </div>
        )}

        {/* body */}
        <div className="relative mt-6 grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto]">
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
            <img
              src={qr}
              data-verify-url={verifyUrl}
              alt={`رمز QR للتحقّق من الشهادة ${cert.cert_number}`}
              className="h-40 w-40 rounded-lg border border-navy/10 p-1"
            />
            <p className="text-center text-[11px] font-medium text-navy">امسح للتحقق من الأصالة</p>
          </div>
        </div>

        {/* barcode */}
        <div className="relative mt-5 flex justify-center border-t border-navy/10 pt-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={barcode} alt={cert.cert_number} className="h-12" />
        </div>

        {/* signatures */}
        <div className="relative mt-6 grid grid-cols-3 gap-6">
          {[
            { role: "الفني المسؤول", key: "technician" },
            { role: "المهندس المراجع", key: "engineer" },
            { role: "مدير الجودة", key: "quality_manager" },
          ].map((sig) => {
            const named = (s.signatories ?? []).find((x) => x.role === sig.key)?.name;
            return (
              <div key={sig.key} className="text-center">
                <div className="mb-1 h-9 border-b border-dashed border-navy/30" />
                <p className="text-xs font-semibold text-navy">{sig.role}</p>
                {named && <p className="text-[11px] text-muted-foreground">{named}</p>}
              </div>
            );
          })}
        </div>

        {/* ‏الختم: أقصى اليسار تحت التواقيع — موضعه في وثيقة المالك المُصدَرة فعلًا.
            ‏`justify-end` في اتجاهٍ من اليمين لليسار يعني الطرف الأيسر فيزيائيًّا. */}
        <div className="relative mt-3 flex justify-end">
          <CompanyStamp stampUrl={stampUrl} endorsed={endorsed} />
        </div>

        {/* ‏الإسنادان — من اللقطة المجمَّدة وحدها. وهذه هي الوثيقة التي يفتحها الرمز،
            ‏فغيابُهما عنها كان يعني: ورقةٌ مطبوعة تحمل قاعدة القرار والاعتماد، ونسخةٌ
            ‏رقمية لنفس الوثيقة لا تحملهما. وثيقةٌ واحدة بمحتوَيَين حسب القناة. */}
        {(s.decision_rule || s.accreditation) && (
          <div className="mt-5 space-y-2 text-start break-inside-avoid">
            {s.decision_rule && (
              <p className="rounded border border-border/60 bg-muted/40 px-2 py-1.5 text-[9.5px] leading-[1.6] text-muted-foreground">
                <span className="font-semibold text-navy">{s.decision_rule.ar}</span>
                <span dir="ltr" className="mt-0.5 block text-[9px]">{s.decision_rule.en}</span>
                <span dir="ltr" className="block text-[8.5px] opacity-70">{s.decision_rule.citation}</span>
              </p>
            )}
            {s.accreditation && (
              <div className="rounded border border-navy/15 bg-navy/[0.03] px-2.5 py-2 text-[9.5px] leading-[1.6] text-muted-foreground">
                <p className="font-semibold text-navy">
                  معتمد من {s.accreditation.body_label_ar} — شهادة رقم{" "}
                  <bdi dir="ltr" className="font-mono">{s.accreditation.cert_no}</bdi>
                </p>
                {s.accreditation.name && <p>الاسم في وثيقة النطاق: {s.accreditation.name}</p>}
                {s.accreditation.location && <p>الموقع المعتمَد: {s.accreditation.location}</p>}
                {s.accreditation.statement_ar && <p className="mt-1 text-[9px] italic">{s.accreditation.statement_ar}</p>}
                {s.accreditation.statement_en && <p dir="ltr" className="text-[8.5px] italic opacity-80">{s.accreditation.statement_en}</p>}
                {s.accreditation.communique_url && (
                  <p dir="ltr" className="text-[8.5px] opacity-70">
                    Joint ISO-ILAC-IAF Communiqué: <bdi dir="ltr">{s.accreditation.communique_url.replace(/^https?:\/\//, "")}</bdi>
                  </p>
                )}
                {s.accreditation.out_of_scope.length > 0 && (
                  <p className="mt-1 rounded bg-orange-50 px-1.5 py-1 text-[9px] font-semibold text-orange-800">
                    خارج نطاق الاعتماد: {s.accreditation.out_of_scope.join(" · ")} — النتائج المذكورة لها غير مشمولة بالاعتماد أعلاه.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* footer */}
        <div className="relative mt-6 border-t border-navy/10 pt-3 text-center">
          <p className="font-display text-sm font-semibold text-gold-600">
            {company.slogan ?? "جودة نختبرها.. وثقة نبني عليها"}
          </p>
          {/*
            ‏كان هنا: «ادخل رقمها على <الرابط الكامل بالرمز المبهم>» — طلبٌ ينقض نفسه،
            ‏لأن الرابط يحمل الرمز فلا رقم يُدخَل. وأربعون خانةً سداسية في فقرة عربية
            ‏تتشظّى ثنائيّةَ الاتجاه أيضًا: ظهرت على الورقة «‎.vercel.app/verify/…‎»
            ‏وصدرُها في السطر الذي فوقه. الآن: رقمٌ يُكتب، ونطاقٌ قصير، وكلاهما معزول.
          */}
          {/* ‏هويّة المختبر الرسمية على الشهادة نفسها. و`?? accreditation_no` ليس زينة:
              ‏لقطاتُ ما قبل 0030 تحمل المفتاح القديم وحده، وبدون هذا السقوط تفقد شهادةٌ
              ‏قديمة سطرَ ترخيصها بأثرٍ رجعيّ عند أوّل إعادة طباعة. */}
          {(company.lab_license_no ?? company.accreditation_no ?? company.aramco_vendor_no) && (
            <p className="mt-1 text-[9px] text-muted-foreground/80">
              {(company.lab_license_no ?? company.accreditation_no) && (
                <>ترخيص المختبر <bdi dir="ltr">{company.lab_license_no ?? company.accreditation_no}</bdi></>
              )}
              {(company.lab_license_no ?? company.accreditation_no) && company.aramco_vendor_no ? " · " : ""}
              {company.aramco_vendor_no && <>أرامكو <bdi dir="ltr">{company.aramco_vendor_no}</bdi></>}
            </p>
          )}
          <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
            للتحقق من صحة هذه الشهادة امسح رمز QR، أو أدخل الرقم{" "}
            <bdi dir="ltr" className="whitespace-nowrap font-mono font-semibold">{cert.cert_number}</bdi> على{" "}
            <bdi dir="ltr" className="whitespace-nowrap font-mono">{verifyHomeLabel()}</bdi>
          </p>
          <p dir="ltr" className="mt-1 break-all font-mono text-[9px] text-muted-foreground/70">
            SHA-256: {cert.content_hash}
          </p>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, sub, mono }: { label: string; value?: string | null; sub?: string | null; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className={`text-sm font-semibold text-navy ${mono ? "font-mono" : ""}`}>
        {value ?? "—"}
        {/* ‏`bdi` + `whitespace-nowrap`: رمز العميل `JPR-C-00002` كان يُقسَم على سطرين داخل
            ‏قوسيه على وثيقةٍ تُسلَّم للعميل — رمزٌ مرجعيّ يُقرأ ويُنقَل، فلا يُكسَر. */}
        {sub ? <bdi dir="ltr" className="ms-1 whitespace-nowrap font-mono text-[11px] font-normal text-muted-foreground">({sub})</bdi> : null}
      </dd>
    </div>
  );
}
