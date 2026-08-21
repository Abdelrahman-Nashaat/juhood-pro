import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Layers,
  MapPin,
  Ruler,
  CalendarDays,
  User,
  ClipboardCheck,
  FlaskConical,
  QrCode,
  Tag,
  Building2,
  Drill,
  FileText,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { sampleScanUrl, urlQrDataUrl } from "@/lib/cert/qr";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  SAMPLE_TYPE_AR,
  SAMPLE_STATUS_AR,
  TEST_STATUS_AR,
  TEST_KEY_AR,
  type Sample,
  type SampleStatus,
  type TestKey,
  type TestStatus,
} from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { SampleHeaderActions } from "./sample-header-actions";

import { pageTitle } from "@/lib/seo/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("samples").select("code").eq("id", id).maybeSingle();
  return { title: pageTitle("عيّنة", data?.code) };
}

const STATUS_TONE: Record<SampleStatus, "success" | "neutral" | "warning" | "danger"> = {
  received: "neutral",
  assigned: "warning",
  in_progress: "warning",
  tested: "success",
  reported: "success",
  disposed: "danger",
};

const TEST_TONE: Record<TestStatus, "success" | "neutral" | "warning" | "danger"> = {
  pending: "neutral",
  in_progress: "warning",
  completed: "warning",
  reviewed: "warning",
  approved: "success",
  rejected: "danger",
};

/**
 * ‏عدّ عربيّ سليم. «1 اختبار» تُقرأ ترجمةً آليّة عند من يقرأ العربية، و«2 اختبار» خطأ
 * صريح — والمثنّى وجموع القلّة والكثرة قواعد لا تفصيلات تجميلية.
 */
function countTestsAr(n: number): string {
  if (n === 0) return "لا اختبارات على هذه العيّنة";
  if (n === 1) return "اختبار واحد على هذه العيّنة";
  if (n === 2) return "اختباران على هذه العيّنة";
  if (n <= 10) return `${n} اختبارات على هذه العيّنة`;
  return `${n} اختبارًا على هذه العيّنة`;
}

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 text-gold-600">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <div className="text-sm font-medium text-navy">{value}</div>
      </div>
    </div>
  );
}

/**
 * The screen a scanned label opens.
 *
 * Everything else in this feature — the label sheet, `/s/[code]`, the `next` chain
 * through login — exists to get a technician here holding a bag. So the page answers the
 * three questions asked while holding one: **what is this**, **where did it come from**,
 * and **what still has to be run on it** — in that order, before any chrome.
 *
 * It doubles as the chain-of-custody record: the client → project → borehole → request →
 * sample line is spelled out rather than implied, because "which job is this bag from"
 * is precisely what a misplaced sample destroys.
 */
