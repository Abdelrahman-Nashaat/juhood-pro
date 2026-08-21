import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { TEST_KEY_AR, type ReportStatus, type ReportType, type TestKey } from "@/lib/types";
import { ReportContentSchema, blockTestIds, type Block } from "@/lib/reports/blocks";
import { ReportEditor } from "./report-editor";
import type { AvailableTest, AvailableBorehole } from "./block-editor";
import type { AttachmentRow } from "./attachments-panel";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("reports").select("serial, title").eq("id", id).maybeSingle();
  return { title: pageTitle("تحرير تقرير", data?.serial, data?.title) };
}

export default async function ReportEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  if (!ctx?.can("reports.edit")) redirect(`/reports/${id}`);

  const supabase = await createClient();
  const { data: report } = await supabase.from("reports").select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!report) notFound();

  const parsed = ReportContentSchema.safeParse(report.content);
  const content = parsed.success ? parsed.data : { blocks: [] as Block[] };

  // Available tests for pickers: referenced ones + the report's request tests (or recent).
  const referenced = [...new Set(content.blocks.flatMap(blockTestIds))];
  const reqTests = report.request_id
    ? (await supabase.from("tests").select("id, test_key, samples(code)").eq("request_id", report.request_id).is("deleted_at", null)).data ?? []
    : (await supabase.from("tests").select("id, test_key, samples(code)").is("deleted_at", null).order("created_at", { ascending: false }).limit(50)).data ?? [];
  const refExtra = referenced.length
    ? (await supabase.from("tests").select("id, test_key, samples(code)").in("id", referenced)).data ?? []
    : [];

  const byId = new Map<string, AvailableTest>();
  for (const t of [...reqTests, ...refExtra]) {
    const code = (t as typeof t & { samples: { code: string } | null }).samples?.code;
    byId.set(t.id, { id: t.id, label: `${TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key}${code ? ` — ${code}` : ""}` });
  }
  const tests = [...byId.values()];

  const { data: atts } = await supabase.from("report_attachments").select("id, name, size_bytes").eq("report_id", id).order("created_at", { ascending: false });
  const attachments: AttachmentRow[] = atts ?? [];

  // Boreholes the log block can pull its strata from: the report's own project first, so a
  // study for one project doesn't offer another project's holes.
  const projectId = report.request_id
    ? (await supabase.from("service_requests").select("project_id").eq("id", report.request_id).maybeSingle()).data?.project_id ?? null
    : null;
  let bhQuery = supabase.from("boreholes").select("id, code, projects(name_ar)").is("deleted_at", null).order("code");
  if (projectId) bhQuery = bhQuery.eq("project_id", projectId);
  const { data: bhRows } = await bhQuery.limit(200);
  const boreholes: AvailableBorehole[] = (bhRows ?? []).map((b) => ({
    id: b.id,
    label: `${b.code}${b.projects?.name_ar ? ` — ${b.projects.name_ar}` : ""}`,
  }));

  return (
    <div>
      <div className="mb-4">
        <h1 className="font-display text-xl font-bold text-navy">تحرير التقرير</h1>
        <p className="text-sm text-muted-foreground">اسحب الكتل لإعادة الترتيب؛ الكتل المحسوبة تُعاد حَوسبتها تلقائيًا من بيانات الاختبار.</p>
      </div>
      <ReportEditor
        reportId={id}
        status={report.status as ReportStatus}
        reportType={report.report_type as ReportType}
        initialTitle={report.title}
        initialContent={content}
        tests={tests}
        boreholes={boreholes}
        attachments={attachments}
      />
    </div>
  );
}
