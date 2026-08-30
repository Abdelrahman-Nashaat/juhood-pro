import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import { TIER_B_LABEL_AR } from "@/lib/tests/trust";
import { SAMPLE_TYPE_AR, type SampleType, type CompanySettings } from "@/lib/types";
import type { SptIntervalResult } from "@/lib/tests/spt";
import { PrintButton } from "@/components/reports/print-button";
import { PaperClamp } from "@/components/company/letterhead";

import { pageTitle } from "@/lib/seo/page-title";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("boreholes").select("code").eq("id", id).maybeSingle();
  return { title: pageTitle("سجلّ الجسّة", data?.code) };
}

/** لون تخطيطي لكل مجموعة USCS — تمييز بصري على السجلّ، لا تصنيف. */
const USCS_FILL: Record<string, string> = {
  G: "#c9a24b", // حصى
  S: "#e3c77f", // رمل
  M: "#9db4c0", // غرين
  C: "#7d8f7a", // طين
  O: "#6b5b4a", // عضوي
  P: "#4a4a4a", // خث
};
function fillFor(uscs: string | null): string {
  const c = (uscs ?? "").trim().charAt(0).toUpperCase();
  return USCS_FILL[c] ?? "#b9c0cc";
}

type Stratum = {
  id: string; depth_from: number; depth_to: number;
  description_ar: string; uscs: string | null; consistency: string | null;
  color: string | null; moisture: string | null;
};

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt className="shrink-0 text-muted-foreground">{label}:</dt>
      <dd className="font-medium text-navy">{value ?? "—"}</dd>
    </div>
  );
}

