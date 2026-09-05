import Link from "next/link";
import { headers } from "next/headers";
import { BadgeCheck, ShieldX, ShieldAlert, RefreshCw, ArrowRight } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveClientIp } from "@/lib/cert/client-ip";
import { formatDate } from "@/lib/utils";
import { performedLabel } from "@/lib/cert/performed-label";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";
// Always run live: a revoked/superseded cert must reflect immediately, and each visit
// is logged as a scan. Never cache this route.
export const dynamic = "force-dynamic";

/**
 * ‏عنوانٌ ثابتٌ عمدًا، لا يحمل رقم الشهادة ولا حالتها — لسببين لا لكسل:
 * ‏١. قراءةُ الحالة تعني نداءً ثانيًا لـ`verify_certificate`، **والدالّة تسجّل كل نداء
 *    ‏مسحًا**. فيتضاعف سجلّ المسح على كل زيارة ويصير عدّادًا يكذب.
 * ‏٢. والرقم المتسلسل لا يدخل عنوانَ تبويبٍ ولا تاريخَ تصفّح: الرمز المبهم هو المقبض
 *    ‏بتصميمٍ مقصود (انظر تعليق الـQR في `certificates/[id]`)، وعنوانُ التبويب موضعُ
 *    ‏تسرّبٍ طبيعيّ يُنسى.
 * ‏ويكفي أن يفارق `/verify` نفسها حتى لا يبقى تبويبان بعنوانٍ واحد.
 */
export const metadata: Metadata = { title: pageTitle("نتيجة التحقّق") };

type VerifyResult = {
  found: boolean;
  /** Server refused: too many lookups from this IP today. */
  rate_limited?: boolean;
  /** Internal-serial lookup → existence/status only (no client/project/results). */
  reduced?: boolean;
  cert_number?: string;
  status?: "valid" | "revoked" | "superseded";
  title?: string;
  subject_serial?: string | null;
  issued_at?: string;
  /** Day the work was done (single-test certs). Absent on certificates issued before 0022. */
  performed_date?: string | null;
  issued_by_name?: string | null;
  client_name?: string | null;
  project_name?: string | null;
  summary?: string | null;
  standards?: string[] | null;
  company?: { name_ar?: string; name_en?: string; phone?: string; web?: string } | null;
  /** ‏قرارُ الاعتماد كما جُمِّد يوم الإصدار — لا يُعاد حسابه عند المسح. */
  accreditation?: {
    body_label_ar?: string; cert_no?: string; name?: string | null; location?: string | null;
    statement_ar?: string | null; statement_en?: string | null; communique_url?: string | null;
    in_scope?: string[]; out_of_scope?: string[];
  } | null;
  decision_rule?: { ar?: string; en?: string; citation?: string } | null;
  content_hash?: string;
  revoked_at?: string | null;
  revoke_reason?: string | null;
  /** ‏الشهادة التي حلّت محلّ هذه — رقمها وتاريخها فقط، بلا رمزها المبهم (0028). */
  replacement?: { cert_number: string | null; issued_at: string | null; status: string | null } | null;
  test_type?: string | null;
  standard?: string | null;
  sample_code?: string | null;
  results?: { label: string; value: string | number | null; unit?: string | null }[] | null;
  passed?: boolean | null;
  report_type?: string | null;
  report_tests?: { test_type: string; standard: string | null; sample_code: string | null; performed_date?: string | null; results: { label: string; value: string | number | null; unit?: string | null }[]; passed: boolean | null }[] | null;
};

const REPORT_TYPE_LABEL: Record<string, string> = { soil_study: "دراسة تربة مُجمَّعة معتمدة", single_test: "تقرير اختبار معتمد" };

