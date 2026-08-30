import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { scanUrl, urlQrDataUrl, labelBarcodeDataUrl } from "@/lib/cert/qr";
import { PrintButton } from "@/components/reports/print-button";
import { Button } from "@/components/ui/button";
import { REQUEST_STATUS_AR, type RequestStatus } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import {
  LABEL_PRESETS, PAGE_HEIGHT_MM, PAGE_WIDTH_MM, findPreset, paginate, slotAt, type LabelPreset,
} from "@/lib/labels/presets";

export const metadata: Metadata = { title: "ملصقات المعاملات | جهود برو" };

/**
 * ‏ورقة ملصقات **المعاملات** — طلبٌ صريح من م. حمزة في محادثته الأصلية:
 * ‏«برضة ابغى يكون في باركود لكل معاملة ورقم تسلسلي»، والجدول الذي وافق عليه يفرد
 * ‏للطلبات بندًا: «تتبّع حالة الطلب من الاستلام للتسليم». وكان الملصق موجودًا للعيّنات
 * ‏وللشهادات، ولا شيء للمعاملة نفسها — وهي **وحدة العمل** التي يفتحها المختبر ويغلقها.
 *
 * ‏والملصق هنا **تتبّعٌ داخليّ لا اعتماد**: يفتح `/s/<serial>` خلف تسجيل الدخول، ولا
 * ‏يحمل كلمة «معتمد» ولا يشبه ملصق الشهادة. والخلط بينهما يكسر قاعدة منع التزوير نفسها
 * ‏(«أي تقرير بلا QR صالح = غير معتمد»)، فتحمل ترويسة الملصق كلمة «تتبّع» صراحةً.
 *
 * ‏ويشارك ورقةَ العيّنات مقاساتِها (`@/lib/labels/presets`) لا نسخةً منها: الورق اللاصق
 * ‏الذي يشتريه المختبر واحد، فمقاسٌ ثانٍ مستقلّ كان سينحرف عنه بصمت.
 */

/** ‏سقف مُعلَن لا صامت: الاقتطاع بلا إشعار يُقرأ «طُبع كل شيء». */
const MAX_LABELS = 200;

type LabelData = {
  serial: string;
  qr: string;
  barcode: string;
  clientAr: string | null;
  projectAr: string | null;
  statusAr: string;
  received: string;
  due: string | null;
};

