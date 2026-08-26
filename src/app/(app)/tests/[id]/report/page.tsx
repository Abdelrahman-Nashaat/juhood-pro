import Link from "next/link";
import { Suspense } from "react";
import { PrintedHostCard } from "@/components/printed-host-card";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { reportError } from "@/lib/observability/report";
import { runTestCalc } from "@/lib/tests/run";
import { TIER_B_LABEL_AR, reportFields, tierBFields } from "@/lib/tests/trust";
import { TEST_KEY_AR, ROLE_LABELS_AR, EQUIPMENT_CATEGORY_AR, type TestKey, type AppRole, type SampleType, type CompanySettings } from "@/lib/types";
import { calibrationAtDate, CAL_AT_DATE_AR, type CalibrationRecord } from "@/lib/equipment";
import { formatDate } from "@/lib/utils";
import { certQrPayload, verifyHomeLabel } from "@/lib/cert/qr";
import { accreditationClaim } from "@/lib/company/accreditation";
import { AccreditationBlock, DecisionRuleNote, ReportScopeNotes } from "@/components/company/document-endorsements";
import { performanceLocationAr } from "@/lib/reports/iso-report-contents";
import { needsDecisionRule } from "@/lib/reports/decision-rule";
// ‏الزرّ المشترك لا نسخةٌ محليّة: كانت هنا نسخة تستدعي `window.print()` وحدها،
// ‏وهي سبب أن طباعة أكثر الوثائق تسليمًا لم تُسجّل قطّ — مكوّنٌ مكرّر يفقد ما أُضيف إلى أخيه.
import { PrintButton } from "@/components/reports/print-button";
import { TestReportChart } from "./report-chart";
import { TestWorksheet, hasWorksheet } from "./worksheet-registry";
import { PrintedDocument } from "@/components/company/letterhead";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";
import { subjectCodeOnly } from "@/lib/tests/test-subject";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("tests")
    .select("test_key, performed_date, samples(code), boreholes(code), service_requests(serial)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  /*
   * ‏تاريخُ التنفيذ مُميِّزٌ أخير: اختباران من النوع نفسه على العيّنة نفسها عملٌ مختبريّ
   * ‏عاديّ (إعادة فحص، عيّنة مكرَّرة)، وبدونه ينزل ملفّاهما باسمٍ واحد — وهو العيبُ الذي
   * ‏تُصلحه هذه الدالّة أصلًا. ويسقط إن غاب كسائر التفاصيل: لا يُختلق تاريخُ واقعةِ قياس.
   */
  return { title: pageTitle("كشف اختبار", data ? TEST_KEY_AR[data.test_key as TestKey] : null, data ? subjectCodeOnly(data) : null, data?.performed_date) };
}

