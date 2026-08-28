import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScanLine, Search, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { classifyScanCode, SCAN_KIND_AR, type ScanKind } from "@/lib/cert/scan-code";

export const metadata: Metadata = { title: "مسح كود | جهود برو" };

/**
 * Where a scanned label lands — **any** label the lab prints, not only a sample.
 *
 * Deliberately **inside** the authenticated `(app)` group, never in the middleware's
 * `PUBLIC_PREFIXES`. Lab serials come out of `gen_serial_year(…)` and are therefore
 * sequential: a public endpoint here would let anyone walk `JPR-S-2026-00001..N` and
 * harvest client names, sites and depths — the same enumeration shape already flagged on
 * certificate numbers. The pull to make it public ("the technician's phone isn't logged
 * in") is real, and it is answered by the `next` chain through login, not by opening the
 * door.
 *
 * The lookup runs on the **authenticated** client so RLS still decides what this person
 * may see. Reaching for the service-role client to "keep the lookup simple" would
 * silently drop row-level security on a table holding real client names.
 *
 * ‏**ولماذا صار عامًّا:** م. حمزة طلب «باركود لكل معاملة ورقم تسلسلي»، والجدول الذي وافق
 * ‏عليه يذكر **طلبات الاختبار** بندًا مستقلًّا: «تتبّع حالة الطلب من الاستلام للتسليم».
 * ‏وكان المسح يعرف العيّنات وحدها. والفنّي الواقف بماسحٍ لا يعرف — ولا يجب أن يعرف — أيّ
 * ‏ورقةٍ يمسك: يمسح فيصل. والمسار نفسه `/s/` لم يتغيّر، فالملصقات المطبوعة سلفًا تبقى حيّة.
 *
 * A miss renders an explanation rather than a bare 404: someone standing in a lab with a
 * scanner and a smudged label needs to know whether the code is unknown, deleted, or
 * simply belongs to a different kind of document.
 */

/** ‏وجهةُ كل نوعٍ وقائمتُه — للعرض والتحويل. الاستعلام نفسه مكتوبٌ صراحةً أدناه. */
const ROUTES: Partial<Record<ScanKind, { to: (id: string) => string; list: string }>> = {
  request: { to: (id) => `/requests/${id}`, list: "/requests" },
  sample: { to: (id) => `/samples/${id}`, list: "/samples" },
  report: { to: (id) => `/reports/${id}`, list: "/reports" },
  certificate: { to: (id) => `/certificates/${id}`, list: "/certificates" },
  project: { to: (id) => `/projects/${id}`, list: "/projects" },
  client: { to: (id) => `/clients/${id}`, list: "/clients" },
  invoice: { to: (id) => `/finance/invoices/${id}`, list: "/finance" },
};

/*
 * ‏استعلامٌ مكتوبٌ لكل نوع بدل جدول أسماءٍ ديناميّ. جرّبتُ الديناميّ أوّلًا فرفضه `tsc`:
 * ‏عميل Supabase مُولَّدُ الأنواع لا يقبل اسم جدولٍ من نوع `string`. والرفض في محلّه —
 * ‏اسمُ جدولٍ يُبنى وقت التشغيل يفقد كل ما يعرفه المُصرِّف عن الأعمدة، وكل نوعٍ هنا
 * ‏يُبحث بعمودٍ مختلف (`serial` · `code` · `cert_number`). فالصراحة هنا أرخص من مراوغة الأنواع.
 */
async function findId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  kind: ScanKind,
  code: string,
): Promise<{ id: string | null; failed: boolean }> {
  const done = (r: { data: { id: string } | null; error: unknown }) => ({ id: r.data?.id ?? null, failed: !!r.error });
  switch (kind) {
    case "request":
      return done(await supabase.from("service_requests").select("id").eq("serial", code).is("deleted_at", null).maybeSingle());
    case "sample":
      return done(await supabase.from("samples").select("id").eq("code", code).is("deleted_at", null).maybeSingle());
    case "report":
      return done(await supabase.from("reports").select("id").eq("serial", code).is("deleted_at", null).maybeSingle());
    case "certificate":
      return done(await supabase.from("certificates").select("id").eq("cert_number", code).is("deleted_at", null).maybeSingle());
    case "project":
      return done(await supabase.from("projects").select("id").eq("code", code).is("deleted_at", null).maybeSingle());
    case "client":
      return done(await supabase.from("clients").select("id").eq("code", code).is("deleted_at", null).maybeSingle());
    case "invoice":
      return done(await supabase.from("invoices").select("id").eq("invoice_number", code).is("deleted_at", null).maybeSingle());
    default:
      return { id: null, failed: false };
  }
}

export default async function ScanPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const { kind, code } = classifyScanCode(raw);

  const target = ROUTES[kind];
  if (target) {
    const supabase = await createClient();
    const { id, failed } = await findId(supabase, kind, code);
    // ‏خطأ مُبتلَع هنا يُقرأ «الكود غير موجود» — فيُتلف ملصق سليم بناءً على عطل مؤقّت.
    if (failed) throw new Error("تعذّر البحث عن السجلّ — أعد المحاولة.");
    if (id) redirect(target.to(id));
  }

  const isCert = kind === "certificate";
  const known = kind !== "unknown";

  return (
    <div>
      <PageHeader
        title={known ? `لم نجد ${SCAN_KIND_AR[kind]} بهذا الكود` : "كود غير معروف"}
        description={code}
        backHref={target?.list ?? "/dashboard"}
        backLabel={target ? "الرجوع للقائمة" : "لوحة التحكم"}
      />
      <Card className="flex flex-col gap-4 p-6">
        <div className="flex items-start gap-3">
          <ScanLine className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
          <div className="text-sm leading-6 text-navy/80">
            {known ? (
              <p>
                الكود <span dir="ltr" className="font-mono text-navy">{code}</span> يبدو رقم{" "}
                {SCAN_KIND_AR[kind]}، لكنه غير مسجَّل في النظام — أو أن السجلّ حُذف.
              </p>
            ) : (
              /* ‏«غير معروف» ليس «غير موجود»: الأول شكلٌ لا يطابق أي رقم تسلسليّ يصدره
                 ‏النظام، والثاني رقمٌ صحيح الشكل بلا سجلّ. والفرق يغيّر ما يفعله القارئ. */
              <p>
                الكود <span dir="ltr" className="font-mono text-navy">{code}</span> لا يطابق شكل أي
                رقم تسلسليّ يُصدره النظام (طلب، عيّنة، تقرير، شهادة، مشروع، عميل، فاتورة).
              </p>
            )}
            <p className="mt-1">
              تحقّق من قراءة آخر رقمين على الملصق، فهما أكثر ما يُشوَّه بالغبار والاحتكاك.
            </p>
          </div>
        </div>

        {isCert && (
          <div className="flex items-start gap-3 rounded-lg border border-gold/40 bg-gold/5 p-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
            <p className="text-sm leading-6 text-navy/80">
              شهادات الاعتماد يُتحقَّق منها من صفحة التحقّق العامّة — وهي ما يفتحه رمز الـQR
              المطبوع على الشهادة نفسها.
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {target && (
            <Button asChild variant="outline">
              <Link href={`${target.list}?q=${encodeURIComponent(code)}`}>
                <Search className="h-4 w-4" /> ابحث عنه في {SCAN_KIND_AR[kind]}
              </Link>
            </Button>
          )}
          {isCert && (
            <Button asChild variant="outline">
              <Link href={`/verify/${encodeURIComponent(code)}`}>
                <ShieldCheck className="h-4 w-4" /> تحقّق من الشهادة
              </Link>
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
