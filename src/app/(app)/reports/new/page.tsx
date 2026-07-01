import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { REPORT_TYPE_AR, type ReportType } from "@/lib/types";
import { NewReportForm, type TemplateOption } from "./new-report-form";

export const metadata: Metadata = { title: "تقرير جديد | جهود برو" };
export const dynamic = "force-dynamic";

export default async function NewReportPage() {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("reports.edit")) redirect("/reports");

  const supabase = await createClient();
  const { data: tpls } = await supabase
    .from("reports")
    .select("id, template_name, report_type")
    .eq("is_template", true)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  const templates: TemplateOption[] = (tpls ?? []).map((t) => ({
    id: t.id,
    name: t.template_name ?? "قالب",
    typeAr: REPORT_TYPE_AR[t.report_type as ReportType] ?? t.report_type,
  }));

  return (
    <div>
      <PageHeader title="تقرير جديد" description="ابدأ دراسة تربة مُجمَّعة أو تقرير اختبار مفرد من الصفر، أو من قالب محفوظ." />
      <NewReportForm templates={templates} />
    </div>
  );
}
