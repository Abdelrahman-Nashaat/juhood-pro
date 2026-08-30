import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Info, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { printedVerifyUrl, urlQrDataUrl } from "@/lib/cert/qr";
import { PrintButton } from "@/components/reports/print-button";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";
import { pageTitle } from "@/lib/seo/page-title";
import {
  LABEL_PRESETS,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  findPreset,
  paginate,
  slotAt,
  type LabelPreset,
} from "@/lib/labels/presets";

export const metadata: Metadata = { title: pageTitle("ملصقات «معتمد»") };
export const dynamic = "force-dynamic";

/**
 * ‏ملصق «معتمد» — الطلب الحرفيّ الذي وصل من م. حمزة (٢٠٢٦-٠٦-٢٣):
 * ‏«تُدخل بيانات العميل ⇐ **تطبع ختمًا/ملصقًا** فيه باركود، كالختم الرسميّ، مكتوبٌ عليه
 * ‏**معتمد**، تلصقه على المعاملة أو التقرير. ومن يمسح الباركود يرى بيانات العميل، وأنها
 * ‏معتمدة وصحيحة، وأنها تخصّ جهود برو».
 *
 * ‏الشقّ الثاني وحده كان مبنيًّا: `/verify` تُظهر ذلك كلّه عند المسح. أمّا **الملصق نفسه**
 * ‏— الشيء المادّيّ الذي يُلصَق — فلم يكن له سطح في النظام. والشهادة تُطبع صفحةً كاملة،
 * ‏وصفحةٌ كاملة لا تُلصَق على معاملة.
 *
 * ‏ويُشفَّر في الرمز `verify_token` لا رقم الشهادة: الرقم متسلسل يُخمَّن، والرمز وحده يفتح
 * ‏السجلّ كاملًا — انظر `printedVerifyUrl`، وهي ترمي إن مُرِّر لها رقمٌ متسلسل.
 */
const MAX_LABELS = 200;

type CertLabel = {
  id: string;
  /** ‏قد يكون فارغًا في المخطَّط — فيسقط سطرُه ولا يُختلق له رقم. الرمز يعمل بدونه. */
  certNumber: string | null;
  qr: string;
  subjectSerial: string | null;
  clientName: string | null;
  issued: string;
};

