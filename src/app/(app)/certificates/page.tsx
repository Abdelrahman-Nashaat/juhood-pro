import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { verifyHomeLabel } from "@/lib/cert/qr";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { VerificationActivity } from "./verification-activity";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { CERTIFICATE_STATUS_AR, CERTIFICATE_STATUS_TONE, type CertificateStatus } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { ListPagination } from "@/components/list-pagination";

export const metadata: Metadata = { title: "الشهادات المعتمدة | جهود برو" };

const STATUS_FILTERS: { key: string; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "valid", label: "سارية" },
  { key: "superseded", label: "محدّثة" },
  { key: "revoked", label: "ملغاة" },
];
const PAGE_SIZE = 25;

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const { status, page: pageParam } = await searchParams;
  const active = status && ["valid", "superseded", "revoked"].includes(status) ? status : "all";
  const page = Math.max(1, Number(pageParam) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const ctx = await getEmployeeContext();
  // ‏نفس شرط سياسة `cert_scans_select`: لولا البوّابة لرأى غيرُ المخوَّل «صفر فتحة»
  // ‏لأن RLS تُصفّي الصفوف بصمت — رقمٌ خاطئ لا رفضُ صلاحية.
  const canSeeScans = ctx?.employee.role === "manager" || (ctx?.can("audit.view") ?? false);

  const supabase = await createClient();
  let query = supabase
    .from("certificates")
    .select("id, cert_number, subject_type, subject_serial, title, status, issued_at, issued_by, clients(name_ar)", { count: "exact" })
    .order("issued_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);
  if (active !== "all") query = query.eq("status", active as CertificateStatus);
  const { data: certs, count } = await query;
  const makeHref = (p: number) => {
    const params = new URLSearchParams();
    if (active !== "all") params.set("status", active);
    if (p > 1) params.set("page", String(p));
    return `/certificates${params.size ? `?${params}` : ""}`;
  };

  // resolve issuer names in one round-trip
  const issuerIds = [...new Set((certs ?? []).map((c) => c.issued_by).filter(Boolean))] as string[];
  const { data: issuers } = issuerIds.length
    ? await supabase.from("employees").select("id, full_name").in("id", issuerIds)
    : { data: [] as { id: string; full_name: string }[] };
  const issuerName = new Map((issuers ?? []).map((e) => [e.id, e.full_name]));

  return (
    <div>
      <PageHeader
        title="الشهادات المعتمدة"
        /* ‏`jpro.sa/verify` كان مكتوبًا هنا حرفيًّا — وهو موقع الشركة التعريفيّ لا هذا
           ‏النظام، ويردّ ٤٠٤. نفس العطب الذي شُحن على الشهادات شهورًا، بقي في السطر
           ‏الذي يقرأه موظّف المختبر ليدلّ به عميلًا. النطاق يُقرأ الآن من مصدره. */
        description={`شهادات «معتمد» الصادرة بختم وباركود قابل للتحقق العام. امسح الـ QR أو افتح ${verifyHomeLabel()} للتأكد من الأصالة.`}
      />

      {canSeeScans && (
        <Suspense fallback={null}>
          <VerificationActivity />
        </Suspense>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/certificates" : `/certificates?status=${f.key}`}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              active === f.key || (active === "all" && f.key === "all")
                ? "bg-navy text-white"
                : "border border-border bg-white text-navy hover:bg-muted"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>رقم الشهادة</TableHead>
              <TableHead>المرجع</TableHead>
              <TableHead>العميل</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead>أصدرها</TableHead>
              <TableHead>التاريخ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(!certs || certs.length === 0) && (
              <TableEmpty colSpan={6}>
                لا توجد شهادات بعد. أصدِر شهادة اعتماد من صفحة الطلب.
              </TableEmpty>
            )}
            {certs?.map((c) => {
              const client = (c as typeof c & { clients: { name_ar: string } | null }).clients;
              return (
                <TableRow key={c.id}>
                  {/* ‏`whitespace-nowrap` على المُعرّفات وحدها: بدونه ينكمش الجدول
                      ‏ليتسع لشاشة 390px فيُقطّع `JPR-CERT-2026-00014` إلى **أربعة أسطر** —
                      ‏وهو رقم يُقرأ ويُطابَق بالعين. والجدول داخل `overflow-x-auto`
                      ‏أصلًا، فالبديل تمريرة إصبع لا مُعرّفٌ ممزّق. */}
                  <TableCell className="whitespace-nowrap font-mono text-xs">
                    {/*
                      ‏`-my-2 py-2` هامشٌ سالب مع حشوٍ موجب: يرفع هدف اللمس إلى 32px بلا أن
                      ‏يطول الصفّ. ولزومه أثرٌ مباشر لـ`whitespace-nowrap` أعلاه — قبله كان
                      ‏الرقم ينكسر أربعة أسطر فيصير الرابط 64px طولًا ويمرّ بالصدفة؛ ولمّا
                      ‏استقام الرقم صار 145×16 وسقط في WCAG 2.5.8. كنسةُ الوصول أمسكت الثمانية.
                    */}
                    <Link href={`/certificates/${c.id}`} className="-my-2 inline-flex items-center gap-1.5 py-2 text-navy hover:text-gold-600">
                      <BadgeCheck className="h-3.5 w-3.5 text-gold-600" />
                      {c.cert_number}
                    </Link>
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">{c.subject_serial ?? "—"}</TableCell>
                  <TableCell className="text-sm font-medium">{client?.name_ar ?? "—"}</TableCell>
                  <TableCell>
                    <Badge tone={CERTIFICATE_STATUS_TONE[c.status]}>{CERTIFICATE_STATUS_AR[c.status]}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">{issuerName.get(c.issued_by) ?? "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(c.issued_at)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <ListPagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} makeHref={makeHref} />
      </Card>
    </div>
  );
}
