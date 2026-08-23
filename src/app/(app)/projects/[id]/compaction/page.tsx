import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PrintedDocument } from "@/components/company/letterhead";
import { PrintButton } from "@/components/reports/print-button";
import { DecisionRuleNote, AccreditationBlock } from "@/components/company/document-endorsements";
import { accreditationClaim } from "@/lib/company/accreditation";
import { runTestCalc } from "@/lib/tests/run";
import { formatDate } from "@/lib/utils";
import { pageTitle } from "@/lib/seo/page-title";
import type { CompanySettings } from "@/lib/types";
import type { FieldDensityPointResult } from "@/lib/tests/field_density";
import { CompactionRange } from "./range-form";

/**
 * ‏سجلّ الدكّ المجمَّع لمشروع — كل نقطة فحصٍ في المدّة، في وثيقة واحدة.
 *
 * ‏**لماذا وُجد:** `SAES-A-114 §5.2.1` (إصدار 28/4/2004) يوجب على المقاول أن يقدّم
 * «Bi-weekly reports including all test logs and comments. These reports include
 * ‏density and moisture content test logs indicating location by coordinates and
 * ‏elevation»، ثم «A complete record of all test logs and comments, compiled at
 * ‏earthwork completion, for permanent project records».
 *
 * ‏وحتى اليوم كان المختبر يُخرج **كشفًا لكل ثلاث نقاط**، ويجمعها من يريد التقرير
 * ‏الدوريّ يدويًّا في إكسل — وهي بالضبط الخطوة التي يقع فيها خطأ النقل الذي وقع في
 * ‏ورقة الكحيلي. فالتجميع هنا يُبنى من نفس المصدر الذي بُني منه كل كشف.
 *
 * ‏**وكل رقم يُعاد حسابه** من `raw_inputs` عبر `runTestCalc` — لا يُقرأ من نتيجةٍ
 * ‏مخزَّنة. هذا مسار السلامة الوحيد في المشروع: وثيقةٌ مجمَّعة تعرض أرقامًا لم تُشتقّ
 * ‏من مُدخلاتها تصير مكانًا ثانيًا يمكن أن ينحرف.
 *
 * ⚠️ ‏وهو **سجلٌّ داخليّ للمشروع لا شهادة**: لا يحمل رمز تحقّق ولا يُقدَّم كوثيقة
 * ‏معتمدة. الاعتماد يبقى على مستوى الفحص وشهادته.
 */

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("name_ar, code").eq("id", id).maybeSingle();
  return { title: pageTitle("سجلّ الدكّ المجمَّع", data?.name_ar ?? null, data?.code ?? null, null) };
}

type Row = {
  testId: string;
  date: string | null;
  sampleCode: string | null;
  point: FieldDensityPointResult;
  requiredRc: number | null;
  mdd: number | null;
  tol: number | null;
};