export default async function CertificateLabelsPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string; preset?: string; guides?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await getEmployeeContext();
  if (!ctx) redirect("/login");

  const preset = findPreset(sp.preset);
  const guides = sp.guides === "1";
  const ids = (sp.ids ?? "").split(",").map((s) => s.trim()).filter(Boolean);

  const supabase = await createClient();
  let query = supabase
    .from("certificates")
    .select("id, cert_number, verify_token, subject_serial, issued_at, clients(name_ar)")
    .is("deleted_at", null)
    /* ‏الملغاة والمستبدَلة لا تُطبع ملصق «معتمد» أبدًا: ملصقٌ يقول «معتمد» فوق شهادة ملغاة
       ‏هو بعينه ما بُني نظام التحقّق كلّه ليمنعه. */
    .eq("status", "valid")
    .order("issued_at", { ascending: false });

  if (ids.length) query = query.in("id", ids);
  else query = query.limit(0); // ‏بلا اختيار لا تُستهلك ورقة لاصقة كاملة بالخطأ

  const { data: rows, error } = await query;
  // ‏خطأ مُبتلَع هنا يُصيّر «ورقة بلا ملصقات» فتُقرأ «لم تختر شيئًا» — أسوأ من عطل ظاهر.
  if (error) throw new Error("تعذّر قراءة الشهادات المختارة — أعد تحميل الصفحة.");
  const selected = rows ?? [];
  const truncated = Math.max(0, selected.length - MAX_LABELS);
  const capped = selected.slice(0, MAX_LABELS);

  const labels: CertLabel[] = await Promise.all(
    capped.map(async (c) => ({
      id: c.id,
      certNumber: c.cert_number,
      // ١٩٢px على ملصق ≈١٦مم يقارب ٣٠٠dpi — أقلّ من ذلك يُسنَّن الرمز فيرفضه الماسح.
      qr: await urlQrDataUrl(printedVerifyUrl(c.verify_token), 192),
      subjectSerial: c.subject_serial,
      clientName: (c.clients as { name_ar?: string } | null)?.name_ar ?? null,
      issued: formatDate(c.issued_at),
    })),
  );

  const sheets = paginate(labels, preset);
  const href = (over: Record<string, string | null>) => {
    const params = new URLSearchParams();
    if (sp.ids) params.set("ids", sp.ids);
    params.set("preset", preset.id);
    if (guides) params.set("guides", "1");
    for (const [k, v] of Object.entries(over)) {
      if (v === null) params.delete(k);
      else params.set(k, v);
    }
    return `/certificates/labels?${params}`;
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <PrintStyles />

      <div className="w-full print:hidden">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="font-display text-xl font-bold text-navy">ملصقات «معتمد»</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {labels.length} ملصق · {sheets.length} ورقة · {preset.nameAr}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button asChild variant="outline">
              <Link href={href({ guides: guides ? null : "1" })}>
                {guides ? "إخفاء خطوط القصّ" : "إظهار خطوط القصّ"}
              </Link>
            </Button>
            {labels.length > 0 && <PrintButton />}
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {LABEL_PRESETS.map((p) => (
            <Link
              key={p.id}
              href={href({ preset: p.id })}
              className={`rounded-lg px-3 py-1.5 text-sm transition ${
                p.id === preset.id ? "bg-navy text-white" : "bg-navy/5 text-navy hover:bg-navy/10"
              }`}
            >
              {p.nameAr}
            </Link>
          ))}
        </div>
        <p className="mb-4 text-xs leading-6 text-muted-foreground">{preset.descAr}</p>

        <div className="mb-4 flex items-start gap-3 rounded-lg border border-gold/40 bg-gold/5 p-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
          <p className="text-xs leading-6 text-navy/80">
            يُلصَق على المعاملة أو على التقرير المسلَّم. ومن يمسح الرمز يرى الشهادة كاملة —
            العميل والمشروع والنتائج وحالة الاعتماد. وفي نافذة الطباعة اختر <strong>A4</strong>{" "}
            ومقياس <strong>١٠٠٪</strong> (لا «ملاءمة الصفحة») وإلّا انزاح كل شيء بضعة مليمترات.
          </p>
        </div>

        {truncated > 0 && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p className="text-xs leading-6 text-amber-900">
              اختيارك {selected.length} شهادة، وطُبع أول {MAX_LABELS} فقط. أُسقطت {truncated} —
              اطبع الباقي في دفعة ثانية.
            </p>
          </div>
        )}

        {labels.length === 0 && (
          <div className="rounded-lg border border-border bg-card p-6 text-sm leading-7 text-muted-foreground">
            لم تُحدَّد أي شهادة سارية. افتح{" "}
            <Link href="/certificates" className="text-navy underline hover:text-gold-600">
              صفحة الشهادات
            </Link>{" "}
            واختر منها، أو اطبع ملصق شهادة بعينها من صفحتها.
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
          لا ملصقات في هذه الورقة — اختر شهادات سارية من صفحة الشهادات ثم أعد الطباعة.
        </p>
      )}

      {/* ‏المعرّف على الحاوية مرّة واحدة: تكراره على كل ورقة يُنتج معرّفات مُكرَّرة في DOM. */}
      <div id="label-sheets" data-print-root className="flex flex-col items-center gap-5">
        {sheets.map((sheet, i) => (
          <Sheet key={i} preset={preset} labels={sheet} guides={guides} />
        ))}
      </div>
    </div>
  );
}

/** ‏نفس سبب `samples/labels`: `@page` لا يقبل مُحدِّدًا، وهذه الورقة تُقاس من حافّتها بالمليمتر. */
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