export default async function SampleDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const ctx = await getEmployeeContext();
  const canEdit = (ctx?.can("tests.enter") || ctx?.can("requests.edit")) ?? false;

  const supabase = await createClient();
  const { data: sample } = await supabase
    .from("samples")
    .select(
      "*, service_requests(id, serial, title, clients(id, name_ar)), projects(id, name_ar, code, clients(id, name_ar)), boreholes(id, code)",
    )
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!sample) notFound();

  const [{ data: tests }, { data: people }] = await Promise.all([
    supabase
      .from("tests")
      .select("id, test_key, standard, status, passed, performed_date, created_at")
      .eq("sample_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    // ‏received_by و created_by يشيران إلى نفس الجدول، فاستعلام واحد بـin أوفر من ضمّتين.
    supabase
      .from("employees")
      .select("id, full_name")
      .in("id", [sample.received_by, sample.created_by].filter((v): v is string => !!v)),
  ]);

  const nameOf = (uid: string | null) =>
    (uid && people?.find((p) => p.id === uid)?.full_name) || "—";

  const scanUrl = sampleScanUrl(sample.code ?? sample.id);
  const qr = await urlQrDataUrl(scanUrl, 168);

  // العميل قد يصل من الطلب أو من المشروع — أيّهما وُجد.
  const client = sample.service_requests?.clients ?? sample.projects?.clients ?? null;
  const depth =
    sample.depth_from != null || sample.depth_to != null
      ? `${sample.depth_from ?? "—"} – ${sample.depth_to ?? "—"}`
      : "—";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={sample.code ?? "عيّنة"}
        description={sample.description ?? SAMPLE_TYPE_AR[sample.sample_type]}
        backHref="/samples"
        backLabel="كل العينات"
      >
        <SampleHeaderActions sample={sample as unknown as Sample} canEdit={canEdit} />
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Badge tone={STATUS_TONE[sample.status]}>{SAMPLE_STATUS_AR[sample.status]}</Badge>
            <Badge tone="neutral">{SAMPLE_TYPE_AR[sample.sample_type]}</Badge>
            <span className="text-sm text-muted-foreground">{countTestsAr(tests?.length ?? 0)}</span>
          </div>

          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
            <Fact icon={<Ruler className="h-4 w-4" />} label="العمق (م)" value={<span dir="ltr">{depth}</span>} />
            <Fact icon={<MapPin className="h-4 w-4" />} label="موقع الأخذ" value={sample.source_location ?? "—"} />
            <Fact icon={<Tag className="h-4 w-4" />} label="المحطة / النقطة" value={sample.station ?? "—"} />
            <Fact icon={<CalendarDays className="h-4 w-4" />} label="تاريخ الاستلام" value={formatDate(sample.received_date)} />
            <Fact icon={<User className="h-4 w-4" />} label="استلمها" value={nameOf(sample.received_by)} />
            <Fact icon={<ClipboardCheck className="h-4 w-4" />} label="سجّلها" value={nameOf(sample.created_by)} />
            <Fact icon={<Layers className="h-4 w-4" />} label="حالة العيّنة عند الاستلام" value={sample.condition ?? "—"} />
          </div>

          {sample.notes && (
            <p className="mt-5 whitespace-pre-wrap border-t border-border pt-4 text-sm leading-relaxed text-navy/80">
              {sample.notes}
            </p>
          )}
        </Card>

        {/* الرمز على الشاشة لا على الورق فقط: الفنّي قد يمسحه من شاشة زميله ليفتح العيّنة
            على جهازه، وهو أيضًا ما يجعل الرابط المطبوع قابلًا للتجربة قبل شراء أي ورق. */}
        <Card className="flex flex-col items-center gap-2 p-5">
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <QrCode className="h-3.5 w-3.5" /> رمز العيّنة
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- data: URL مولّد على الخادم، لا مصدر خارجي */}
          <img src={qr} alt={`رمز العيّنة ${sample.code ?? ""}`} width={168} height={168} />
          <p dir="ltr" className="max-w-[168px] break-all text-center font-mono text-[10px] text-muted-foreground">
            {scanUrl}
          </p>
        </Card>
      </div>

      <Card>
        <div className="flex items-center gap-2 border-b border-border p-4">
          <Building2 className="h-4 w-4 text-gold-600" />
          <h2 className="font-semibold text-navy">سلسلة الحيازة</h2>
        </div>
        <div className="grid grid-cols-2 gap-5 p-5 sm:grid-cols-4">
          <Fact
            icon={<Building2 className="h-4 w-4" />}
            label="العميل"
            value={
              client ? (
                <Link href={`/clients/${client.id}`} className="-my-1.5 inline-block py-1.5 text-navy hover:text-gold-600">{client.name_ar}</Link>
              ) : (
                "—"
              )
            }
          />
          <Fact
            icon={<FileText className="h-4 w-4" />}
            label="المشروع"
            value={
              sample.projects ? (
                <Link href={`/projects/${sample.projects.id}`} className="-my-1.5 inline-block py-1.5 text-navy hover:text-gold-600">
                  {sample.projects.name_ar}
                </Link>
              ) : (
                "—"
              )
            }
          />
          <Fact
            icon={<Drill className="h-4 w-4" />}
            label="الجسّة"
            value={
              sample.boreholes ? (
                <Link href={`/boreholes/${sample.boreholes.id}`} className="-my-1.5 inline-block py-1.5 font-mono text-navy hover:text-gold-600">
                  {sample.boreholes.code}
                </Link>
              ) : (
                "—"
              )
            }
          />
          <Fact
            icon={<ClipboardCheck className="h-4 w-4" />}
            label="الطلب"
            value={
              sample.service_requests ? (
                <Link href={`/requests/${sample.service_requests.id}`} className="-my-1.5 inline-block py-1.5 font-mono text-navy hover:text-gold-600">
                  {sample.service_requests.serial}
                </Link>
              ) : (
                "—"
              )
            }
          />
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 border-b border-border p-4">
          <FlaskConical className="h-4 w-4 text-gold-600" />
          <h2 className="font-semibold text-navy">الاختبارات على هذه العيّنة</h2>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الاختبار</TableHead>
              <TableHead>المواصفة</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead>النتيجة</TableHead>
              <TableHead>تاريخ التنفيذ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(!tests || tests.length === 0) && (
              <TableEmpty colSpan={5}>
                لا اختبارات على هذه العيّنة بعد — تُضاف من صفحة الاختبارات.
              </TableEmpty>
            )}
            {tests?.map((t) => (
              <TableRow key={t.id}>
                <TableCell>
                  <Link href={`/tests/${t.id}`} className="-my-1.5 inline-block py-1.5 font-medium text-navy hover:text-gold-600">
                    {TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key}
                  </Link>
                </TableCell>
                <TableCell dir="ltr" className="font-mono text-xs text-muted-foreground">{t.standard ?? "—"}</TableCell>
                <TableCell><Badge tone={TEST_TONE[t.status]}>{TEST_STATUS_AR[t.status]}</Badge></TableCell>
                <TableCell>
                  {t.passed == null ? (
                    <span className="text-sm text-muted-foreground">—</span>
                  ) : (
                    <Badge tone={t.passed ? "success" : "danger"}>{t.passed ? "مطابق" : "غير مطابق"}</Badge>
                  )}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {t.performed_date ? formatDate(t.performed_date) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

    </div>
  );
}