export default async function CompactionSummaryPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: project } = await supabase
    .from("projects")
    .select("id, name_ar, code, location, contractor, consultant, client_id")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project) notFound();

  const [{ data: company }, { data: client }, { data: scopeRows }] = await Promise.all([
    supabase.from("company_settings").select("*").maybeSingle(),
    project.client_id ? supabase.from("clients").select("name_ar").eq("id", project.client_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("accredited_scope").select("test_key, standard, valid_from, valid_to"),
  ]);
  const co = (company ?? {}) as Partial<CompanySettings>;

  // ‏الفحص يرتبط بالمشروع عبر عيّنته أو عبر طلبه — والمساران واردان في البيانات الحيّة،
  // ‏فالاكتفاء بأحدهما يُسقط فحوصًا صامتًا ويُنتج سجلًّا ناقصًا يبدو كاملًا.
  const [{ data: sampleRows }, { data: requestRows }] = await Promise.all([
    supabase.from("samples").select("id, code").eq("project_id", id).is("deleted_at", null),
    supabase.from("service_requests").select("id").eq("project_id", id).is("deleted_at", null),
  ]);
  const sampleIds = (sampleRows ?? []).map((s) => s.id);
  const requestIds = (requestRows ?? []).map((r) => r.id);
  const sampleCodeById = new Map((sampleRows ?? []).map((s) => [s.id, s.code as string | null]));

  let query = supabase
    .from("tests")
    .select("id, sample_id, performed_date, raw_inputs, status")
    .eq("test_key", "field_density")
    .is("deleted_at", null)
    .order("performed_date", { ascending: true });

  const ors: string[] = [];
  if (sampleIds.length) ors.push(`sample_id.in.(${sampleIds.join(",")})`);
  if (requestIds.length) ors.push(`request_id.in.(${requestIds.join(",")})`);
  query = ors.length ? query.or(ors.join(",")) : query.eq("id", "00000000-0000-0000-0000-000000000000");

  if (sp.from) query = query.gte("performed_date", sp.from);
  if (sp.to) query = query.lte("performed_date", sp.to);

  const { data: tests, error } = await query;

  const rows: Row[] = [];
  for (const t of tests ?? []) {
    const run = runTestCalc("field_density", t.raw_inputs);
    if (!run.ok) continue;
    const s = run.result.summary as {
      points?: FieldDensityPointResult[]; required_rc?: number | null;
      moisture_tolerance?: number | null; mdd_ref?: number | null;
    };
    for (const point of s.points ?? []) {
      rows.push({
        testId: t.id,
        date: t.performed_date as string | null,
        sampleCode: sampleCodeById.get(t.sample_id as string) ?? null,
        point,
        requiredRc: s.required_rc ?? null,
        mdd: s.mdd_ref ?? null,
        tol: s.moisture_tolerance ?? null,
      });
    }
  }

  const failed = rows.filter((r) => r.point.passed === false).length;
  const judged = rows.filter((r) => r.point.passed != null).length;
  const anyCoords = rows.some((r) => r.point.easting != null || r.point.northing != null || r.point.elevation_m != null);
  const anyTol = rows.some((r) => r.tol != null);
  const dates = rows.map((r) => r.date).filter(Boolean) as string[];

  const claim = accreditationClaim(
    co,
    scopeRows ?? [],
    (tests ?? []).map((t) => ({ testKey: "field_density", atDate: t.performed_date as string | null })),
    dates.length ? dates[dates.length - 1] : null,
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/projects/${id}`} className="-my-1.5 inline-flex items-center gap-1.5 py-1.5 text-sm text-navy hover:text-gold-600">
          <ArrowRight className="h-4 w-4" /> رجوع للمشروع
        </Link>
        <PrintButton />
      </div>

      <div className="print:hidden">
        <CompactionRange projectId={id} from={sp.from ?? ""} to={sp.to ?? ""} />
      </div>

      <PrintedDocument id="compaction-summary" company={co} endorsed={false} docRef={project.code ?? null}>
        <div className="mt-3 text-center">
          <h1 className="font-display text-lg font-bold text-navy">سجلّ اختبارات الدكّ المجمَّع</h1>
          <p className="text-[11px] font-semibold text-gold-600" dir="ltr">COMPACTION TEST LOG — COMPILED RECORD</p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            سجلٌّ داخليّ للمشروع — لا يُغني عن كشف الفحص المفرد ولا عن شهادته.
          </p>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1.5 text-xs">
          <Meta label="المشروع" value={project.name_ar} />
          <Meta label="رقم المشروع" value={project.code} />
          <Meta label="العميل" value={(client as { name_ar?: string } | null)?.name_ar ?? null} />
          <Meta label="الموقع" value={project.location} />
          <Meta label="المقاول" value={project.contractor} />
          <Meta label="الاستشاري" value={project.consultant} />
          <Meta
            label="المدّة"
            value={dates.length ? `${formatDate(dates[0])} — ${formatDate(dates[dates.length - 1])}` : null}
          />
          <Meta label="عدد نقاط الفحص" value={String(rows.length)} />
        </dl>

        {error ? (
          /* ‏قائمةٌ فارغة تُقرأ «لا فحوص» — جوابٌ واثقٌ خاطئ. الخطأ يُقال. */
          <p className="mt-6 rounded border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            تعذّرت قراءة الفحوص. لم يُعرض السجلّ لئلّا يُقرأ الفراغ على أنه «لا فحوص».
          </p>
        ) : rows.length === 0 ? (
          <p className="mt-6 rounded bg-muted p-3 text-center text-sm text-muted-foreground">
            لا توجد فحوص كثافة حقلية لهذا المشروع{sp.from || sp.to ? " في المدّة المحدّدة" : ""}.
          </p>
        ) : (
          <>
            <table className="mt-4 w-full border-collapse text-[10px]">
              <thead>
                <tr className="bg-navy text-white">
                  <Th>التاريخ</Th>
                  <Th>العيّنة</Th>
                  <Th>النقطة</Th>
                  <Th>الطبقة</Th>
                  <Th>المادة</Th>
                  {anyCoords && (<><Th>E</Th><Th>N</Th><Th>المنسوب</Th></>)}
                  <Th>ρd</Th>
                  <Th>MDD</Th>
                  <Th>RC%</Th>
                  <Th>الحدّ</Th>
                  <Th>w%</Th>
                  {anyTol && <Th>Δw</Th>}
                  <Th>الحكم</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.testId}-${i}`} className="border-b border-border/60">
                    <Td>{r.date ? formatDate(r.date) : "—"}</Td>
                    <Td mono>{r.sampleCode ?? "—"}</Td>
                    <Td mono>{r.point.point_no}</Td>
                    <Td>{r.point.layer_no ?? "—"}</Td>
                    <Td>{r.point.material ?? "—"}</Td>
                    {anyCoords && (
                      <>
                        <Td mono>{fmt(r.point.easting)}</Td>
                        <Td mono>{fmt(r.point.northing)}</Td>
                        <Td mono>{fmt(r.point.elevation_m)}</Td>
                      </>
                    )}
                    <Td mono>{fmt(r.point.dry_density)}</Td>
                    <Td mono>{fmt(r.mdd)}</Td>
                    <Td mono>{fmt(r.point.rc)}</Td>
                    <Td mono>{r.requiredRc == null ? "—" : `≥${r.requiredRc}`}</Td>
                    <Td mono>{fmt(r.point.w_percent)}</Td>
                    {anyTol && <Td mono>{r.point.w_dev == null ? "—" : `${r.point.w_dev > 0 ? "+" : ""}${r.point.w_dev}`}</Td>}
                    <td className={`border border-border px-1 py-1 text-center font-bold ${r.point.passed == null ? "text-muted-foreground" : r.point.passed ? "text-green-700" : "text-red-700"}`}>
                      {r.point.passed == null ? "—" : r.point.passed ? "✓" : "✗"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 flex flex-wrap gap-4 rounded border border-border bg-muted/40 px-3 py-2 text-xs">
              <span>نقاط محكومة: <span className="font-bold text-navy">{judged}</span></span>
              <span>مطابقة: <span className="font-bold text-green-700">{judged - failed}</span></span>
              <span>غير مطابقة: <span className={`font-bold ${failed ? "text-red-700" : "text-navy"}`}>{failed}</span></span>
              {rows.length !== judged && (
                <span className="text-muted-foreground">
                  و{rows.length - judged} نقطة بلا حكم (لم تُذكر لها مواصفة أو نقص مُدخَل) — وهي معروضة ولم تُحذف.
                </span>
              )}
            </div>

            {judged > 0 && <DecisionRuleNote />}
            <AccreditationBlock claim={claim} />
          </>
        )}

        <p className="mt-6 text-center text-[10px] tracking-[0.3em] text-muted-foreground">
          — نهاية السجلّ · END OF LOG —
        </p>
      </PrintedDocument>
    </div>
  );
}

function fmt(v: number | null | undefined): string {
  return v == null ? "—" : String(v);
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="border border-navy/40 px-1 py-1 text-center font-semibold">{children}</th>;
}

function Td({ children, mono }: { children: React.ReactNode; mono?: boolean }) {
  return <td className={`border border-border px-1 py-1 text-center ${mono ? "font-mono" : ""}`} dir={mono ? "ltr" : undefined}>{children}</td>;
}

function Meta({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between border-b border-border/40 pb-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-navy">{value ?? "—"}</dd>
    </div>
  );
}
