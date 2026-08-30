import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { sampleScanUrl, urlQrDataUrl, labelBarcodeDataUrl } from "@/lib/cert/qr";
import { PrintButton } from "@/components/reports/print-button";
import { Button } from "@/components/ui/button";
import { SAMPLE_TYPE_AR, type SampleType } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import {
  LABEL_PRESETS,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  findPreset,
  paginate,
  slotAt,
  type LabelPreset,
} from "@/lib/labels/presets";

export const metadata: Metadata = { title: "ملصقات العينات | جهود برو" };

/**
 * ‏سقف مُعلَن لا صامت: الاقتطاع بلا إشعار يُقرأ «طُبع كل شيء».
 * ٢٠٠ ملصق ≈ ١٠ ورقات، وهو أكثر مما يُطبع دفعةً واحدة في يوم عمل واقعي.
 */
const MAX_LABELS = 200;

type LabelData = {
  code: string;
  scanUrl: string;
  qr: string;
  barcode: string;
  typeAr: string;
  projectAr: string | null;
  depth: string | null;
  station: string | null;
  received: string;
};

export default async function SampleLabelsPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string; request?: string; project?: string; preset?: string; guides?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await getEmployeeContext();
  if (!ctx) redirect("/login");

  const preset = findPreset(sp.preset);
  const guides = sp.guides === "1";

  const supabase = await createClient();
  let query = supabase
    .from("samples")
    .select("id, code, sample_type, depth_from, depth_to, station, received_date, projects(name_ar), service_requests(projects(name_ar))")
    .is("deleted_at", null)
    .order("code");

  const ids = (sp.ids ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (ids.length) query = query.in("id", ids);
  else if (sp.request) query = query.eq("request_id", sp.request);
  else if (sp.project) query = query.eq("project_id", sp.project);
  else query = query.limit(0); // بلا اختيار لا تُطبع ورقة كاملة بالخطأ

  const { data: rows, error } = await query;
  // ‏خطأ مُبتلَع هنا يُصيّر «ورقة بلا ملصقات» فتُقرأ «لم تختر شيئًا» — وهو أسوأ من عطل ظاهر.
  if (error) throw new Error("تعذّر قراءة العينات المختارة — أعد تحميل الصفحة.");
  const selected = rows ?? [];
  const truncated = Math.max(0, selected.length - MAX_LABELS);
  const capped = selected.slice(0, MAX_LABELS);

  const labels: LabelData[] = await Promise.all(
    capped.map(async (s) => {
      const code = s.code ?? s.id;
      const scanUrl = sampleScanUrl(code);
      const [qr, barcode] = await Promise.all([
        // ١٩٢px على ملصق ١٦مم ≈ ٣٠٠dpi — أقلّ من ذلك يظهر الرمز مسنَّنًا فيرفضه الماسح.
        urlQrDataUrl(scanUrl, 192),
        labelBarcodeDataUrl(code),
      ]);
      return {
        code,
        scanUrl,
        qr,
        barcode,
        typeAr: SAMPLE_TYPE_AR[s.sample_type as SampleType] ?? s.sample_type,
        projectAr: s.projects?.name_ar ?? s.service_requests?.projects?.name_ar ?? null,
        depth:
          s.depth_from != null || s.depth_to != null
            ? `${s.depth_from ?? "—"} – ${s.depth_to ?? "—"} م`
            : null,
        station: s.station,
        received: formatDate(s.received_date),
      };
    }),
  );

  const sheets = paginate(labels, preset);
  const presetHref = (id: string) => {
    const params = new URLSearchParams();
    if (sp.ids) params.set("ids", sp.ids);
    if (sp.request) params.set("request", sp.request);
    if (sp.project) params.set("project", sp.project);
    params.set("preset", id);
    if (guides) params.set("guides", "1");
    return `/samples/labels?${params}`;
  };
  const guidesHref = () => {
    const params = new URLSearchParams();
    if (sp.ids) params.set("ids", sp.ids);
    if (sp.request) params.set("request", sp.request);
    if (sp.project) params.set("project", sp.project);
    params.set("preset", preset.id);
    if (!guides) params.set("guides", "1");
    return `/samples/labels?${params}`;
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <PrintStyles />

      <div className="w-full print:hidden">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="font-display text-xl font-bold text-navy">ملصقات العينات</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {labels.length} ملصق · {sheets.length} ورقة · {preset.nameAr}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button asChild variant="outline"><Link href={guidesHref()}>{guides ? "إخفاء خطوط القصّ" : "إظهار خطوط القصّ"}</Link></Button>
            {labels.length > 0 && <PrintButton />}
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {LABEL_PRESETS.map((p) => (
            <Link
              key={p.id}
              href={presetHref(p.id)}
              className={`rounded-lg px-3 py-1.5 text-sm transition ${
                p.id === preset.id ? "bg-navy text-white" : "bg-navy/5 text-navy hover:bg-navy/10"
              }`}
            >
              {p.nameAr}
            </Link>
          ))}
        </div>
        <p className="mb-4 text-xs leading-6 text-muted-foreground">{preset.descAr}</p>

        {/*
          ⚠️ لا اختبار آليّ يُثبت انطباق الملصق على القصّ المسبق — يحتاج ورقة واحدة على
          الطابعة الفعلية. قول ذلك صراحةً أرخص من ورقة لاصقة تالفة، وأصدق من صمت.
        */}
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-gold/40 bg-gold/5 p-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
          <p className="text-xs leading-6 text-navy/80">
            قبل أول ورقة لاصقة: اطبع بـ«إظهار خطوط القصّ» على ورقة عادية وضَعها فوق ورق
            الملصقات في الضوء. وفي نافذة الطباعة اختر <strong>A4</strong> ومقياس{" "}
            <strong>١٠٠٪</strong> (لا «ملاءمة الصفحة») وإلّا انزاح كل شيء بضعة مليمترات.
          </p>
        </div>

        {truncated > 0 && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p className="text-xs leading-6 text-amber-900">
              اختيارك {selected.length} عيّنة، وطُبع أول {MAX_LABELS} فقط. أُسقطت {truncated}{" "}
              عيّنة — اطبع الباقي في دفعة ثانية.
            </p>
          </div>
        )}

        {labels.length === 0 && (
          <div className="rounded-lg border border-border bg-card p-6 text-sm leading-7 text-muted-foreground">
            لم تُحدَّد أي عيّنة. اختر عيّنات من{" "}
            <Link href="/samples" className="text-navy underline hover:text-gold-600">صفحة العينات</Link>{" "}
            ثم اضغط «طباعة ملصقات».
          </div>
        )}
      </div>

      {/*
        ‏**ورقةٌ بيضاء لا تقول شيئًا.** شرحُ الحالة الفارغة يعيش داخل `print:hidden`،
        ‏فمن ضغط Ctrl+P هنا بلا اختيارٍ سابق أخرج ورقةً فارغة تمامًا ولا يعرف لماذا.
        ‏رُئي بالعين في تصيير الطباعة. فسطرٌ واحد يظهر في الطباعة وحدها.
      */}
      {labels.length === 0 && (
        <p className="hidden py-10 text-center text-sm text-muted-foreground print:block">
          لا ملصقات في هذه الورقة — اختر عيّنات من صفحة العينات ثم أعد الطباعة.
        </p>
      )}

      {/* ‏المعرّف على الحاوية مرّة واحدة: تكراره على كل ورقة يُنتج معرّفات مُكرَّرة في DOM. */}
      <div id="label-sheets" data-print-root className="flex flex-col items-center gap-5">
        {sheets.map((sheet, sheetIndex) => (
          <Sheet key={sheetIndex} preset={preset} labels={sheet} guides={guides} />
        ))}
      </div>
    </div>
  );
}

