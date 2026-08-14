import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ScanLine, Search, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "مسح كود | جهود برو" };

/**
 * Where a scanned sample label lands.
 *
 * Deliberately **inside** the authenticated `(app)` group, never in the middleware's
 * `PUBLIC_PREFIXES`. Sample codes come out of `gen_serial_year('JPR-S', …)` and are
 * therefore sequential: a public endpoint here would let anyone walk
 * `JPR-S-2026-00001..N` and harvest client names, sites and depths — the same
 * enumeration shape already flagged on certificate numbers. The pull to make it public
 * ("the technician's phone isn't logged in") is real, and it is answered by the `next`
 * chain through login, not by opening the door.
 *
 * The lookup runs on the **authenticated** client so RLS still decides what this person
 * may see. Reaching for the service-role client to "keep the lookup simple" would
 * silently drop row-level security on a table holding real client names.
 *
 * A miss renders an explanation rather than a bare 404: someone standing in a lab with a
 * scanner and a smudged label needs to know whether the code is unknown, deleted, or
 * simply belongs to a different kind of document.
 */
export default async function ScanPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw).trim().toUpperCase();

  const supabase = await createClient();
  const { data: sample, error } = await supabase
    .from("samples")
    .select("id")
    .eq("code", code)
    .is("deleted_at", null)
    .maybeSingle();

  // ‏خطأ مُبتلَع هنا يُقرأ «الكود غير موجود» — فيُتلف ملصق سليم بناءً على عطل مؤقّت.
  if (error) throw new Error("تعذّر البحث عن العيّنة — أعد المحاولة.");
  if (sample) redirect(`/samples/${sample.id}`);

  // ‏رمز شهادة مُسح بالخطأ في ماسح العيّنات — وجّهه بدل أن تقول «غير موجود».
  const looksLikeCertificate = /CERT/i.test(code);

  return (
    <div>
      <PageHeader title="لم نجد عيّنة بهذا الكود" description={code} backHref="/samples" backLabel="كل العينات" />
      <Card className="flex flex-col gap-4 p-6">
        <div className="flex items-start gap-3">
          <ScanLine className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
          <div className="text-sm leading-6 text-navy/80">
            <p>
              الكود <span dir="ltr" className="font-mono text-navy">{code}</span> غير مسجَّل في
              النظام — أو أن العيّنة حُذفت.
            </p>
            <p className="mt-1">
              تحقّق من قراءة آخر رقمين على الملصق، فهما أكثر ما يُشوَّه بالغبار والاحتكاك.
            </p>
          </div>
        </div>

        {looksLikeCertificate && (
          <div className="flex items-start gap-3 rounded-lg border border-gold/40 bg-gold/5 p-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
            <p className="text-sm leading-6 text-navy/80">
              يبدو هذا كود <strong>شهادة</strong> لا عيّنة. شهادات الاعتماد يُتحقَّق منها من صفحة
              التحقّق العامّة.
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`/samples?q=${encodeURIComponent(code)}`}>
              <Search className="h-4 w-4" /> ابحث عنه في العينات
            </Link>
          </Button>
          {looksLikeCertificate && (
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
