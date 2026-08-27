import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus, Building2, Phone, Mail, MapPin, FileText, FolderKanban, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { ProjectForm } from "../../projects/project-form";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  CLIENT_TYPE_AR, PROJECT_STATUS_AR, REQUEST_STATUS_AR, REQUEST_STATUS_TONE,
  type Installment, type Invoice, type Payment,
} from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { ClientForm } from "../client-form";
import { ClientFinancials } from "./client-financials";
import { AttachmentsCard, type AttachmentItem } from "@/components/attachments-card";
import { ClientAgreementCard } from "./agreement-card";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("name_ar, code").eq("id", id).maybeSingle();
  return { title: pageTitle("عميل", data?.name_ar, data?.code) };
}

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  const canManage = ctx?.can("clients.manage") ?? false;
  const canFinance = ctx?.can("finance.view") ?? false;
  const canProjects = ctx?.can("projects.manage") ?? false;

  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("*").eq("id", id).maybeSingle();
  if (!client) notFound();

  const [{ data: projects }, { data: requests }, { data: attachments }] = await Promise.all([
    supabase.from("projects").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    supabase.from("service_requests").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    supabase.from("attachments").select("id, name, doc_type, mime_type, size_bytes, created_at")
      .eq("entity_type", "client").eq("entity_id", id).is("deleted_at", null)
      .order("created_at", { ascending: false }),
  ]);

  let invoices: Invoice[] = [];
  let payments: Payment[] = [];
  const installmentsByInvoice: Record<string, Installment[]> = {};
  let agreement: { agreed_amount: number; installments_count: number | null; notes: string | null } | null = null;
  if (canFinance) {
    const [{ data: inv }, { data: pay }] = await Promise.all([
      supabase.from("invoices").select("*").eq("client_id", id).order("created_at", { ascending: false }),
      supabase.from("payments").select("*").eq("client_id", id).order("paid_at", { ascending: false }),
    ]);
    invoices = inv ?? [];
    payments = pay ?? [];
    /*
     * ‏المبلغ المتّفق عليه — لا يُقرأ إلّا هنا. وRLS يمنعه عمّن لا يملك `finance.view`
     * ‏حتى لو استُدعي مباشرةً، فالحارسُ في القاعدة والشرطُ هنا اقتصادٌ في الاستعلام لا حماية.
     */
    const { data: agr } = await supabase
      .from("client_agreements")
      .select("agreed_amount, installments_count, notes")
      .eq("client_id", id).is("deleted_at", null).maybeSingle();
    agreement = agr ?? null;
    if (invoices.length) {
      const { data: insts } = await supabase
        .from("installments")
        .select("*")
        .in("invoice_id", invoices.map((i) => i.id))
        .order("seq");
      for (const it of insts ?? []) {
        (installmentsByInvoice[it.invoice_id] ??= []).push(it as Installment);
      }
    }
  }

  return (
    <div>
      <PageHeader title={client.name_ar} description={`${CLIENT_TYPE_AR[client.client_type]} · ${client.code}`} backHref="/clients" backLabel="كل العملاء">
        {canManage && (
          <ClientForm
            mode="edit"
            client={client}
            trigger={<Button variant="outline"><Pencil className="h-4 w-4" /> تعديل</Button>}
          />
        )}
      </PageHeader>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview"><Building2 className="h-4 w-4" /> نظرة عامة</TabsTrigger>
          <TabsTrigger value="requests"><FileText className="h-4 w-4" /> الطلبات ({requests?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="projects"><FolderKanban className="h-4 w-4" /> المشاريع ({projects?.length ?? 0})</TabsTrigger>
          {canFinance && <TabsTrigger value="finance"><Wallet className="h-4 w-4" /> الحساب المالي</TabsTrigger>}
        </TabsList>

        <TabsContent value="overview">
          <Card>
            <CardContent className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <Info label="الاسم (إنجليزي)" value={client.name_en} dir="ltr" />
              <Info label="السجل التجاري" value={client.cr_number} dir="ltr" />
              <Info label="الرقم الضريبي" value={client.vat_number} dir="ltr" />
              <Info label="الهاتف" value={client.phone} dir="ltr" icon={<Phone className="h-3.5 w-3.5" />} />
              <Info label="البريد الإلكتروني" value={client.email} dir="ltr" icon={<Mail className="h-3.5 w-3.5" />} />
              <Info label="المدينة" value={client.city} icon={<MapPin className="h-3.5 w-3.5" />} />
              <Info label="الحي" value={client.district} />
              <Info label="العنوان الوطني" value={client.national_address} />
              <Info label="مسؤول التواصل" value={client.contact_person} />
              <Info label="هاتف مسؤول التواصل" value={client.contact_phone} dir="ltr" />
              <Info label="تاريخ الإضافة" value={formatDate(client.created_at)} />
              <div className="sm:col-span-2 lg:col-span-3">
                <Info label="ملاحظات" value={client.notes} />
              </div>
            </CardContent>
          </Card>

          {/* Archive: contracts + client documents (spec §4) */}
          <div className="mt-4">
            <AttachmentsCard
              entityType="client"
              entityId={id}
              items={(attachments ?? []) as AttachmentItem[]}
              revalidate={`/clients/${id}`}
              title="أرشيف العميل (العقود والمستندات)"
            />
          </div>
        </TabsContent>

        <TabsContent value="requests">
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الرقم التسلسلي</TableHead>
                  <TableHead>العنوان</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead>تاريخ الاستلام</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(!requests || requests.length === 0) && <TableEmpty colSpan={4}>لا توجد طلبات لهذا العميل.</TableEmpty>}
                {requests?.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">
                      <Link href={`/requests/${r.id}`} className="text-navy hover:text-gold-600">{r.serial}</Link>
                    </TableCell>
                    <TableCell>{r.title ?? "—"}</TableCell>
                    <TableCell><Badge tone={REQUEST_STATUS_TONE[r.status]}>{REQUEST_STATUS_AR[r.status]}</Badge></TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(r.received_date)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="projects">
          <Card>
            {canProjects && (
              <div className="flex items-center justify-between border-b border-border p-4">
                <p className="text-sm text-muted-foreground">مشاريع هذا العميل — الطلبات والعينات تُنسب إليها.</p>
                <ProjectForm
                  clients={[{ id: client.id, name_ar: client.name_ar, code: client.code }]}
                  fixedClientId={client.id}
                  trigger={
                    <Button size="sm">
                      <Plus className="h-4 w-4" /> مشروع جديد
                    </Button>
                  }
                />
              </div>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الكود</TableHead>
                  <TableHead>اسم المشروع</TableHead>
                  <TableHead>الحالة</TableHead>
                  <TableHead>الموقع</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(!projects || projects.length === 0) && <TableEmpty colSpan={4}>لا توجد مشاريع لهذا العميل.</TableEmpty>}
                {projects?.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.code}</TableCell>
                    <TableCell>
                      <Link href={`/projects/${p.id}`} className="font-semibold text-navy hover:text-gold-600">
                        {p.name_ar}
                      </Link>
                    </TableCell>
                    <TableCell><Badge tone="neutral">{PROJECT_STATUS_AR[p.status]}</Badge></TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.location ?? p.city ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {canFinance && (
          <TabsContent value="finance">
            <div className="mb-4">
              <ClientAgreementCard
                clientId={client.id}
                agreement={agreement}
                invoicedTotal={invoices.reduce((t, i) => t + Number(i.total ?? 0), 0)}
                paidTotal={payments.reduce((t, p) => t + Number(p.amount ?? 0), 0)}
                canManage={ctx?.can("finance.manage") ?? false}
              />
            </div>
            <ClientFinancials
              clientId={client.id}
              invoices={invoices}
              payments={payments}
              installmentsByInvoice={installmentsByInvoice}
              requests={(requests ?? []).map((r) => ({ id: r.id, serial: r.serial, title: r.title }))}
            />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

function Info({ label, value, dir, icon }: { label: string; value?: string | null; dir?: "ltr" | "rtl"; icon?: React.ReactNode }) {
  return (
    <div>
      <p className="mb-0.5 flex items-center gap-1 text-xs text-muted-foreground">{icon}{label}</p>
      <p className="text-sm font-medium text-navy" dir={dir}>{value || "—"}</p>
    </div>
  );
}
