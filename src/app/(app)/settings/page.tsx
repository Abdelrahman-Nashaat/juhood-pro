import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { PrintedHostCard } from "@/components/printed-host-card";
import { CompanySettingsForm } from "@/components/settings/company-settings-form";
import { ZatcaOnboardingPanel, type EgsStatus } from "@/components/settings/zatca-onboarding-panel";
import { activeZatcaEnv } from "@/lib/zatca/env";

export const metadata = { title: "الإعدادات | جهود برو" };

export default async function SettingsPage() {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("employees.manage")) redirect("/dashboard");

  const supabase = await createClient();
  const { data: settings } = await supabase.from("company_settings").select("*").eq("id", true).single();

  // EGS units live in a server-only table (no RLS policy) → read via the admin client and
  // expose ONLY non-secret status fields (never the key/secret/CSID) to the client.
  const admin = createAdminClient();
  const { data: egsRows } = await admin
    .from("zatca_egs_units")
    .select("environment, onboarding_status, org_identifier, egs_serial, compliance_request_id, production_csid")
    .eq("is_active", true);

  const egs: EgsStatus[] = (egsRows ?? []).map((r) => ({
    environment: r.environment,
    onboarding_status: r.onboarding_status,
    vat: r.org_identifier,
    serial: r.egs_serial,
    hasCompliance: !!r.compliance_request_id,
    hasProduction: !!r.production_csid,
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="الإعدادات" description="بيانات الشركة والعنوان الوطني والربط مع هيئة الزكاة والضريبة (فاتورة)" />
      {/* داخل Suspense: الفحص يطلب الشبكة، ونموذج بيانات الشركة لا يجب أن ينتظره. */}
      <Suspense fallback={null}>
        <PrintedHostCard />
      </Suspense>
      <CompanySettingsForm settings={settings ?? null} />
      <ZatcaOnboardingPanel egs={egs} env={activeZatcaEnv()} canOnboard={ctx.can("finance.manage")} />
    </div>
  );
}