export default async function BoringLogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: borehole } = await supabase
    .from("boreholes")
    .select("*, projects(name_ar, code, location, city, clients(name_ar))")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!borehole) notFound();

  const [{ data: company }, { data: strataRows }, { data: samples }, { data: sptTest }] = await Promise.all([
    supabase.from("company_settings").select("*").maybeSingle(),
    supabase.from("borehole_strata").select("*").eq("borehole_id", id).is("deleted_at", null).order("depth_from"),
    supabase.from("samples").select("id, code, sample_type, depth_from, depth_to").eq("borehole_id", id).is("deleted_at", null).order("depth_from"),
    supabase.from("tests").select("id, status, standard, computed, performed_date")
      .eq("borehole_id", id).eq("test_key", "spt").is("deleted_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const co = (company ?? {}) as Partial<CompanySettings>;
  const project = (borehole as typeof borehole & {
    projects: { name_ar: string; code: string | null; location: string | null; city: string | null; clients: { name_ar: string } | null } | null;
  }).projects;
  const strata = (strataRows ?? []) as Stratum[];
  const spt = ((sptTest?.computed as { intervals?: SptIntervalResult[] } | null)?.intervals ?? []) as SptIntervalResult[];

  // مقياس العمق: أعمق ما هو مسجَّل فعلًا، لا العمق المُعلن فقط — حتى لا تُقتطع طبقة من الرسم.
  const deepest = Math.max(
    borehole.total_depth ?? 0,
    ...strata.map((s) => s.depth_to),
    ...spt.map((r) => r.depth_to_m),
    ...(samples ?? []).map((s) => s.depth_to ?? 0),
    1,
  );
  /**
   * ارتفاع عمود الرسم (px). كان ٦٢٠ ثابتًا فيخرج السجلّ ١٢٢٦ بكسل — أطول من A4 المتاحة
   * (≈١٠٤٦) بقليل، فتهبط التواقيع وحدها إلى صفحة ثانية. ٤٥٠ تُبقي جسّة عادية في صفحة واحدة،
   * و٣٠ بكسل/متر حدٌّ أدنى للوضوح: الجسّات العميقة تمتدّ لصفحة ثانية **عن قصد**، كما تفعل
   * سجلّات الجسّات المعيارية، بدل أن تُضغط حتى تتراكب أوصاف الطبقات.
   */
  const COL_H = Math.max(450, Math.round(deepest * 30));
  const yOf = (d: number) => (d / deepest) * COL_H;
  const ticks = Array.from({ length: Math.floor(deepest) + 1 }, (_, i) => i).filter((i) => i % Math.max(1, Math.ceil(deepest / 20)) === 0);
  const wt = borehole.water_table_depth;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link href={`/boreholes/${id}`} className="-my-1.5 inline-flex items-center gap-1.5 py-1.5 text-sm text-navy hover:text-gold-600">
          <ArrowRight className="h-4 w-4" /> رجوع للجسّة
        </Link>
        <PrintButton />
      </div>

      <div id="borehole-log" data-print-root className="mx-auto max-w-[820px] rounded-lg border border-border bg-white p-8 shadow-sm print:border-0 print:shadow-none">
        <PaperClamp id="borehole-log" />
        {/* الترويسة */}
        <div className="flex items-center justify-between border-b-2 border-navy pb-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={co.logo_url ?? "/logo.png"} alt="جهود برو" className="h-12 w-12 rounded-lg object-cover" />
            {/* ‏قرار مكتوب لا إغفال: **لا ختم على سجلّ الجسّة**. السجلّ وثيقة عمل ميدانية
                ‏لا تحمل اعتمادًا ولا حالةً معتمدة تُقاس عليها — والختم اعتماد، لا ترويسة. */}
            <div>
              <p className="font-display text-lg font-bold text-navy">{co.name_ar ?? "شركة جهود برو المحدودة"}</p>
              <p className="text-xs text-muted-foreground" dir="ltr">{co.name_en ?? "Juhood Pro Co. Ltd"}</p>
            </div>
          </div>
          <div className="text-end text-[11px] text-muted-foreground">
            {co.phone && <p dir="ltr">{co.phone}</p>}
            {co.website && <p dir="ltr">{co.website}</p>}
            <p>{co.address ?? "الدمام، السعودية"}</p>
          </div>
        </div>

        <div className="mt-5 text-center">
          <h1 className="font-display text-xl font-bold text-navy">سجلّ الجسّة — {borehole.code}</h1>
          <p className="text-xs text-muted-foreground" dir="ltr">BORING LOG · SPT per ASTM D1586</p>
          {sptTest && sptTest.status !== "approved" && (
            <p className="mt-1 text-xs font-semibold text-orange-600">مسودة — قراءات الاختراق غير معتمدة بعد</p>
          )}
        </div>

        {/* بيانات الجسّة */}
        <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-1.5 text-[12px] sm:grid-cols-3">
          <Meta label="المشروع" value={project?.name_ar} />
          <Meta label="العميل" value={project?.clients?.name_ar} />
          <Meta label="الموقع" value={borehole.location ?? project?.location ?? project?.city} />
          <Meta label="تاريخ الحفر" value={borehole.drilled_date ? formatDate(borehole.drilled_date) : null} />
          <Meta label="طريقة الحفر" value={borehole.drilling_method} />
          <Meta label="العمق الكلي" value={borehole.total_depth != null ? `${borehole.total_depth} م` : null} />
          <Meta label="منسوب سطح الأرض" value={borehole.ground_elevation != null ? `${borehole.ground_elevation} م` : null} />
          <Meta label="منسوب المياه الجوفية" value={wt != null ? `${wt} م` : "لم يُرصد"} />
          <Meta label="الإحداثيات" value={borehole.latitude != null && borehole.longitude != null ? <span dir="ltr">{borehole.latitude}, {borehole.longitude}</span> : null} />
        </dl>

        {/* السجلّ المتدرّج بالعمق */}
        {/*
          ‏أعمدة السجلّ ثابتة العرض (52+54+120+150 = 376px) لأنّه **وثيقة مطبوعة بمقاس
          ‏A4** لا جدول شاشة — وتقليصها على الهاتف يفسد مقياس العمق. فالعلاج تمريرٌ داخل
          ‏إطارها لا دفعٌ للصفحة: قِيس على الإنتاج فيضٌ ٩٢px وقع فيه عمود «الاختراق القياسي N»
          ‏خلف حافة الشاشة، و`body {overflow-x:hidden}` يجعله غير قابل للوصول أصلًا. و`print:overflow-visible`
          ‏لئلا يقصّ الإطار المحتوى عند الطباعة.
        */}
        <div className="mt-6 overflow-x-auto print:overflow-visible">
        <div className="min-w-[560px] border border-navy/30">
          <div className="grid grid-cols-[52px_54px_1fr_120px_150px] border-b border-navy/30 bg-navy text-[11px] font-semibold text-gold">
            <div className="border-e border-white/20 p-1.5 text-center">العمق (م)</div>
            <div className="border-e border-white/20 p-1.5 text-center">المقطع</div>
            <div className="border-e border-white/20 p-1.5 text-center">وصف الطبقة</div>
            <div className="border-e border-white/20 p-1.5 text-center">العيّنات</div>
            <div className="p-1.5 text-center">الاختراق القياسي N</div>
          </div>

          <div className="relative grid grid-cols-[52px_54px_1fr_120px_150px]" style={{ height: COL_H }}>
            {/* عمود مقياس العمق */}
            <div className="relative border-e border-navy/30">
              {ticks.map((t) => (
                <div key={t} className="absolute inset-x-0 flex items-start justify-center" style={{ top: yOf(t) }}>
                  <span className="-mt-1.5 bg-white px-1 text-[10px] text-muted-foreground" dir="ltr">{t}</span>
                </div>
              ))}
            </div>

            {/* عمود الرسم التخطيطي */}
            <div className="relative border-e border-navy/30">
              {strata.map((s) => (
                <div
                  key={s.id}
                  className="absolute inset-x-0 border-b border-navy/40"
                  style={{ top: yOf(s.depth_from), height: Math.max(2, yOf(s.depth_to) - yOf(s.depth_from)), background: fillFor(s.uscs) }}
                  title={s.description_ar}
                />
              ))}
              {wt != null && wt <= deepest && (
                <div className="absolute inset-x-0 z-10 border-t-2 border-dashed border-blue-600" style={{ top: yOf(wt) }}>
                  <span className="absolute -top-2 start-0 text-[9px] text-blue-700">▽</span>
                </div>
              )}
            </div>

            {/* أوصاف الطبقات */}
            <div className="relative border-e border-navy/30">
              {strata.length === 0 && (
                <p className="p-3 text-[11px] text-muted-foreground">لم تُسجَّل طبقات لهذه الجسّة.</p>
              )}
              {strata.map((s) => (
                <div
                  key={s.id}
                  className="absolute inset-x-0 overflow-hidden border-b border-navy/20 px-2 py-1"
                  style={{ top: yOf(s.depth_from), height: Math.max(14, yOf(s.depth_to) - yOf(s.depth_from)) }}
                >
                  <p className="text-[11px] leading-snug text-navy">
                    {/*
                      رمز USCS لاتيني داخل فقرة عربية. الفاصل مسافة نصّية لا هامشًا منطقيًّا:
                      `me-*` تُحلّ باتجاه العنصر **نفسه**، وdir="ltr" عليه كان يجعلها يمينًا في
                      فقرة RTL — أي فراغًا عند حافة العمود والتصاقًا بالوصف: «GPردم حصوي».
                      و<bdi> يعزل الرمز فلا تُعاد ترتيب المحايدات حوله.
                    */}
                    {s.uscs && <><bdi className="font-mono font-bold">{s.uscs}</bdi>{" "}</>}
                    {s.description_ar}
                  </p>
                  {(s.consistency || s.color || s.moisture) && (
                    <p className="text-[10px] text-muted-foreground">
                      {[s.consistency, s.color, s.moisture].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* العيّنات عند أعماقها */}
            <div className="relative border-e border-navy/30">
              {/*
                ‏عمودٌ بعنوانٍ وبلا محتوًى يقرأه القارئ نقصًا لا غيابًا — رُئي بالعين في
                ‏سجلّ BH-01 المطبوع: خانةُ «العيّنات» بيضاءُ على طول الجسّة. فيُقال الغياب
                ‏كما يقوله عمودُ SPT المجاور بالضبط، لا يُترك بياضًا.
              */}
              {(samples ?? []).length === 0 && (
                <p className="p-3 text-[11px] text-muted-foreground">لا عيّنات محفوظة لهذه الجسّة.</p>
              )}
              {(samples ?? []).map((s) => {
                const top = yOf(s.depth_from ?? 0);
                const h = s.depth_to != null && s.depth_from != null ? Math.max(12, yOf(s.depth_to) - yOf(s.depth_from)) : 14;
                return (
                  <div key={s.id} className="absolute inset-x-1 rounded-sm border border-navy/40 bg-navy/5 px-1" style={{ top, height: h }}>
                    <p className="truncate font-mono text-[9px] text-navy" dir="ltr">{s.code}</p>
                    <p className="truncate text-[9px] text-muted-foreground">{SAMPLE_TYPE_AR[s.sample_type as SampleType]}</p>
                  </div>
                );
              })}
            </div>

            {/* قراءات SPT عند أعماقها */}
            <div className="relative">
              {spt.length === 0 && <p className="p-3 text-[11px] text-muted-foreground">لا توجد قراءات SPT.</p>}
              {spt.map((r, i) => (
                <div
                  key={i}
                  className="absolute inset-x-1 flex items-center gap-1.5 border-b border-navy/15"
                  style={{ top: yOf(r.depth_from_m), height: Math.max(14, yOf(r.depth_to_m) - yOf(r.depth_from_m)) }}
                >
                  <span className={`font-mono text-[11px] font-bold ${r.refusal ? "text-red-700" : "text-navy"}`} dir="ltr">{r.n_display}</span>
                  {r.n60 != null && <span className="font-mono text-[9px] text-muted-foreground" dir="ltr">N₆₀ {r.n60}</span>}
                  {r.consistency_ar && <span className="truncate text-[9px] text-muted-foreground">{r.consistency_ar}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
        </div>

        {/* مفتاح الرموز + الأساس المرجعي — كتلة واحدة لا تنقسم بين صفحتين عند الجسّات العميقة،
            حتى لا تصل التواقيع بلا الأساس المرجعي الذي تُوقَّع عليه. */}
        <div className="break-inside-avoid">
        <div className="mt-4 flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
          {Object.entries({ G: "حصى", S: "رمل", M: "غرين", C: "طين", O: "عضوية", P: "خث" }).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-1">
              <span className="inline-block h-3 w-4 border border-navy/30" style={{ background: USCS_FILL[k] }} />
              {v} ({k})
            </span>
          ))}
          <span className="inline-flex items-center gap-1"><span className="inline-block h-0 w-4 border-t-2 border-dashed border-blue-600" /> منسوب المياه</span>
        </div>

        <div className="mt-4 rounded-md border border-border bg-muted/40 p-3 text-[10px] leading-relaxed text-muted-foreground">
          <p>
            <b className="text-navy">الأساس المرجعي:</b> قيمة N هي مجموع ضربات الزيادتين الثانية والثالثة من دقّ ٤٥٠ مم
            على ثلاث زيادات ١٥٠ مم (الزيادة الأولى دقّة استقرار) وفق <span dir="ltr">ASTM D1586</span>. الفترات المُبلَّغة
            بصيغة «ضربات/مم» بلغت حدّ الرفض ولا تُعرَّف لها N.
          </p>
          {spt.some((r) => r.n60 != null) && (
            <p className="mt-1">
              <b className="text-navy">N₆₀:</b> قيمة مصحّحة للطاقة وطول القضبان وقطر الجسّة والبطانة — {TIER_B_LABEL_AR}؛
              ليست جزءًا من <span dir="ltr">ASTM D1586</span> ولا تدخل أي شهادة.
            </p>
          )}
          {sptTest?.performed_date && <p className="mt-1">تاريخ تنفيذ الاختراق: {formatDate(sptTest.performed_date)}</p>}
        </div>

        {borehole.notes && (
          <div className="mt-3 text-[11px]">
            <b className="text-navy">ملاحظات:</b> <span className="whitespace-pre-wrap text-muted-foreground">{borehole.notes}</span>
          </div>
        )}

        <div className="mt-8 grid grid-cols-3 gap-6 text-[11px]">
          {["الفني المنفّذ", "المهندس المشرف", "مدير الجودة"].map((t) => (
            <div key={t} className="border-t border-navy/40 pt-1.5 text-center text-muted-foreground">{t}</div>
          ))}
        </div>
        </div>
      </div>
    </div>
  );
}