export default async function TestReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: test, error: tErr } = await supabase
    .from("tests")
    .select("*, samples(code, sample_type, description, condition, received_date), service_requests(serial, title, client_id, project_id)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  // ‏بدون هذا يتحوّل عطل قراءة إلى «الاختبار غير موجود» عبر notFound() أدناه — وهي أسوأ
  // ‏رسالة ممكنة: صحيحة الشكل، وتُرسل المهندس يبحث عن سجلٍّ لم يُحذف أصلًا.
  if (tErr) await reportError({ source: "request", event: "tests.report_query_failed", error: tErr, route: "/tests/[id]/report", context: { test_id: id } });
  if (!test) notFound();

  const sample = (test as typeof test & { samples: { code: string; sample_type: SampleType; description: string | null; condition: string | null; received_date: string | null } | null }).samples;
  const req = (test as typeof test & { service_requests: { serial: string | null; title: string | null; client_id: string; project_id: string | null } | null }).service_requests;

  const [{ data: company }, { data: client }, { data: project }, { data: actors }, { data: cert }] = await Promise.all([
    supabase.from("company_settings").select("*").maybeSingle(),
    req?.client_id ? supabase.from("clients").select("name_ar, name_en, phone, email, contact_person").eq("id", req.client_id).maybeSingle() : Promise.resolve({ data: null }),
    req?.project_id ? supabase.from("projects").select("name_ar").eq("id", req.project_id).maybeSingle() : Promise.resolve({ data: null }),
    (() => {
      const ids = [test.performed_by, test.reviewed_by, test.approved_by].filter(Boolean) as string[];
      return ids.length ? supabase.from("employees").select("id, full_name, role").in("id", ids) : Promise.resolve({ data: [] as { id: string; full_name: string; role: AppRole }[] });
    })(),
    // ‏`verify_token` مطلوب لا للزينة: هو ما يُشفَّر في الـQR المطبوع. انظر `printedVerifyUrl`.
    supabase.from("certificates").select("cert_number, verify_token, status").eq("subject_type", "test").eq("subject_id", id).eq("status", "valid").order("issued_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  // ‏نطاق الاعتماد — طريقةً طريقة. صفٌّ غائب يعني «خارج النطاق» وهو التخلّف الآمن.
  const { data: scopeRows } = await supabase.from("accredited_scope").select("test_key, standard, valid_from, valid_to");

  const { data: eqLinks } = await supabase
    .from("test_equipment")
    .select("equipment:equipment_id(code, name_ar, category, requires_calibration, calibrations(calibrated_at, due_at, certificate_no))")
    .eq("test_id", id);
  // Status **as of the test date**, not as of the reprint. A worksheet pulled up a year later
  // must not stamp «منتهية» beside an instrument that was perfectly in-date the day the work
  // was done — that discredits a valid document, and the reverse hides a real problem.
  const equipmentUsed = (eqLinks ?? []).map((l) => {
    const eq = (l as { equipment: { code: string; name_ar: string; category: string; requires_calibration: boolean; calibrations: CalibrationRecord[] } | null }).equipment;
    if (!eq) return null;
    const at = calibrationAtDate(eq.requires_calibration, eq.calibrations ?? [], test.performed_date);
    return {
      code: eq.code, name_ar: eq.name_ar, category: eq.category,
      status: at.status, due_at: at.covering?.due_at ?? null, cert_no: at.covering?.certificate_no ?? null,
    };
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  const co = (company ?? {}) as Partial<CompanySettings>;
  // ‏نوعٌ واحد للعميل: كانت الصفحة تكرّر `as { name_ar?: string }` في أربعة مواضع،
  // ‏فإضافةُ حقلٍ تعني تعديل أربعة قوالب — وواحدٌ يُنسى.
  const clientRow = (client ?? null) as { name_ar?: string | null; phone?: string | null; email?: string | null; contact_person?: string | null } | null;
  const actor = (uid: string | null) => actors?.find((a) => a.id === uid) ?? null;
  const run = runTestCalc(test.test_key, test.raw_inputs);
  const result = run.ok ? run.result : null;
  const worksheet = hasWorksheet(test.test_key);
  /*
   * ‏«هل تحمل الصفحةُ الأولى كشفًا فعلًا؟» — لا «هل لهذا الفحص كشفٌ في السجلّ؟».
   * ‏الفرق ظهر لحظةَ صار المخطَّط يرفض بروكتور بلا وزن قالب: `result` صار `null` فلم
   * ‏يُصيَّر الكشف، بينما بقي كسرُ الملحق مشروطًا بوجود الكشف في السجلّ — فخرجت **صفحةٌ
   * ‏أولى بيضاء** فيها العنوان والتواقيع فقط، ورسالةُ الخطأ في الصفحة الثانية.
   * ‏مهندسٌ يفتح ورقةً فارغة لا يعرف أن ثمّة سببًا مكتوبًا بعدها.
   */
  const sheetOnPage1 = Boolean(result && worksheet);

  // ‏الحكم عند **تاريخ إجراء الفحص** لا عند اليوم — بنفس ما استقرّ عليه حكمُ معايرة
  // ‏الجهاز أعلاه. وإعادةُ طباعة ورقةٍ بعد سنة لا تنزع عنها صفةً كانت لها يوم العمل.
  const claim = accreditationClaim(co, scopeRows ?? [], [test.test_key], test.performed_date);

  // ‏الرقم يُطبع ليُقرأ ويُؤرشَف؛ والرمز المبهم هو ما يُمسح. خلطُهما يجعل مسح العميل
  // ‏يردّ الحمولة المختصرة التي تطلب منه أن يمسح الـQR — وهو ما فعله للتوّ.
  const validCert = cert?.cert_number ?? null;
  const certToken = cert?.verify_token ?? null;
  // ‏الرابط والصورة من نداءٍ واحد: الصورة تُطبع، والرابط يُصرَّح به على العنصر نفسه
  // ‏ليبقى «ما يشفّره هذا المربّع» مقروءًا لفحصٍ آليّ بعد أن كفّت الورقة عن طباعته.
  const certQr = certToken ? await certQrPayload(certToken, 132) : null;
  const qr = certQr?.qr ?? null;

  const sig = (uid: string | null, fallbackRole: string) => {
    const a = actor(uid);
    return { name: a?.full_name ?? "— / pending", role: a ? ROLE_LABELS_AR[a.role] : fallbackRole };
  };
  const signatories = [
    { title: "الفني المنفّذ", ...sig(test.performed_by, "فني") },
    { title: "المهندس المراجع", ...sig(test.reviewed_by, "مهندس") },
    { title: "مدير الجودة", ...sig(test.approved_by, "مدير الجودة") },
  ];

  /*
   * ‏شريط التواقيع — موضعه يتبع وجود الكشف.
   * ‏ورقةُ المالك تنتهي بـ«TESTED BY / CHECKED BY» عند 245.5مم من **صفحتها الأولى**، وكان
   * ‏شريطُنا في ذيل الوثيقة بعد الملحق كلّه فيقع في الصفحة الثالثة. فحين يوجد كشفٌ يلي
   * ‏الكشفَ مباشرة، فتكتمل الصفحة الأولى ورقةً موقَّعةً قائمةً بذاتها كورقته؛ وحين لا كشف
   * ‏يبقى حيث كان لأن لا شيء عندئذٍ يُغلق قبله.
   */
  /*
   * ‏الرمز داخل صفّ التواقيع لا في كتلةٍ بعده — وهذا موضعُ **ختمِه** على ورقته: أسفل
   * ‏اليسار بمحاذاة «TESTED BY / CHECKED BY».
   * ‏ولم يكن اختيارًا جماليًّا: لمّا انتقلت التواقيع إلى الصفحة الأولى بقيت كتلةُ
   * ‏«التذييل + الرمز + نهاية التقرير» كتلةً `break-inside-avoid` بارتفاع ٤٠مم لا تجد
   * ‏مكانًا في ذيل الملحق، **فقفزت وحدها إلى صفحةٍ ثالثة فيها ٢٢ عنصرًا كلُّها ترويسةٌ
   * ‏وتذييل**. أي أن إصلاح الصفحة الأولى ولّد صفحةً يتيمة. وضمُّ الرمز إلى صفّ التواقيع
   * ‏يُلغي الكتلة الطويلة أصلًا: الارتفاع نفسه يحمل الاثنين.
   */
  const signatureBar = (
    <div className={`mt-5 grid gap-4 break-inside-avoid ${qr ? "grid-cols-[auto_1fr_1fr_1fr]" : "grid-cols-3"}`}>
      {qr && (
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} data-verify-url={certQr?.url} alt={`رمز QR للتحقّق من الشهادة ${validCert}`} width={84} height={84} />
          {/* ‏تسميةٌ تحت الرمز: مربّعٌ أسود بلا كلمة لا يقول لمستلم الورقة ما هو. */}
          <p className="mt-0.5 text-[9px] font-semibold text-navy">امسح للتحقّق</p>
          <p className="font-mono text-[8px] text-muted-foreground">{validCert}</p>
        </div>
      )}
      {signatories.map((sg) => (
        <div key={sg.title} className="self-end text-center">
          <div className="mb-1 h-8 border-b border-dashed border-navy/40" />
          <p className="text-xs font-semibold text-navy">{sg.name}</p>
          <p className="text-[10px] text-muted-foreground">{sg.title}</p>
        </div>
      ))}
    </div>
  );

  return (
    <div>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link href={`/tests/${id}`} className="-my-1.5 inline-flex items-center gap-1.5 py-1.5 text-sm text-navy hover:text-gold-600">
          <ArrowRight className="h-4 w-4" /> رجوع للاختبار
        </Link>
        <div className="flex items-center gap-2">
          <a
            href={`/tests/${id}/export`}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-navy hover:bg-muted"
          >
            تصدير Excel
          </a>
          {/* ‏كشف الاختبار أكثر ما يُطبع ويُسلّم — وكان يُطبع بلا أثر في سجلّ التدقيق. */}
          <PrintButton testId={id} />
        </div>
      </div>

      {/* ‏تحذير النطاق الميّت كان على صفحة الشهادة والإعدادات وحدهما — وهذه وثيقةٌ
          ‏تُطبع وتُسلّم وعليها رمز. والعطب الذي شُحن شهورًا كان بالضبط: ورقةٌ
          ‏خرجت برمزٍ يفتح ـ٤٠٤. داخل Suspense إلزامًا: البطاقة تطلب الشبكة. */}
      <Suspense fallback={null}>
        <div className="print:hidden">
          <PrintedHostCard onlyWhenBroken />
        </div>
      </Suspense>

      {/* ‏الترويسة والتذييل والتمرير كلها في `PrintedDocument` — سطحٌ واحد لكل وثيقة
          ‏تخرج للعميل. وهو أيضًا ما يجعل الترويسة تتكرّر على كل صفحة A4 كورق المالك. */}
      <PrintedDocument
        id="test-report"
        company={co}
        endorsed={test.status === "approved"}
        docRef={validCert ?? sample?.code ?? req?.serial ?? null}
      >
        {/*
          ‏العنوان: سطرٌ واحد حين يوجد كشف، وكتلةٌ كاملة حين لا يوجد.
          ‏ورقةُ المالك **لا تحمل عنوانًا عربيًّا فوق الإطار إطلاقًا** — شريطُ الإطار نفسه
          ‏(«FIELD DENSITY BY SAND CONE METHOD») هو العنوان. وكنّا نطبع فوقه عنوانًا عربيًّا
          ‏بحجم `text-lg` ثم سطرَ عميلٍ ثم فراغًا: قِيس فبدأ إطارُنا عند 52.9مم وإطارُه عند
          ‏36.0مم — ١٧مم = ثلاثةُ صفوفٍ من الكشف، ضاعت قبل أن يبدأ.
          ‏و`h1` يبقى `h1` وإن صغُر: ترتيبُ العناوين مقروءٌ لقارئ الشاشة ومقيسٌ في المسح.
        */}
        {worksheet ? (
          <div className="mt-2 flex flex-wrap items-baseline justify-center gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground">
            <h1 className="font-display text-[12px] font-bold text-navy">تقرير اختبار — {TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key}</h1>
            {clientRow?.name_ar && (
              <span><span className="text-navy/60">العميل:</span> <span className="font-medium text-navy">{clientRow.name_ar}</span></span>
            )}
            {req?.serial && (
              <span dir="ltr"><span className="text-navy/60">‏رقم الطلب:</span> <bdi className="font-mono font-medium text-navy">{req.serial}</bdi></span>
            )}
            {test.status !== "approved" && <span className="font-semibold text-orange-600">مسودة — غير معتمد بعد</span>}
          </div>
        ) : (
          <div className="mt-3 text-center">
            <h1 className="font-display text-lg font-bold text-navy">تقرير اختبار — {TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key}</h1>
            {test.status !== "approved" && <p className="mt-0.5 text-xs font-semibold text-orange-600">مسودة — غير معتمد بعد</p>}
          </div>
        )}

        {/*
          ‏سطرٌ واحد لا شبكةَ ستّ خانات — والفرق ورقة كاملة.
          ‏كانت الصفحة تطبع «المشروع · رمز العينة · تاريخ التنفيذ · المواصفة» في شبكةٍ أعلاه،
          ‏**ثم يعيدها كشف الفحص نفسه** في ترويسته (PROJECT / SAMPLE / DATE TESTED) وفي سطر
          ‏المواصفة تحت عنوان الكشف. فالبيانات نفسها مطبوعة مرّتين وثلاثًا، وورقةُ المالك
          ‏تسع الفحص كلّه في **صفحة واحدة** بينما كنّا نأخذ ثلاثًا.
          ‏فلم يبقَ هنا إلا ما لا يحمله الكشف: العميل ورقم الطلب. وحين لا كشفَ للفحص تعود
          ‏الشبكة كاملة — لأن لا شيء عندئذٍ يحمل تلك الحقول.
        */}
        {!worksheet && (
          <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
            <Meta label="العميل" value={clientRow?.name_ar} />
            <Meta label="المشروع" value={(project as { name_ar?: string } | null)?.name_ar} />
            <Meta label="رقم الطلب" value={req?.serial} />
            <Meta label="رمز العينة" value={sample?.code} />
            <Meta label="تاريخ التنفيذ" value={test.performed_date ? formatDate(test.performed_date) : null} />
            <Meta label="المواصفة" value={test.standard} />
          </dl>
        )}

        {/*
          كشف الفحص بنفس بنية ورقة المختبر الصادرة فعليًا. صار لكل فحص كشفه (worksheet-registry)،
          وحين يوجد كشف يعرض الخام والمشتقّ معًا فجدول «النتائج» بعده يقتصر على المعتمَد كي لا
          يتكرّر الرقم مرّتين على الورقة نفسها.
        */}
        {result && worksheet && (
          <TestWorksheet
            testKey={test.test_key}
            summary={result.summary as Record<string, unknown>}
            raw={(test.raw_inputs ?? null) as Record<string, unknown> | null}
            ctx={{
              clientName: clientRow?.name_ar ?? null,
              projectName: (project as { name_ar?: string } | null)?.name_ar ?? null,
              location: (result.summary as { location?: string | null }).location ?? null,
              description: (result.summary as { description?: string | null }).description ?? sample?.description ?? null,
              sampleCode: sample?.code ?? null,
              performedDate: test.performed_date ? formatDate(test.performed_date) : null,
              testNo: sample?.code ?? req?.serial ?? null,
              standard: test.standard ?? null,
              passed: result.passed,
            }}
          />
        )}

        {/*
          الكشف يطبع القيم من `summary` وهي لا تحمل بيانات الثقة، فقد تظهر قيمة Tier B عليه
          كأي رقم آخر. هذا الإعلان يجعل التقديري مُعلنًا على الورقة نفسها لا في جدولٍ بعدها
          فحسب — قارئ الورقة قد لا يتجاوز الكشف.
        */}
        {result && worksheet && tierBFields(result.fields).length > 0 && (
          <div className="mt-2 rounded border border-orange-300 bg-orange-50 p-2 text-[11px] leading-5 text-orange-900 break-inside-avoid">
            <span className="font-bold">{TIER_B_LABEL_AR}:</span>{" "}
            {tierBFields(result.fields).map((f) => f.labelAr).join(" · ")}
            <span className="block text-[10px] text-orange-800/80">
              قيم استرشادية لا تدخل شهادة الاعتماد.
            </span>
          </div>
        )}

        {sheetOnPage1 && signatureBar}

        {/*
          ‏**الملحق.** ورقةُ المالك صفحةٌ واحدة تحمل الكشف والملاحظات والتواقيع، ولا تحمل
          ‏شيئًا ممّا يوجبه `ISO/IEC 17025 §7.8.2.1` (موضع الإجراء، حالة العيّنة، معايرة
          ‏الأجهزة، نطاق الاعتماد، قاعدة القرار). فهذه لا تُحذف — تُنقل إلى صفحةٍ مُعنونة
          ‏بعد كسرٍ صريح، فتبقى الصفحة الأولى ورقتَه كما يعرفها ويبقى المدقّق واجدًا ما
          ‏يبحث عنه. وحين لا كشفَ للفحص لا كسرَ ولا عنوان: الوثيقة عندئذٍ متّصلة.
        */}
        <div className={sheetOnPage1 ? "break-before-page" : ""}>
        {sheetOnPage1 && (
          <p className="mb-1 border-b-2 border-navy pb-1 text-[11px] font-bold text-navy">
            ملحق التقرير — النتائج المعتمدة وبيانات المعيار والأجهزة
            <span className="ms-2 font-normal text-muted-foreground">ISO/IEC 17025 §7.8.2.1</span>
          </p>
        )}

        {/* Results */}
        <h2 className="mt-6 border-b border-border pb-1 font-display text-sm font-bold text-navy">
          {worksheet ? "النتائج المعتمدة" : "النتائج"}
        </h2>
        {result ? (
          <table className="mt-3 w-full border-collapse text-sm">
            <tbody>
              {reportFields(result.fields, worksheet).map((f) => (
                <tr key={f.key} className="border-b border-border/60">
                  <td className="py-1.5 text-muted-foreground">{f.labelAr}{f.trust === "B" && <span className="ms-2 rounded bg-orange-100 px-1 py-0.5 text-[9px] text-orange-700">{TIER_B_LABEL_AR}</span>}</td>
                  <td className="py-1.5 text-end font-semibold text-navy">{f.value ?? "—"}{f.value != null && f.unit ? ` ${f.unit}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          /*
            ‏السببُ يُطبع لا يُبتلَع. كانت الجملة «لا توجد نتائج محسوبة» وحدها، و`runTestCalc`
            ‏يردّ `error` مفصَّلًا يُرمى. فمهندسٌ يفتح كشفًا فارغًا لا يعرف: أنقصت خانة؟ أخطأ
            ‏نوع الفحص؟ عطبٌ في النظام؟ ويبقى يبحث. وهو الصنف نفسه من الصمت الذي حوّل
            ‏عطلَ استعلامٍ إلى «الاختبار غير موجود» في أعلى هذه الصفحة.
          */
          <div className="mt-3 rounded border border-orange-300 bg-orange-50 p-3 text-sm leading-6 text-orange-900">
            <p className="font-semibold">تعذّر حساب النتائج من المدخلات المحفوظة.</p>
            <p className="mt-1">{run.ok ? "لا توجد نتائج محسوبة." : run.error}</p>
            <p className="mt-1 text-[11px] text-orange-800/80">
              أكمل المدخلات الناقصة من صفحة الاختبار ثم احفظ — يُعاد الحساب تلقائيًّا.
            </p>
          </div>
        )}
        {result?.passed != null && (
          <p className={`mt-3 inline-block rounded px-2 py-1 text-sm font-semibold ${result.passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
            {result.passed ? "مطابق للمواصفة المطلوبة ✓" : "غير مطابق للمواصفة المطلوبة ✗"}
          </p>
        )}
        {/* ‏القاعدة تلي الحكم مباشرة: من قرأ «مطابق» يجد تحته فورًا كيف بُلِغ. */}
        {needsDecisionRule(result?.passed) && <DecisionRuleNote />}

        {/* Chart */}
        {result && (
          <div className="mt-5">
            <TestReportChart testKey={test.test_key} summary={result.summary as Record<string, unknown>} />
          </div>
        )}

        {test.remarks && (
          <p className="mt-4 rounded bg-muted p-3 text-sm leading-7 text-navy"><span className="font-semibold">ملاحظات:</span> {test.remarks}</p>
        )}

        {/* Equipment used (ISO 17025 traceability) */}
        {equipmentUsed.length > 0 && (
          <>
            <h2 className="mt-6 border-b border-border pb-1 font-display text-sm font-bold text-navy">الأجهزة المستخدمة ومعايرتها</h2>
            <table className="mt-3 w-full border-collapse text-xs">
              <thead>
                <tr className="text-muted-foreground">
                  <th className="py-1 text-start font-medium">الكود</th>
                  <th className="py-1 text-start font-medium">الجهاز</th>
                  <th className="py-1 text-start font-medium">الفئة</th>
                  <th className="py-1 text-start font-medium">المعايرة</th>
                </tr>
              </thead>
              <tbody>
                {equipmentUsed.map((e) => (
                  <tr key={e.code} className="border-b border-border/50">
                    <td className="py-1 font-mono">{e.code}</td>
                    <td className="py-1 text-navy">{e.name_ar}</td>
                    <td className="py-1">{EQUIPMENT_CATEGORY_AR[e.category] ?? e.category}</td>
                    <td className="py-1">{CAL_AT_DATE_AR[e.status]}{e.due_at ? ` — حتى ${formatDate(e.due_at)}` : ""}{e.cert_no ? ` — شهادة ${e.cert_no}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {/*
          ‏شريط البيانات الإدارية — `ISO/IEC 17025 §7.8.2.1`.
          ‏**ولماذا هنا لا في أعلى الورقة:** أعلى الوثيقة يجب أن يبقى مطابقًا لكشف م. حمزة
          ‏حرفًا بحرف (وهو الشرط الذي بُني عليه كل عمل الجولة السابقة). فالبنود التي
          ‏يشترطها المعيار ولا يحملها كشفُه تُجمع في شريطٍ واحد أسفل النتائج: يقرؤه
          ‏المدقّق حين يبحث عنه، ولا يزاحم الشكل الذي اعتاده العميل.
          ‏والبنود: (c) موضع الإجراء · (e) تواصل العميل · (g) حالة العيّنة ·
          ‏(h) تاريخ الاستلام · (j) تاريخ الإصدار.
        */}
        <div className="mt-5 rounded border border-border/70 bg-muted/30 px-3 py-1.5">
          <p className="text-[10px] font-semibold text-navy">بيانات التقرير</p>
          <dl className="mt-1 grid grid-cols-2 gap-x-6 gap-y-0.5 text-[10px] sm:grid-cols-3">
            <IsoMeta label="موقع إجراء الفحص" value={performanceLocationAr(test.test_key, (result?.summary as { location?: string | null } | undefined)?.location ?? null)} />
            <IsoMeta label="تاريخ التنفيذ" value={test.performed_date ? formatDate(test.performed_date) : null} />
            {/* §7.8.2.1(j) — ‏«حتى لو تطابق تاريخا التنفيذ والإصدار، يجب أن يظهرا معًا». */}
            <IsoMeta label="تاريخ الإصدار" value={formatDate(test.approved_at ?? test.updated_at ?? test.created_at)} />
            <IsoMeta label="تاريخ استلام العيّنة" value={sample?.received_date ? formatDate(sample.received_date) : null} />
            <IsoMeta label="حالة العيّنة" value={sample?.condition} />
            <IsoMeta label="المواصفة" value={test.standard} />
            <IsoMeta label="تواصل العميل" value={[clientRow?.contact_person, clientRow?.phone, clientRow?.email].filter(Boolean).join(" · ") || null} />
            <IsoMeta label="رمز العيّنة" value={sample?.code} />
            <IsoMeta label="رقم الطلب" value={req?.serial} />
          </dl>
        </div>

        {/* ‏الحواشي والاعتماد **قبل** التواقيع: حين تنكسر الصفحة تنتهي الوثيقة بصفحةِ
            ‏توقيعٍ ورمزٍ تبدو مقصودة، لا بيتيمِ سطورٍ دقيقة وحدها على ورقةٍ فارغة. */}
        <div className="break-inside-avoid">
          <ReportScopeNotes />
          <AccreditationBlock claim={claim} />
        </div>

        {/* Signatures — ‏`break-inside-avoid` لأن الكتلة انشطرت فعلًا عند القياس: خطوط
            ‏التوقيع المنقّطة بقيت في صفحة والأسماء تحتها انتقلت إلى التالية. وخطُّ توقيعٍ
            ‏بلا اسمٍ تحته لا يُوقَّع عليه. */}
        {/* ‏التواقيع والتذييل وعلامة النهاية **كتلةٌ واحدة**: أوّل إصلاحٍ ثبَّت التواقيع
            ‏وحدها، فانفصل عنها الرمزُ وعلامةُ النهاية إلى ورقةٍ رابعة فيها ٥٠٢ حرفًا
            ‏معظمُها ترويسةٌ وتذييل. ذيلُ وثيقةٍ يُقرأ معًا أو لا يُقرأ. */}
        </div>{/* ‏نهاية الملحق */}

        {!sheetOnPage1 && signatureBar}

        <div className="break-inside-avoid">
        {/* Footer */}
        {/* ‏الفراغ هنا مقيسٌ لا مُقدَّر: كتلةُ الذيل كانت ٣٢مم والمتاحُ في ذيل الملحق
            ‏٢٨مم، ففاضت إلى صفحةٍ ثالثة تحمل جملةً وعلامةَ نهاية وترويسةً وتذييلًا.
            ‏أربعةُ ملّيمترات كلّفت ورقة. */}
        <div className="mt-3 flex items-end justify-between border-t border-border pt-2">
          <div className="text-[10px] leading-[1.35] text-muted-foreground">
            <p className="font-semibold text-gold-600">«{co.slogan_ar ?? "جودة نختبرها.. وثقة نبني عليها"}»</p>
            {co.report_footer_ar && <p className="mt-0.5">{co.report_footer_ar}</p>}
            {/* ‏سطرُ التحقّق موجَّهٌ لإنسان: كان يطبع الرابط الكامل بالرمز المبهم — أربعين
                ‏خانةً سداسية لا تُكتب بيد ولا تُقرأ بعين. المسح للكاميرا، والرقم لمن يكتب. */}
            {certToken ? (
              <p className="mt-0.5">
                للتحقّق من أصالة هذا التقرير: امسح الرمز، أو أدخل رقم الشهادة على{" "}
                <bdi dir="ltr" className="whitespace-nowrap font-mono">{verifyHomeLabel()}</bdi>
              </p>
            ) : (
              <p className="mt-1">يصبح هذا التقرير قابلًا للتحقق العام بعد إصدار شهادة الاعتماد.</p>
            )}
          </div>
        </div>

        {/* ‏نهاية صريحة — ISO 17025 §7.8.2.1(b). بلا علامةٍ لا يعرف مستلمُ ثلاثِ ورقاتٍ
            ‏أنّ رابعةً لم تُنزَع منها. */}
        <p className="mt-2 text-center text-[9px] tracking-[0.3em] text-muted-foreground">
          — نهاية التقرير · END OF REPORT —
        </p>
        </div>
      </PrintedDocument>
    </div>
  );
}

function Meta({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between border-b border-border/40 pb-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-navy">{value ?? "—"}</dd>
    </div>
  );
}

/** ‏خليّة في شريط البيانات الإدارية — تُحذف كلّها إن كان الحقل فارغًا. */
function IsoMeta({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex gap-1.5">
      <dt className="shrink-0 text-muted-foreground">{label}:</dt>
      <dd className="min-w-0 font-medium text-navy">{value}</dd>
    </div>
  );
}
