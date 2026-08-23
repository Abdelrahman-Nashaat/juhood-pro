import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { AccreditationForm } from "@/components/settings/accreditation-form";
import type { CompanySettings } from "@/lib/types";

export const metadata = { title: "الترخيص والاعتماد | جهود برو" };

/**
 * ‏صفحةٌ مستقلّة لهويّة المختبر الرسمية.
 *
 * ‏**لماذا مستقلّة عن `/settings`:** تلك صفحة بيانات الشركة والعنوان الوطني وربط الفوترة.
 * ‏وهذه حقولٌ قيمةٌ خاطئة فيها تُنتج **ادّعاءً كاذبًا على وثيقة رسمية** — وخلطُها بحقل
 * ‏الهاتف في نموذجٍ واحد يجعلها تُملأ بنفس خفّة ملء الهاتف. الفصلُ هنا رسالةٌ بذاته.
 */
export default async function AccreditationSettingsPage() {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("employees.manage")) redirect("/dashboard");

  const supabase = await createClient();
  const [{ data: settings }, { data: scope }] = await Promise.all([
    supabase.from("company_settings").select("*").eq("id", true).maybeSingle(),
    supabase.from("accredited_scope").select("test_key, standard, valid_from, valid_to").order("test_key"),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <Link href="/settings" className="-my-1.5 inline-flex items-center gap-1.5 py-1.5 text-sm text-navy hover:text-gold-600">
          <ArrowRight className="h-4 w-4" /> رجوع للإعدادات
        </Link>
      </div>
      <PageHeader
        title="الترخيص والاعتماد"
        description="أرقام الهويّة الرسمية للمختبر، ومكان ظهور كلٍّ منها على الوثائق المطبوعة."
      />
      <AccreditationForm settings={(settings ?? null) as Partial<CompanySettings> | null} scope={scope ?? []} />
    </div>
  );
}
