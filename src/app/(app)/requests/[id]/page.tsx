import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, FlaskConical, BadgeCheck, Receipt, Printer, ScanLine, ClipboardList } from "lucide-react";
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
  TEST_KEY_AR, TEST_STATUS_AR, TEST_STATUS_TONE, type TestKey, type TestStatus,
} from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { scanUrl, urlQrDataUrl } from "@/lib/cert/qr";
import { RequestForm } from "../request-form";
import { IssueCertificateButton } from "./issue-certificate-button";
import { CreateReportButton } from "@/components/reports/create-report-button";
import { InvoiceFormDialog } from "@/components/finance/invoice-form-dialog";
import { AttachmentsCard, type AttachmentItem } from "@/components/attachments-card";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("service_requests").select("serial, title").eq("id", id).maybeSingle();
  return { title: pageTitle("طلب خدمة", data?.serial, data?.title) };
}

export default async function RequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  const canEdit = ctx?.can("requests.edit") ?? false;
  const canApprove = ctx?.can("reports.approve") ?? false;
  const canReport = ctx?.can("reports.edit") ?? false;
  const canInvoice = ctx?.can("finance.manage") ?? false;

  const supabase = await createClient();
  const { data: request } = await supabase
    .from("service_requests")
    .select("*, clients(id, name_ar, code), projects(id, name_ar, code)")
    .eq("id", id)
    .maybeSingle();
  if (!request) notFound();

  const client = (request as typeof request & { clients: { id: string; name_ar: string; code: string } | null }).clients;
  const project = (request as typeof request & { projects: { id: string; name_ar: string; code: string } | null }).projects;

  const [{ data: assignee }, { data: samples }, { data: clientRows }, { data: projectRows }, { data: employeeRows }, { data: cert }, { data: tests }, { data: linkedInvoices }] = await Promise.all([
    request.assigned_to
      ? supabase.from("employees").select("full_name").eq("id", request.assigned_to).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("samples").select("*").eq("request_id", id).order("created_at", { ascending: false }),
    supabase.from("clients").select("id, name_ar, code").order("name_ar"),
    supabase.from("projects").select("id, name_ar, code, client_id").is("deleted_at", null).order("name_ar"),
    supabase.from("employees").select("id, full_name").eq("is_active", true).order("full_name"),
    supabase
      .from("certificates")
      .select("id, cert_number, status, issued_at")
      .eq("subject_type", "service_request")
      .eq("subject_id", id)
      .order("issued_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Billable tests + any invoice already tied to this request (finance-only; RLS returns [] for others).
    supabase.from("tests").select("id, test_key, standard, status, performed_date, samples(code)").eq("request_id", id).is("deleted_at", null).order("created_at"),
    supabase.from("invoices").select("invoice_number").eq("service_request_id", id).is("deleted_at", null),
  ]);
  const { data: attachments } = await supabase
    .from("attachments").select("id, name, doc_type, mime_type, size_bytes, created_at")
    .eq("entity_type", "service_request").eq("entity_id", id).is("deleted_at", null)
    .order("created_at", { ascending: false });

  const clients = (clientRows ?? []).map((c) => ({ id: c.id, label: `${c.name_ar} (${c.code})` }));
  const employees = (employeeRows ?? []).map((e) => ({ id: e.id, label: e.full_name }));
  const projects = (projectRows ?? []).map((p) => ({ id: p.id, label: `${p.name_ar} (${p.code})`, client_id: p.client_id }));

  // Pre-fill invoice line items from the request's tests — one line per test, Arabic name + method,
  // test_key carried for traceability, price left blank for the accountant (no price catalog is assumed).
  const billItems = (tests ?? []).map((t) => ({
    description: `${TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key}${t.standard ? ` — ${t.standard}` : ""}`,
    test_key: t.test_key,
    quantity: 1,
    // ‏لا `unit_price` هنا: لا كتالوج أسعار في النظام، فأيُّ رقمٍ نكتبه مختلَق.
    // ‏وحذفُ الحقل يوصله **فارغًا** فيسمّي حارسُ الحوار البندَ غيرَ المسعَّر بعينه؛
    // ‏و`0` كان يمرّ من الحارس فيمرّ بندٌ بصفرٍ صامت متى سُعّر بندٌ آخر معه.
    vat_rate: 15,
  }));
  const alreadyInvoiced = (linkedInvoices ?? []).map((i) => i.invoice_number).filter(Boolean);

  /*
   * ‏رمز تتبّع المعاملة — طلبٌ صريح من م. حمزة: «برضة ابغى يكون في باركود
   * ‏لكل معاملة ورقم تسلسلي»، والجدول الذي وافق عليه يفرد للطلبات بندًا: «تتبّع
   * ‏حالة الطلب من الاستلام للتسليم». وكان المسح يعرف العيّنات وحدها.
   *
   * ‏وهو رمز **تتبّع داخلي** لا رمز اعتماد: يفتح مسارًا خلف تسجيل الدخول
   * ‏(والأرقام متسلسلة فلا تُفتح للعامّة)، ولا يدّعي اعتمادًا. والخلط بينهما
   * ‏يكسر قاعدة منع التزوير نفسها: «أي تقرير بلا QR صالح = غير معتمد».
   */
  const trackQr = request.serial ? await urlQrDataUrl(scanUrl(request.serial), 148) : null;

  return (
    <div>
      <PageHeader
        title={request.title ?? request.serial ?? "طلب"}
        description={`${request.serial} · ${client?.name_ar ?? ""}`}
        backHref="/requests"
        backLabel="كل الطلبات"
      >
        {canReport && <CreateReportButton input={{ mode: "study", requestId: id }} label="إنشاء دراسة تربة" variant="gold" />}
        {canInvoice && billItems.length > 0 && (
          <InvoiceFormDialog
            clientId={request.client_id}
            serviceRequestId={id}
            initialItems={billItems}
            headerNote={
              alreadyInvoiced.length > 0
                ? `لهذا الطلب فاتورة مرتبطة بالفعل (${alreadyInvoiced.join("، ")}). تأكّد قبل إنشاء فاتورة جديدة.`
                : undefined
            }
            trigger={<Button variant="outline"><Receipt className="h-4 w-4" /> أنشئ فاتورة</Button>}
          />
        )}
        {canEdit && (
          <RequestForm
            mode="edit"
            request={request}
            clients={clients}
            projects={projects}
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
            <Info label="العميل" node={client ? <Link href={`/clients/${client.id}`} className="-my-1.5 inline-block py-1.5 text-navy hover:text-gold-600">{client.name_ar}</Link> : "—"} />
            <Info label="المشروع" node={project ? <Link href={`/projects/${project.id}`} className="-my-1.5 inline-block py-1.5 text-navy hover:text-gold-600">{project.name_ar} ({project.code})</Link> : "—"} />
            <Info label="نوع الخدمة" value={request.request_type} />
            <Info label="الأولوية" node={<Badge tone={PRIORITY_TONE[request.priority]}>{REQUEST_PRIORITY_AR[request.priority]}</Badge>} />
            <Info label="الحالة" node={<Badge tone={REQUEST_STATUS_TONE[request.status]}>{REQUEST_STATUS_AR[request.status]}</Badge>} />
            <Info label="تاريخ الاستلام" value={formatDate(request.received_date)} />
            <Info label="تاريخ التسليم" value={formatDate(request.due_date)} />
            <Info label="الموظف المسؤول" value={assignee?.full_name} />
            <div className="sm:col-span-2"><Info label="الوصف / الملاحظات" value={request.description} /></div>

            {trackQr && (
              <div className="sm:col-span-2 flex flex-wrap items-center gap-4 rounded-lg border border-border bg-muted/40 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={trackQr}
                  alt={`رمز تتبّع المعاملة ${request.serial}`}
                  width={74}
                  height={74}
                  className="shrink-0 rounded bg-white p-1"
                />
                <div className="min-w-0 flex-1 text-sm leading-6">
                  <p className="flex items-center gap-1.5 font-semibold text-navy">
                    <ScanLine className="h-4 w-4 text-gold-600" aria-hidden /> رمز تتبّع المعاملة
                  </p>
                  <p className="text-xs text-muted-foreground">
                    امسحه بجوال الفنّي ليفتح هذه المعاملة مباشرةً. رمز تتبّع داخليّ —
                    ‏<span className="font-medium">ليس رمز اعتماد</span>، ولا يفتح إلا لموظّفٍ مسجَّل الدخول.
                  </p>
                </div>
                <Link
                  href={`/requests/labels?ids=${request.id}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-medium text-navy transition hover:bg-navy/5"
                >
                  <Printer className="h-3.5 w-3.5" /> طباعة الملصق
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FlaskConical className="h-4 w-4" /> العينات</CardTitle>
            {/* ‏ملصقات الطلب كلّه بنقرة: هذه هي الوحدة الفعلية — الفنّي يخرج إلى موقع واحد
                ويعود بأكياس شغلة واحدة، لا بعيّنة مفردة. */}
            {samples && samples.length > 0 && (
              <Link
                href={`/samples/labels?request=${request.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-navy transition hover:bg-navy/5"
              >
                <Printer className="h-3.5 w-3.5" /> طباعة الملصقات
              </Link>
            )}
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
                    <TableCell className="font-mono text-xs">
                      <Link href={`/samples/${s.id}`} className="-my-1.5 inline-block py-1.5 text-navy hover:text-gold-600">{s.code}</Link>
                    </TableCell>
                    <TableCell className="text-sm">{SAMPLE_TYPE_AR[s.sample_type]}</TableCell>
                    <TableCell><Badge tone="neutral">{SAMPLE_STATUS_AR[s.status]}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/*
       * ‏**اختبارات الطلب — كانت مجلوبةً ولا تُعرض.** الصفحة تسحب `tests` منذ البداية،
       * ‏لكن لبناء بنود الفاتورة وحدها؛ فطلبٌ فيه أربعةُ اختبارات لا يُظهر منها شيئًا،
       * ‏وتعليقُ هذه الصفحة نفسُه يقول إنّ غرضها «تتبّع حالة الطلب من الاستلام للتسليم».
       * ‏وقيس على الإنتاج: طلبٌ حالتُه «مكتمل» وثلاثةٌ من اختباراته الأربعة «قيد
       * ‏الانتظار» — تناقضٌ لم يكن في الصفحة ما يُظهره.
       *
       * ‏والسطرُ الأوّل يقول الخلاصة قبل الجدول: كم اعتُمد من كم. فمن يفتح الطلب
       * ‏يريد أن يعرف **هل انتهى** قبل أن يقرأ صفًّا صفًّا.
       */}
      <Card className="mt-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ClipboardList className="h-4 w-4" /> اختبارات الطلب</CardTitle>
          {tests && tests.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {`${tests.filter((t) => t.status === "approved").length} معتمد من ${tests.length}`}
              {tests.some((t) => t.status !== "approved") && " — لم تكتمل بعدُ كلُّ اختبارات هذا الطلب."}
            </p>
          )}
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الاختبار</TableHead>
                <TableHead>العيّنة</TableHead>
                <TableHead>الحالة</TableHead>
                <TableHead>تاريخ التنفيذ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(!tests || tests.length === 0) && (
                <TableEmpty colSpan={4}>لا اختبارات على هذا الطلب بعد. تُضاف من صفحة العيّنة أو من «الاختبارات».</TableEmpty>
              )}
              {tests?.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="text-sm">
                    <Link href={`/tests/${t.id}`} className="-my-1.5 inline-block py-1.5 font-medium text-navy hover:text-gold-600">
                      {TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key}
                    </Link>
                    {t.standard && <span className="block font-mono text-xs text-muted-foreground">{t.standard}</span>}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {/* ‏حقلٌ ناقص يُترك شرطةً ولا يُخترع: عيّنةٌ غير مرتبطة واقعةٌ لا فراغُ عرض. */}
                    {(t.samples as { code: string } | null)?.code ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge tone={TEST_STATUS_TONE[t.status as TestStatus]}>{TEST_STATUS_AR[t.status as TestStatus]}</Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(t.performed_date)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
                  <Link href={`/certificates/${cert.id}`} className="-my-1.5 inline-block py-1.5 font-mono text-sm font-semibold text-navy hover:text-gold-600">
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

      {/* Archive: field sheets, site photos, correspondence for this request (spec §4) */}
      <div className="mt-5">
        <AttachmentsCard
          entityType="service_request"
          entityId={id}
          items={(attachments ?? []) as AttachmentItem[]}
          revalidate={`/requests/${id}`}
          title="أرشيف الطلب (كشوف حقلية ومستندات)"
        />
      </div>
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
