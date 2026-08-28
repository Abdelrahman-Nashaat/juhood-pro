import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { REPORT_TYPE_AR, type ReportType } from "@/lib/types";
import { TEST_KEY_AR, type TestKey } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { NewReportForm, type TemplateOption, type TestOption } from "./new-report-form";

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

  /*
   * ‏قائمةُ الاختبارات لخيار «تقرير اختبار مفرد».
   *
   * ‏كان الخيار **طريقًا مسدودًا**: يُرسل `mode: "blank"` بلا اختبار، فتُنشأ وثيقةٌ
   * ‏لا فحصَ فيها — ولا يمكن إضافةُ كتلةِ نتائج إليها لاحقًا لأنّ المحرّر يشترط
   * ‏اختبارًا مرتبطًا («لا توجد اختبارات مرتبطة بهذا التقرير»). فالمُنشأُ وثيقةٌ فارغة
   * ‏إلى الأبد. وكان السطرُ أسفل النموذج يحيل إلى زرٍّ في صفحة الاختبار **لا يظهر
   * ‏إلّا بعد الاعتماد**. مقيسٌ بالنقر.
   */
  const { data: testRows } = await supabase
    .from("tests")
    .select("id, test_key, performed_date, samples(code)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(100);
  const tests: TestOption[] = (testRows ?? []).map((t) => {
    const smp = (t as typeof t & { samples: { code: string } | null }).samples;
    return {
      id: t.id,
      label: [
        TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key,
        smp?.code ? `عيّنة ${smp.code}` : null,
        t.performed_date ? formatDate(t.performed_date) : "بلا تاريخ تنفيذ",
      ].filter(Boolean).join(" · "),
    };
  });

  return (
    <div>
      <PageHeader title="تقرير جديد" description="ابدأ دراسة تربة مُجمَّعة أو تقرير اختبار مفرد من الصفر، أو من قالب محفوظ." />
      <NewReportForm templates={templates} tests={tests} />
    </div>
  );
}