/**
 * ‏`@page` لا يقبل مُحدِّدًا، وglobals.css يفرض هوامش 16mm/12mm لكل طباعة. ورقة الملصقات
 * تحتاج الصفر: كل موضع محسوب من حافة الورقة بالمليمتر. هذا العنصر يأتي بعد التنسيق العام
 * في ترتيب المستند فيغلبه — وهو الطريق الوحيد لتخصيص `@page` لمسار واحد.
 */
function PrintStyles() {
  return (
    <style>{`
      @media print {
        @page { size: A4; margin: 0; }
        html, body { background: #fff !important; }
        #label-sheets, #label-sheets * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
      }
    `}</style>
  );
}

function Sheet({ preset, labels, guides }: { preset: LabelPreset; labels: LabelData[]; guides: boolean }) {
  return (
    <div
      data-sheet
      // ‏الإطار حدّ شاشة فقط — `print:outline-0` يمنع طباعة خطّ حول الورقة. لا يصحّ وضعه
      // في style السطري لأن السطري يغلب أي قاعدة طباعة.
      className="label-sheet relative shrink-0 overflow-hidden bg-white shadow-sm outline outline-1 outline-navy/10 print:shadow-none print:outline-0 [break-after:page] last:[break-after:auto]"
      style={{ width: `${PAGE_WIDTH_MM}mm`, height: `${PAGE_HEIGHT_MM}mm` }}
    >
      {labels.map((l, i) => {
        const s = slotAt(preset, i);
        return (
          <div
            key={l.code}
            style={{
              position: "absolute",
              top: `${s.top}mm`,
              left: `${s.left}mm`,
              width: `${s.width}mm`,
              height: `${s.height}mm`,
              // بدونه يزيد الإطار على المقاس فينزاح كل ما بعده.
              boxSizing: "border-box",
              padding: "2mm",
              border: guides ? "0.2mm dashed rgba(1,18,44,0.35)" : "none",
              overflow: "hidden",
            }}
          >
            <Label data={l} preset={preset} />
          </div>
        );
      })}
    </div>
  );
}

