import type { Metadata } from "next";
import { getCurrentEmployee } from "@/lib/auth/current-employee";
import { ROLE_LABELS_AR } from "@/lib/types";

export const metadata: Metadata = {
  title: "لوحة التحكم | جهود برو",
};

const KPIS = [
  { label: "طلبات قيد التنفيذ", value: "—" },
  { label: "تقارير معتمدة", value: "—" },
  { label: "العملاء", value: "—" },
  { label: "اختبارات هذا الشهر", value: "—" },
];

export default async function DashboardPage() {
  const employee = await getCurrentEmployee();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy">
          أهلاً، {employee?.full_name} 👋
        </h1>
        <p className="mt-1 text-sm text-navy/60">
          {employee && ROLE_LABELS_AR[employee.role]} · لوحة تحكم نظام مختبر جهود برو
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {KPIS.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-navy/10 bg-white p-5"
          >
            <p className="text-sm text-navy/55">{kpi.label}</p>
            <p className="mt-2 font-display text-3xl font-bold text-navy">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-dashed border-navy/15 bg-white p-8 text-center">
        <p className="text-navy/70">
          النظام قيد الإنشاء — الوحدات التالية (الطلبات، العملاء، الاختبارات،
          التقارير) قيد البناء وستظهر تباعًا.
        </p>
      </div>
    </div>
  );
}