function Sheet({ preset, labels, guides }: { preset: LabelPreset; labels: CertLabel[]; guides: boolean }) {
  return (
    <div
      data-sheet
      className="relative shrink-0 overflow-hidden bg-white shadow-sm outline outline-1 outline-navy/10 print:shadow-none print:outline-0 [break-after:page] last:[break-after:auto]"
      style={{ width: `${PAGE_WIDTH_MM}mm`, height: `${PAGE_HEIGHT_MM}mm` }}
    >
      {labels.map((l, i) => {
        const s = slotAt(preset, i);
        return (
          <div
            key={l.id}
            style={{
              position: "absolute",
              top: `${s.top}mm`,
              left: `${s.left}mm`,
              width: `${s.width}mm`,
              height: `${s.height}mm`,
              // بدونه يزيد الإطار على المقاس فينزاح كل ما بعده.
              boxSizing: "border-box",
              padding: "1.6mm",
              border: guides ? "0.2mm dashed rgba(1,18,44,0.35)" : "none",
              overflow: "hidden",
            }}
          >
            <CertSticker data={l} preset={preset} />
          </div>
        );
      })}
    </div>
  );
}

/**
 * ‏الملصق الواحد، بترتيب من يمسك المعاملة بيده: كلمة «معتمد» تُقرأ من بعيد، ثم الرمز
 * ‏يُمسح بلا قراءة، ثم رقم الشهادة يُقرأ حين يعجز الماسح. واسم المختبر آخرًا وصغيرًا —
 * ‏الملصق يقول «هذه معتمدة»، ولا يُعرّف بالشركة.
 */
function CertSticker({ data, preset }: { data: CertLabel; preset: LabelPreset }) {
  const large = preset.labelHeight >= 60;
  const qrMm = large ? 26 : 16;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        direction: "rtl",
        color: "#01122C",
        overflow: "hidden",
      }}
    >
      {/* ‏شريط «معتمد» — الكلمة التي طلبها المالك بعينها، بلوني الهوية لا بأخضرَ عامّ. */}
      <div
        style={{
          background: "#01122C",
          color: "#fff",
          textAlign: "center",
          fontWeight: 700,
          fontSize: large ? "11pt" : "8pt",
          letterSpacing: "0.08em",
          padding: large ? "1mm 0" : "0.6mm 0",
          borderRadius: "0.8mm",
          flexShrink: 0,
        }}
      >
        معتمد <span style={{ color: "#C9A24B" }}>· CERTIFIED</span>
      </div>

      <div style={{ display: "flex", gap: "1.4mm", flex: 1, minHeight: 0, marginTop: "1mm" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL مولّد على الخادم */}
        <img
          src={data.qr}
          alt=""
          style={{ width: `${qrMm}mm`, height: `${qrMm}mm`, display: "block", flexShrink: 0 }}
        />
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: "0.4mm",
            textAlign: "right",
            overflow: "hidden",
          }}
        >
          {data.certNumber && (
            <div
              dir="ltr"
              style={{
                fontFamily: "ui-monospace, Menlo, Consolas, monospace",
                fontWeight: 700,
                fontSize: large ? "11pt" : "7.6pt",
                lineHeight: 1.05,
                textAlign: "right",
                whiteSpace: "nowrap",
              }}
            >
              {data.certNumber}
            </div>
          )}
          {data.clientName && (
            <div
              style={{
                fontSize: large ? "8pt" : "5.8pt",
                lineHeight: 1.2,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {data.clientName}
            </div>
          )}
          {data.subjectSerial && (
            <div
              dir="ltr"
              style={{
                fontFamily: "ui-monospace, Menlo, Consolas, monospace",
                fontSize: large ? "7.5pt" : "5.6pt",
                lineHeight: 1.2,
                textAlign: "right",
                opacity: 0.75,
                whiteSpace: "nowrap",
              }}
            >
              {data.subjectSerial}
            </div>
          )}
          <div style={{ marginTop: "auto", fontSize: large ? "7pt" : "5.2pt", opacity: 0.7, lineHeight: 1.2 }}>
            {data.issued} · جهود برو
          </div>
        </div>
      </div>
    </div>
  );
}
