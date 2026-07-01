import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, FlaskConical, BadgeCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  REQUEST_STATUS_AR, REQUEST_STATUS_TONE, REQUEST_PRIORITY_AR, PRIORITY_TONE,
  SAMPLE_TYPE_AR, SAMPLE_STATUS_AR,
  CERTIFICATE_STATUS_AR, CERTIFICATE_STATUS_TONE,
} from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { RequestForm } from "../request-form";
import { IssueCertificateButton } from "./issue-certificate-button";
import { CreateReportButton } from "@/components/reports/create-report-button";

export default async function RequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  const canEdit = ctx?.can("requests.edit") ?? false;
  const canApprove = ctx?.can("reports.approve") ?? false;
  const canReport = ctx?.can("reports.edit") ?? false;

  const supabase = await createClient();
  const { data: request } = await supabase
    .from("service_requests")
    .select("*, clients(id, name_ar, code), projects(id, name_ar, code)")
    .eq("id", id)
    .maybeSingle();
  if (!request) notFound();

  const client = (request as typeof request & { clients: { id: string; name_ar: string; code: string } | null }).clients;
  const project = (request as typeof request & { projects: { id: string; name_ar: string; code: string } | null }).projects;

  const [{ data: assignee }, { data: samples }, { data: clientRows }, { data: employeeRows }, { data: cert }] = await Promise.all([
    request.assigned_to
      ? supabase.from("employees").select("full_name").eq("id", request.assigned_to).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("samples").select("*").eq("request_id", id).order("created_at", { ascending: false }),
    supabase.from("clients").select("id, name_ar, code").order("name_ar"),
    supabase.from("employees").select("id, full_name").eq("is_active", true).order("full_name"),
    supabase
      .from("certificates")
      .select("id, cert_number, status, issued_at")
      .eq("subject_type", "service_request")
      .eq("subject_id", id)
      .order("issued_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const clients = (clientRows ?? []).map((c) => ({ id: c.id, label: `${c.name_ar} (${c.code})` }));
  const employees = (employeeRows ?? []).map((e) => ({ id: e.id, label: e.full_name }));

  return (
    <div>
      <PageHeader
        title={request.title ?? request.serial ?? "طلب"}
        description={`${request.serial} · ${client?.name_ar ?? ""}`}
        backHref="/requests"
        backLabel="كل الطلبات"
      >
        {canReport && <CreateReportButton input={{ mode: "study", requestId: id }} label="إنشاء دراسة تربة" variant="gold" />}
        {canEdit && (
          <RequestForm
            mode="edit"
            request={request}
            clients={clients}
            employees={employees}
            trigger={<Button variant="outline"><Pencil className="h-4 w-4" /> تعديل</Button>}
          />
        )}
      </PageHeader>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>تفاصيل الطلب</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
            <Info label="الرقم التسلسلي" value={request.serial} mono />
            <Info label="العميل" node={client ? <Link href={`/clients/${client.id}`} className="text-navy hover:text-gold-600">{client.name_ar}</Link> : "—"} />
            <Info label="المشروع" node={project ? <Link href={`/clients/${client?.id ?? ""}`} className="text-navy">{project.name_ar} ({project.code})</Link> : "—"} />
            <Info label="نوع الخدمة" value={request.request_type} />
            <Info label="الأولوية" node={<Badge tone={PRIORITY_TONE[request.priority]}>{REQUEST_PRIORITY_AR[request.priority]}</Badge>} />
            <Info label="الحالة" node={<Badge tone={REQUEST_STATUS_TONE[request.status]}>{REQUEST_STATUS_AR[request.status]}</Badge>} />
            <Info label="تاريخ الاستلام" value={formatDate(request.received_date)} />
            <Info label="تاريخ التسليم" value={formatDate(request.due_date)} />
            <Info label="الموظف المسؤول" value={assignee?.full_name} />
            <div className="sm:col-span-2"><Info label="الوصف / الملاحظات" value={request.description} /></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FlaskConical className="h-4 w-4" /> العينات</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الكود</TableHead>
                  <TableHead>النوع</TableHead>
                  <TableHead>الحالة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(!samples || samples.length === 0) && (
                  <TableEmpty colSpan={3}>لا توجد عينات بعد. تُضاف وتُختبر في وحدة الاختبارات (المرحلة القادمة).</TableEmpty>
                )}
                {samples?.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-xs">{s.code}</TableCell>
                    <TableCell className="text-sm">{SAMPLE_TYPE_AR[s.sample_type]}</TableCell>
                    <TableCell><Badge tone="neutral">{SAMPLE_STATUS_AR[s.status]}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 text-gold-600" /> الاعتماد والشهادة
          </CardTitle>
        </CardHeader>
        <CardContent>
          {cert ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Link href={`/certificates/${cert.id}`} className="font-mono text-sm font-semibold text-navy hover:text-gold-600">
                    {cert.cert_number}
                  </Link>
                  <Badge tone={CERTIFICATE_STATUS_TONE[cert.status]}>{CERTIFICATE_STATUS_AR[cert.status]}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">صدرت بتاريخ {formatDate(cert.issued_at)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" asChild>
                  <Link href={`/certificates/${cert.id}`}>عرض / طباعة الشهادة</Link>
                </Button>
                {canApprove && cert.status !== "valid" && (
                  <IssueCertificateButton requestId={id} reissue />
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                لم تُصدر شهادة اعتماد لهذا الطلب بعد. تُنشئ الشهادة ختمًا رسميًا «معتمد» مع رمز QR وباركود قابل للتحقق العام.
              </p>
              {canApprove ? (
                <IssueCertificateButton requestId={id} />
              ) : (
                <Badge tone="neutral">يتطلب صلاحية «اعتماد وإصدار الشهادات»</Badge>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Info({ label, value, node, mono }: { label: string; value?: string | null; node?: React.ReactNode; mono?: boolean }) {
  return (
    <div>
      <p className="mb-0.5 text-xs text-muted-foreground">{label}</p>
      <div className={mono ? "font-mono text-sm text-navy" : "text-sm font-medium text-navy"}>{node ?? value ?? "—"}</div>
    </div>
  );
}
