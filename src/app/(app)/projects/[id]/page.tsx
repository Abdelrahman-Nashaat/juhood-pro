import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, MapPin, HardHat, CalendarDays, FileText, FlaskConical, Drill } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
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
  PROJECT_STATUS_AR,
  REQUEST_STATUS_AR,
  SAMPLE_TYPE_AR,
  type ProjectStatus,
} from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { ProjectForm } from "../project-form";
import { BoreholeForm } from "../../boreholes/borehole-form";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("name_ar, code").eq("id", id).maybeSingle();
  return { title: pageTitle("مشروع", data?.name_ar, data?.code) };
}

const STATUS_TONE: Record<ProjectStatus, "success" | "neutral" | "warning" | "danger"> = {
  active: "success",
  completed: "neutral",
  on_hold: "warning",
  cancelled: "danger",
};

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 text-gold-600">{icon}</span>
      <div>
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="text-sm font-medium text-navy">{value}</p>
      </div>
    </div>
  );
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const ctx = await getEmployeeContext();
  const canManage = ctx?.can("projects.manage") ?? false;

  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("*, clients(id, name_ar, code)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!project) notFound();

  const [{ data: requests }, { data: samples }, { data: clients }, { data: boreholes }] = await Promise.all([
    supabase
      .from("service_requests")
      .select("id, serial, title, status, received_date, due_date")
      .eq("project_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("samples")
      .select("id, code, sample_type, description, status, received_date, depth_from, depth_to")
      .eq("project_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase.from("clients").select("id, name_ar, code").is("deleted_at", null).order("name_ar"),
    supabase
      .from("boreholes")
      .select("id, code, location, total_depth, water_table_depth, drilled_date")
      .eq("project_id", id)
      .is("deleted_at", null)
      .order("code"),
  ]);

  const dateRange =
    project.start_date || project.end_date
      ? `${project.start_date ? formatDate(project.start_date) : "—"} ← ${project.end_date ? formatDate(project.end_date) : "—"}`
      : "—";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={project.name_ar}
        description={`${project.code ?? ""}${project.name_en ? ` · ${project.name_en}` : ""}`}
        backHref="/projects"
      >
        {/* ‏سجلّ الدكّ المجمَّع — `SAES-A-114 §5.2.1` يطلبه كل أسبوعين، وكان يُجمَّع
            ‏يدويًّا في إكسل. ويُعرض لكل مشروع لأن الحاجة إليه تُعرف من نوع العمل لا
            ‏من صلاحية المستخدم. */}
        <Button asChild variant="outline">
          <Link href={`/projects/${project.id}/compaction`}>سجلّ الدكّ المجمَّع</Link>
        </Button>
        {canManage && (
          <ProjectForm
            mode="edit"
            project={project}
            clients={clients ?? []}
            trigger={<Button variant="outline">تعديل المشروع</Button>}
          />
        )}
      </PageHeader>

      <Card className="p-5">
        <div className="mb-4 flex items-center gap-3">
          <Badge tone={STATUS_TONE[project.status]}>{PROJECT_STATUS_AR[project.status]}</Badge>
          <span className="text-sm text-muted-foreground">
            {requests?.length ?? 0} طلب · {samples?.length ?? 0} عينة
          </span>
        </div>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          <Fact
            icon={<Building2 className="h-4 w-4" />}
            label="العميل"
            value={project.clients?.name_ar ?? "—"}
          />
          <Fact icon={<MapPin className="h-4 w-4" />} label="المدينة" value={project.city ?? "—"} />
          <Fact icon={<MapPin className="h-4 w-4" />} label="الموقع" value={project.location ?? "—"} />
          <Fact icon={<HardHat className="h-4 w-4" />} label="المقاول" value={project.contractor ?? "—"} />
          <Fact icon={<HardHat className="h-4 w-4" />} label="الاستشاري" value={project.consultant ?? "—"} />
          <Fact icon={<CalendarDays className="h-4 w-4" />} label="المدة" value={dateRange} />
        </div>
        {project.description && (
          <p className="mt-5 whitespace-pre-wrap border-t border-border pt-4 text-sm leading-relaxed text-navy/80">
            {project.description}
          </p>
        )}
      </Card>

      <Card>
        <div className="flex items-center gap-2 border-b border-border p-4">
          <FileText className="h-4 w-4 text-gold-600" />
          <h2 className="font-semibold text-navy">طلبات الفحص</h2>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الرقم</TableHead>
              <TableHead>العنوان</TableHead>
              <TableHead>الحالة</TableHead>
              <TableHead>تاريخ الطلب</TableHead>
              <TableHead>التسليم</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(!requests || requests.length === 0) && (
              <TableEmpty colSpan={5}>لا توجد طلبات فحص مرتبطة بهذا المشروع بعد.</TableEmpty>
            )}
            {requests?.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">{r.serial}</TableCell>
                <TableCell>
                  <Link href={`/requests/${r.id}`} className="font-medium text-navy hover:text-gold-600">
                    {r.title}
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge tone="neutral">{REQUEST_STATUS_AR[r.status]}</Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDate(r.received_date)}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {r.due_date ? formatDate(r.due_date) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-2 border-b border-border p-4">
          <div className="flex items-center gap-2">
            <Drill className="h-4 w-4 text-gold-600" />
            <h2 className="font-semibold text-navy">الجسّات</h2>
          </div>
          {canManage && (
            <BoreholeForm
              projects={[{ id: project.id, name_ar: project.name_ar, code: project.code }]}
              fixedProjectId={project.id}
              trigger={<Button variant="outline" size="sm">إضافة جسّة</Button>}
            />
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الكود</TableHead>
              <TableHead>الموقع</TableHead>
              <TableHead>العمق (م)</TableHead>
              <TableHead>منسوب المياه (م)</TableHead>
              <TableHead>تاريخ الحفر</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(!boreholes || boreholes.length === 0) && (
              <TableEmpty colSpan={5}>لا توجد جسّات لهذا المشروع بعد.</TableEmpty>
            )}
            {boreholes?.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-mono text-xs">
                  {/*
                    ‏نفس علاج `/boreholes`: بلا `whitespace-nowrap` يلتفّ «BH-01» في عمودٍ
                    ‏ضيّق على الهاتف فيصير عرض الرابط ٢٠px — دون ٢٤ في WCAG 2.5.8.
                    ‏أُصلح هناك وفات هنا، ولم تره الكنسة لأن مشروع الإنتاج بلا جسّات: الصفّ
                    ‏لا يُصيَّر أصلًا. بيئةٌ مبذورة هي ما أظهره.
                  */}
                  <Link href={`/boreholes/${b.id}`} className="inline-block whitespace-nowrap py-1 text-navy hover:text-gold-600">{b.code}</Link>
                </TableCell>
                <TableCell className="text-sm">{b.location ?? "—"}</TableCell>
                <TableCell className="text-sm" dir="ltr">{b.total_depth ?? "—"}</TableCell>
                <TableCell className="text-sm" dir="ltr">{b.water_table_depth ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDate(b.drilled_date)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Card>
        <div className="flex items-center gap-2 border-b border-border p-4">
          <FlaskConical className="h-4 w-4 text-gold-600" />
          <h2 className="font-semibold text-navy">العينات</h2>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>الكود</TableHead>
              <TableHead>النوع</TableHead>
              <TableHead>الوصف</TableHead>
              <TableHead>العمق (م)</TableHead>
              <TableHead>تاريخ الاستلام</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(!samples || samples.length === 0) && (
              <TableEmpty colSpan={4}>لا توجد عينات مرتبطة بهذا المشروع بعد.</TableEmpty>
            )}
            {samples?.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">{s.code}</TableCell>
                <TableCell>
                  <Badge tone="neutral">{SAMPLE_TYPE_AR[s.sample_type]}</Badge>
                </TableCell>
                <TableCell className="text-sm">{s.description ?? "—"}</TableCell>
                <TableCell className="text-sm" dir="ltr">
                  {s.depth_from != null || s.depth_to != null
                    ? `${s.depth_from ?? "—"} – ${s.depth_to ?? "—"}`
                    : "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{formatDate(s.received_date)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