/**
 * محتوى الملصق الواحد.
 *
 * الترتيب هو ترتيب القراءة على الأرض: الرمز أوّلًا (يُمسح بلا قراءة)، ثم الكود بخطّ كبير
 * (يُقرأ حين يعجز الماسح)، ثم المشروع والعمق (يُميّزان كيسين متجاورين). كل ما عدا ذلك
 * صغير عمدًا — الملصق ليس تقريرًا.
 */
function Label({ data, preset }: { data: LabelData; preset: LabelPreset }) {
  const large = preset.labelHeight >= 60;
  const qrMm = large ? 28 : 17;
  const meta = [data.depth, data.station].filter(Boolean).join(" · ");

  return (
    <div style={{ position: "relative", display: "flex", gap: "1.6mm", height: "100%", direction: "rtl" }}>
      {/*
        دليل ثقب للبطاقة المربوطة. البطاقة بلا موضع ثقب مُعلَّم تُثقب فوق الطباعة أو عند
        الحافة فتتمزّق — والركن الأيسر العلويّ هو المساحة الوحيدة الخالية دائمًا هنا،
        لأن كل النصّ محاذًى إلى اليمين والرمز في أقصى اليمين.
      */}
      {preset.media === "plain" && (
        <span
          aria-hidden
          style={{
            position: "absolute",
            top: "2mm",
            left: "2mm",
            width: "4mm",
            height: "4mm",
            borderRadius: "50%",
            border: "0.25mm dashed rgba(1,18,44,0.4)",
          }}
        />
      )}

      {/* eslint-disable-next-line @next/next/no-img-element -- data: URL مولّد على الخادم */}
      <img
        src={data.qr}
        alt=""
        style={{ width: `${qrMm}mm`, height: `${qrMm}mm`, display: "block", flexShrink: 0 }}
      />

      {/*
        ‏كل شيء محاذًى إلى اليمين — أي مُلاصقًا للرمز. أول تصيير حاذى الكود إلى اليسار
        (لأن dir="ltr" على عنصر كتلة يعني text-align:start = يسار) بينما حاذى وصفَه إلى
        اليمين، فانفصل الكود عن بياناته إلى طرفَي الملصق. الاتجاه للأرقام، والمحاذاة
        للتخطيط — وهما إعدادان مستقلّان.
      */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          gap: "0.6mm",
          textAlign: "right",
          color: "#01122C",
          overflow: "hidden",
        }}
      >
        <div
          dir="ltr"
          style={{
            fontFamily: "ui-monospace, Menlo, Consolas, monospace",
            fontWeight: 700,
            fontSize: large ? "15pt" : "10.5pt",
            lineHeight: 1.05,
            letterSpacing: "-0.02em",
            textAlign: "right",
            whiteSpace: "nowrap",
          }}
        >
          {data.code}
        </div>

        <div style={{ fontSize: large ? "9pt" : "6.2pt", lineHeight: 1.4, minWidth: 0 }}>
          <div style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {data.typeAr}
            {meta && (
              <span dir="ltr" style={{ fontWeight: 400, opacity: 0.75 }}>{"  "}{meta}</span>
            )}
          </div>
          {data.projectAr && (
            <div style={{ opacity: 0.75, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {data.projectAr}
            </div>
          )}
        </div>

        {/* يدفع الشريط إلى أسفل الملصق مهما قصُر النصّ فوقه. */}
        <div style={{ flex: 1, minHeight: 0 }} />

        {/*
          الشريط سطرٌ كامل العرض لا مجاورًا للتاريخ: أول تصيير وضعهما جنبًا إلى جنب
          بـnowrap فتجاوز مجموعهما العرض، فقصّ `overflow:hidden` أول التاريخ.
          والتمدّد الأفقي وحده لا يُفسد Code-128 — الماسح يقرأ نسب العروض لا قيمها.
        */}
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL مولّد على الخادم */}
        <img
          src={data.barcode}
          alt=""
          style={{ width: "100%", height: large ? "6.5mm" : "4.2mm", display: "block" }}
        />
        <div
          style={{
            fontSize: large ? "6.5pt" : "5pt",
            opacity: 0.6,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {large ? "شركة جهود برو · " : ""}
          <span dir="ltr">{data.received}</span>
        </div>
      </div>
    </div>
  );
}