export default async function VerifyResultPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const decoded = decodeURIComponent(code);

  const h = await headers();
  /*
   * ‏العنوانُ يُشتقّ **هنا** من رأس المنصّة، ولم يعد قيمةً يستطيع أحدٌ تمريرها:
   * `verify_certificate` ‏سُحبت منحتُها عن `public`/`anon`/`authenticated` في الهجرة 0038،
   * ‏فلا تُنادى إلّا من هذا الخادم بمفتاح `service_role`. وقبلها كان مفتاحُ `anon` منشورًا
   * ‏في حزمة المتصفّح، فمن أراد الكنسَ ينادي الـRPC مباشرةً ويُدوّر `p_ip` وهميًّا —
   * ‏أي أنّ الحدَّ كان يقع على العميل الشريف وحدَه.
   *
   * ‏والعميلُ المميَّز هنا لا يقرأ جدولًا: نداءٌ واحدٌ لدالّةٍ `SECURITY DEFINER` تنتقي
   * ‏حقولَها بيدها. وهو ما يجعل هذه الصفحة عامّةً بلا أن تكون القاعدةُ عامّة.
   */
  const { bucket: ip } = resolveClientIp(h);
  const ua = h.get("user-agent");

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("verify_certificate", {
    p_code: decoded,
    p_ip: ip ?? undefined,
    p_ua: ua ?? undefined,
  });
  const result = (data ?? null) as VerifyResult | null;

  if (error || !result) {
    return (
      <ResultShell tone="warn">
        <Icon tone="warn" />
        <h1 className="font-display text-xl font-bold text-navy">تعذّر التحقق حاليًا</h1>
        <p className="mt-2 text-sm text-muted-foreground">حدث خطأ مؤقت. حاول مرة أخرى بعد قليل.</p>
      </ResultShell>
    );
  }

  if (result.rate_limited) {
    return (
      <ResultShell tone="warn">
        <Icon tone="warn" />
        <h1 className="font-display text-xl font-bold text-orange-700">كثرة بحثٍ بالرقم من هذا الاتصال</h1>
        {/*
          * ‏الرسالةُ تسمّي المخرج. الحدُّ لم يعد يقع على المسح إطلاقًا — يقع على **البحث
          * ‏بالرقم المتسلسل** وحده. فمن معه الوثيقة يمسح رمزَها ويمرّ بلا حدّ، وقولُ ذلك
          * ‏له أنفعُ من «أعد المحاولة لاحقًا» التي تتركه واقفًا أمام بابٍ مفتوح.
          */}
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          كثُر البحث بالأرقام من هذا الاتصال اليوم. <b>امسح الرمز المطبوع على الوثيقة</b> —
          المسح مفتوح بلا حدّ ويعرض السجل كاملًا. وإن لم يكن الرمز واضحًا فتواصل مع المختبر مباشرة.
        </p>
      </ResultShell>
    );
  }

  if (!result.found) {
    return (
      <ResultShell tone="danger">
        <Icon tone="danger" />
        <h1 className="font-display text-2xl font-bold text-red-700">غير معتمدة</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          لا توجد شهادة بهذا الرقم في سجلات شركة جهود برو المحدودة. قد يكون الرقم غير صحيح أو المستند غير أصلي.
        </p>
        <p dir="ltr" className="mt-3 font-mono text-xs text-muted-foreground">{decoded}</p>
      </ResultShell>
    );
  }

  const company = result.company ?? {};
  const valid = result.status === "valid";

  return (
    <ResultShell tone={valid ? "success" : result.status === "revoked" ? "danger" : "warn"}>
      <Icon tone={valid ? "success" : result.status === "revoked" ? "danger" : "warn"} status={result.status} />
      <h1
        className={`font-display text-2xl font-bold ${
          valid ? "text-green-700" : result.status === "revoked" ? "text-red-700" : "text-orange-700"
        }`}
      >
        {valid ? "شهادة معتمدة وأصلية" : result.status === "revoked" ? "شهادة ملغاة" : "صدرت نسخة أحدث"}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {valid
          ? `صادرة عن ${company.name_ar ?? "شركة جهود برو المحدودة"} وبياناتها صحيحة.`
          : result.status === "revoked"
            ? "تم إلغاء اعتماد هذه الشهادة ولا يُعتد بها."
            : "هذه الشهادة استُبدلت بإصدار أحدث؛ يُعتمد الإصدار الأحدث."}
      </p>

      {/*
        ‏المُستبدَلة كانت تقف عند «صدرت نسخة أحدث» بلا أن تقول أيّها. القارئ يمسك ورقةً
        ‏قيل له للتوّ ألّا يعتمدها، ولا يملك ما يطلبه بدلها — والمؤشّر كان في الصفّ
        ‏(`superseded_by`) ولا يُعاد. ويُعرض الرقم والتاريخ فقط: الرمز المبهم لا ينتقل،
        ‏فلا تصير ورقةٌ قديمة مفتاحًا لسجلٍّ أحدث.
      */}
      {result.replacement?.cert_number && (
        <div className="mt-4 rounded-lg border border-navy/15 bg-muted p-3 text-start text-sm leading-7 text-navy">
          <span className="font-semibold">
            {result.replacement.status === "valid" ? "الإصدار المعتمد الآن:" : "الإصدار اللاحق:"}
          </span>{" "}
          <bdi dir="ltr" className="font-mono font-semibold">{result.replacement.cert_number}</bdi>
          {result.replacement.issued_at && <> — صدر في {formatDate(result.replacement.issued_at)}</>}
          {result.replacement.status && result.replacement.status !== "valid" && (
            <span className="ms-2 rounded bg-orange-100 px-1.5 py-0.5 text-[11px] text-orange-800">
              {result.replacement.status === "revoked" ? "ملغى" : "مُستبدَل هو الآخر"}
            </span>
          )}
          <span className="mt-1 block text-xs text-muted-foreground">
            اطلب هذا الإصدار من المختبر، وامسح الرمز المطبوع عليه لرؤية تفاصيله.
          </span>
        </div>
      )}

      {result.status === "revoked" && result.revoke_reason && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          سبب الإلغاء: {result.revoke_reason}
          {result.revoked_at ? ` · بتاريخ ${formatDate(result.revoked_at)}` : ""}
        </div>
      )}

      {/*
        ‏الصياغة السابقة كانت تطلب «رقم الشهادة الكامل كما هو مدوّن على المستند» — وهو بعينه
        ‏ما أدخله القارئ للتوّ، فيقف حائرًا أمام طلبٍ يظنّ أنه نفّذه. التفاصيل ليست خلف رقمٍ
        ‏أطول بل خلف الرمز المطبوع وحده، لأن الرقم المتسلسل قابل للتخمين والرمز ليس كذلك.
      */}
      {result.reduced && (
        <div className="mt-4 rounded-lg border border-border bg-muted p-3 text-sm leading-7 text-navy">
          الرقم صحيح، وهذه حالة اعتماده. أمّا تفاصيل الشهادة ونتائجها فلا تُفتح إلا بـ
          <span className="font-semibold"> رمز QR المطبوع على الشهادة</span> — حمايةً لبيانات
          العملاء من أن تُستعرض بتجريب أرقام متتابعة. امسح الرمز بكاميرا الجوال لرؤيتها كاملة.
        </div>
      )}

      <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-4 text-start sm:grid-cols-2">
        <Field label="رقم الشهادة" value={result.cert_number} mono />
        <Field label="المرجع" value={result.subject_serial} mono />
        <Field label="العميل" value={result.client_name} />
        <Field label="المشروع" value={result.project_name} />
        <Field label="الموضوع" value={result.title} />
        {/* The day the work was done — what lets a client match this document to a specific
            pour/layer. Before this, a scan showed only when the paper was printed. */}
        <Field label="تاريخ تنفيذ الاختبار" value={performedLabel(result)} />
        <Field label="تاريخ الإصدار" value={result.issued_at ? formatDate(result.issued_at) : null} />
        <Field label="أصدرها" value={result.issued_by_name} />
        {result.standards && result.standards.length > 0 && (
          <Field label="المعايير المرجعية" value={result.standards.join(" · ")} />
        )}
      </dl>

      {/* Report/study certificate — per-test certified breakdown (Tier-A only). */}
      {result.report_tests && result.report_tests.length > 0 && (
        <div className="mt-6 text-start">
          <h2 className="mb-3 border-b border-border pb-1 font-display text-sm font-bold text-navy">
            الاختبارات المعتمدة في {result.report_type ? REPORT_TYPE_LABEL[result.report_type] ?? "التقرير" : "التقرير"}
          </h2>
          <div className="space-y-4">
            {result.report_tests.map((t, ti) => (
              <div key={ti} className="rounded-lg border border-border p-3">
                <p className="mb-1 font-display text-sm font-bold text-navy">{t.test_type}{t.sample_code ? ` — ${t.sample_code}` : ""}</p>
                {t.standard && <p className="mb-1 text-[11px] text-muted-foreground" dir="ltr">{t.standard}</p>}
                <table className="w-full border-collapse text-sm">
                  <tbody>
                    {t.results.map((r, i) => (
                      <tr key={i} className="border-b border-border/60">
                        <td className="py-1 text-muted-foreground">{r.label}</td>
                        <td className="py-1 text-end font-semibold text-navy">{r.value ?? "—"}{r.value != null && r.unit ? ` ${r.unit}` : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {t.passed != null && (
                  <span className={`mt-2 inline-block rounded px-2 py-0.5 text-xs font-semibold ${t.passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                    {t.passed ? "مطابق ✓" : "غير مطابق ✗"}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Certified test results (Tier-A only) — what this certificate attests. */}
      {!result.report_tests?.length && result.results && result.results.length > 0 && (
        <div className="mt-6 text-start">
          <h2 className="mb-2 border-b border-border pb-1 font-display text-sm font-bold text-navy">
            النتائج المعتمدة{result.test_type ? ` — ${result.test_type}` : ""}
          </h2>
          <table className="w-full border-collapse text-sm">
            <tbody>
              {result.results.map((r, i) => (
                <tr key={i} className="border-b border-border/60">
                  <td className="py-1.5 text-muted-foreground">{r.label}</td>
                  <td className="py-1.5 text-end font-semibold text-navy">
                    {r.value ?? "—"}{r.value != null && r.unit ? ` ${r.unit}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(result.standard || result.sample_code) && (
            <p className="mt-2 text-[11px] text-muted-foreground">
              {result.standard ? `وفق ${result.standard}` : ""}
              {result.standard && result.sample_code ? " · " : ""}
              {result.sample_code ? `العينة ${result.sample_code}` : ""}
            </p>
          )}
          {result.passed != null && (
            <span className={`mt-2 inline-block rounded px-2 py-1 text-xs font-semibold ${result.passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
              {result.passed ? "مطابق للمواصفة المطلوبة ✓" : "غير مطابق للمواصفة المطلوبة ✗"}
            </span>
          )}
        </div>
      )}

      {result.summary && (
        <p className="mt-5 rounded-lg bg-muted p-3 text-start text-sm leading-7 text-navy">{result.summary}</p>
      )}

      {/* ‏قاعدة القرار — حيث يوجد حكم مطابقة. `§7.8.6.2` يشترط ذكرها **على التقرير**،
          ‏وهذه نسخةُ التقرير التي يفتحها الرمز. كانت الورقة تحملها وهذه الصفحة لا. */}
      {result.decision_rule?.ar && (
        <p className="mt-5 rounded-lg border border-border bg-muted/50 p-3 text-start text-[11px] leading-6 text-muted-foreground">
          <span className="font-semibold text-navy">{result.decision_rule.ar}</span>
          {result.decision_rule.en && <span dir="ltr" className="mt-0.5 block text-[10px]">{result.decision_rule.en}</span>}
          {result.decision_rule.citation && <span dir="ltr" className="block text-[9.5px] opacity-70">{result.decision_rule.citation}</span>}
        </p>
      )}

      {/* ‏الاعتماد: هنا يلتقي عملُ الرمز بعمل الاعتماد. وهو أيضًا الموضع الذي يُوفّي
          ‏شرطَ `TN 6.0 §4.2` بإتاحة منفذٍ إلى البيان المشترك لمن يُسلَّم إليه التقرير —
          ‏الورقة تطبع العنوان، وهذه الصفحة تجعله رابطًا يُنقر. */}
      {result.accreditation?.cert_no && (
        <div className="mt-4 rounded-lg border border-navy/15 bg-navy/[0.03] p-3 text-start text-[11px] leading-6 text-muted-foreground">
          <p className="font-semibold text-navy">
            معتمد من {result.accreditation.body_label_ar ?? "جهة الاعتماد"} — شهادة رقم{" "}
            <bdi dir="ltr" className="font-mono">{result.accreditation.cert_no}</bdi>
          </p>
          {result.accreditation.name && <p>الاسم في وثيقة النطاق: {result.accreditation.name}</p>}
          {result.accreditation.location && <p>الموقع المعتمَد: {result.accreditation.location}</p>}
          {result.accreditation.statement_ar && <p className="mt-1 text-[10px] italic">{result.accreditation.statement_ar}</p>}
          {result.accreditation.communique_url && (
            <p className="mt-1">
              <a
                href={result.accreditation.communique_url}
                target="_blank"
                rel="noopener noreferrer"
                className="-my-1 inline-block py-1 text-[10px] text-navy underline underline-offset-2"
                dir="ltr"
              >
                Joint ISO-ILAC-IAF Communiqué
              </a>
            </p>
          )}
          {(result.accreditation.out_of_scope?.length ?? 0) > 0 && (
            <p className="mt-1.5 rounded bg-orange-50 px-2 py-1.5 text-[10px] font-semibold text-orange-900">
              خارج نطاق الاعتماد في هذه الوثيقة: {result.accreditation.out_of_scope!.join(" · ")} —
              نتائج هذه الفحوص غير مشمولة بالاعتماد أعلاه.
            </p>
          )}
        </div>
      )}

      {result.content_hash && (
        <p dir="ltr" className="mt-4 break-all font-mono text-[10px] text-muted-foreground/70">
          SHA-256: {result.content_hash}
        </p>
      )}
    </ResultShell>
  );
}

function ResultShell({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone: "success" | "danger" | "warn";
}) {
  const ring =
    tone === "success" ? "border-green-200" : tone === "danger" ? "border-red-200" : "border-orange-200";
  return (
    <div className="space-y-5">
      <div className={`rounded-2xl border-2 ${ring} bg-white p-8 text-center shadow-sm`}>{children}</div>
      <div className="flex items-center justify-center">
        <Link
          href="/verify"
          className="-my-1 inline-flex items-center gap-1.5 py-1 text-sm text-navy transition hover:text-gold-600"
        >
          تحقّق من رقم آخر <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

function Icon({ tone, status }: { tone: "success" | "danger" | "warn"; status?: string }) {
  const cls =
    tone === "success"
      ? "bg-green-50 text-green-600"
      : tone === "danger"
        ? "bg-red-50 text-red-600"
        : "bg-orange-50 text-orange-600";
  return (
    <div className={`mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full ${cls}`}>
      {tone === "success" && <BadgeCheck className="h-11 w-11" />}
      {tone === "danger" && (status === "revoked" ? <ShieldX className="h-11 w-11" /> : <ShieldAlert className="h-11 w-11" />)}
      {tone === "warn" && (status === "superseded" ? <RefreshCw className="h-10 w-10" /> : <ShieldAlert className="h-11 w-11" />)}
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value?: string | null; mono?: boolean }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className={`text-sm font-semibold text-navy ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}