export default async function RequestLabelsPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string; client?: string; project?: string; preset?: string; guides?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await getEmployeeContext();
  if (!ctx) redirect("/login");

  const preset = findPreset(sp.preset);
  const guides = sp.guides === "1";

  const supabase = await createClient();
  let query = supabase
    .from("service_requests")
    .select("id, serial, status, received_date, due_date, clients(name_ar), projects(name_ar)")
    .is("deleted_at", null)
    .order("serial");

  const ids = (sp.ids ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (ids.length) query = query.in("id", ids);
  else if (sp.client) query = query.eq("client_id", sp.client);
  else if (sp.project) query = query.eq("project_id", sp.project);
  else query = query.limit(0); // ‏بلا اختيار لا تُطبع ورقة كاملة بالخطأ

  const { data: rows, error } = await query;
  // ‏خطأ مُبتلَع هنا يُصيّر «ورقة بلا ملصقات» فتُقرأ «لم تختر شيئًا» — أسوأ من عطل ظاهر.
  if (error) throw new Error("تعذّر قراءة المعاملات المختارة — أعد تحميل الصفحة.");
  const selected = (rows ?? []).filter((r) => !!r.serial);
  const truncated = Math.max(0, selected.length - MAX_LABELS);
  const capped = selected.slice(0, MAX_LABELS);

  const labels: LabelData[] = await Promise.all(
    capped.map(async (r) => {
      const serial = r.serial as string;
      const [qr, barcode] = await Promise.all([
        urlQrDataUrl(scanUrl(serial), 192),
        labelBarcodeDataUrl(serial),
      ]);
      const rel = r as typeof r & { clients: { name_ar: string } | null; projects: { name_ar: string } | null };
      return {
        serial,
        qr,
        barcode,
        clientAr: rel.clients?.name_ar ?? null,
        projectAr: rel.projects?.name_ar ?? null,
        statusAr: REQUEST_STATUS_AR[r.status as RequestStatus] ?? r.status,
        received: formatDate(r.received_date),
        due: r.due_date ? formatDate(r.due_date) : null,
      };
    }),
  );

  const sheets = paginate(labels, preset);
  const href = (over: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const base: Record<string, string | undefined> = {
      ids: sp.ids, client: sp.client, project: sp.project,
      preset: preset.id, guides: guides ? "1" : undefined, ...over,
    };
    for (const [k, v] of Object.entries(base)) if (v) params.set(k, v);
    return `/requests/labels?${params}`;
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <PrintStyles />

      <div className="w-full print:hidden">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="font-display text-xl font-bold text-navy">ملصقات المعاملات</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {labels.length} ملصق · {sheets.length} ورقة · {preset.nameAr}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button asChild variant="outline">
              <Link href={href({ guides: guides ? undefined : "1" })}>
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
            هذا ملصق <strong>تتبّع داخليّ</strong> يفتح المعاملة لموظّفٍ مسجَّل الدخول — وليس ختم
            اعتماد. ختم «معتمد» للعميل يُطبع من{" "}
            <Link href="/certificates" className="text-navy underline hover:text-gold-600">صفحة الشهادات</Link>.
            وفي نافذة الطباعة اختر <strong>A4</strong> ومقياس <strong>١٠٠٪</strong> (لا «ملاءمة الصفحة»).
          </p>
        </div>

        {truncated > 0 && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p className="text-xs leading-6 text-amber-900">
              اختيارك {selected.length} معاملة، وطُبع أول {MAX_LABELS} فقط. أُسقطت {truncated} —
              اطبع الباقي في دفعة ثانية.
            </p>
          </div>
        )}

        {labels.length === 0 && (
          <div className="rounded-lg border border-border bg-card p-6 text-sm leading-7 text-muted-foreground">
            لم تُحدَّد أي معاملة. افتح{" "}
            <Link href="/requests" className="text-navy underline hover:text-gold-600">صفحة الطلبات</Link>{" "}
            واختر معاملة ثم اضغط «طباعة الملصق».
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
          لا ملصقات في هذه الورقة — اختر معاملات من صفحة الطلبات ثم أعد الطباعة.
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

/**
 * ‏`@page` لا يقبل مُحدِّدًا، وglobals.css يفرض هوامش لكل طباعة. ورقة الملصقات تحتاج
 * ‏الصفر: كل موضع محسوب من حافة الورقة بالمليمتر. هذا العنصر يأتي بعد التنسيق العام في
 * ‏ترتيب المستند فيغلبه — وهو الطريق الوحيد لتخصيص `@page` لمسار واحد.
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
      className="label-sheet relative shrink-0 overflow-hidden bg-white shadow-sm outline outline-1 outline-navy/10 print:shadow-none print:outline-0 [break-after:page] last:[break-after:auto]"
      style={{ width: `${PAGE_WIDTH_MM}mm`, height: `${PAGE_HEIGHT_MM}mm` }}
    >
      {labels.map((l, i) => {
        const s = slotAt(preset, i);
        return (
          <div
            key={l.serial}
            style={{
              position: "absolute",
              top: `${s.top}mm`,
              left: `${s.left}mm`,
              width: `${s.width}mm`,
              height: `${s.height}mm`,
              // ‏بدونه يزيد الإطار على المقاس فينزاح كل ما بعده.
              boxSizing: "border-box",
              padding: "2mm",
              border: guides ? "0.2mm dashed rgba(1,18,44,0.35)" : "none",
              overflow: "hidden",
            }}
          >
            <RequestLabel data={l} preset={preset} />
          </div>
        );
      })}
    </div>
  );
}

/**
 * ‏ترتيب القراءة على المكتب: الرمز يُمسح بلا قراءة، ثم الرقم بخطٍّ كبير حين يعجز الماسح،
 * ‏ثم العميل والمشروع — وهما ما يميّز ملفَّين متجاورين. والحالة والتاريخ صغيران عمدًا:
 * ‏الملصق يُلصَق مرّة والحالة تتغيّر، فلا يُعتمد على الورق في معرفتها.
 */
function RequestLabel({ data, preset }: { data: LabelData; preset: LabelPreset }) {
  const large = preset.labelHeight >= 60;
  const qrMm = large ? 26 : 16;

  return (
    <div style={{ position: "relative", display: "flex", gap: "1.6mm", height: "100%", direction: "rtl" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- data: URL مولّد على الخادم */}
      <img src={data.qr} alt="" style={{ width: `${qrMm}mm`, height: `${qrMm}mm`, display: "block", flexShrink: 0 }} />

      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          textAlign: "right",
          overflow: "hidden",
        }}
      >
        <div style={{ fontSize: large ? "2.6mm" : "1.9mm", color: "#C9A24B", fontWeight: 700 }}>
          معاملة · تتبّع داخليّ
        </div>
        {/*
          ‏الاتجاه للأرقام والمحاذاة للتخطيط — إعدادان مستقلّان. `dir="ltr"` على عنصر كتلة
          ‏يعني `text-align: start` أي اليسار، فينفصل الرقم عن بياناته إلى طرفَي الملصق.
        */}
        <div
          dir="ltr"
          style={{
            fontSize: large ? "4.4mm" : "3.1mm",
            fontWeight: 700,
            color: "#01122C",
            fontFamily: "monospace",
            textAlign: "right",
            whiteSpace: "nowrap",
          }}
        >
          {data.serial}
        </div>
        {data.clientAr && (
          <div style={{ fontSize: large ? "2.9mm" : "2.1mm", color: "#01122C", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {data.clientAr}
          </div>
        )}
        {data.projectAr && (
          <div style={{ fontSize: large ? "2.5mm" : "1.9mm", color: "#5b6472", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {data.projectAr}
          </div>
        )}
        <div style={{ fontSize: large ? "2.3mm" : "1.7mm", color: "#5b6472" }}>
          {data.statusAr} · استُلمت {data.received}
          {data.due ? ` · تُسلَّم ${data.due}` : ""}
        </div>
        {large && (
          /* eslint-disable-next-line @next/next/no-img-element -- data: URL مولّد على الخادم */
          <img src={data.barcode} alt="" style={{ marginTop: "1mm", height: "5mm", width: "auto", maxWidth: "100%", display: "block" }} />
        )}
      </div>
    </div>
  );
}
