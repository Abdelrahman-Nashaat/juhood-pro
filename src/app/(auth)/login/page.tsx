import type { Metadata } from "next";
import { demoLoginEnabled, previewAccessGranted } from "@/lib/auth/demo";
import { safeNextPath } from "@/lib/auth/next-path";
import LoginForm from "./login-form";

export const metadata: Metadata = {
  title: "تسجيل الدخول | جهود برو",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; next?: string }>;
}) {
  // الحالتان مختلفتان ويجب أن تُقالا للزائر مختلفتين: «لا يوجد دخول سريع هنا» شيء،
  // و«الدخول السريع موجود لكن هذا المتصفح لا يحمل الدعوة» شيء آخر تمامًا. الثانية هي
  // ما يحدث فعلًا حين يُفتح رابط الدعوة داخل واتساب ثم يُفتح الموقع لاحقًا في المتصفح
  // العادي — نموذج بريد وكلمة مرور بلا تفسير يقرأه المالك «التطبيق مش شغال».
  const pickerConfigured = demoLoginEnabled();
  const demoEnabled = pickerConfigured && (await previewAccessGranted());
  const invitePending = pickerConfigured && !demoEnabled;
  const { reason, next } = await searchParams;
  // ‏يُصفّى على الخادم قبل أن يصل إلى العميل، فلا يُمرَّر إلى المتصفح إلا مسار داخليّ.
  const nextPath = safeNextPath(next);
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-white lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-1/3 left-1/2 h-[50rem] w-[50rem] -translate-x-1/2 rounded-full bg-gold/10 blur-3xl"
        />
        <div className="relative z-10 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-nav.png" alt="جهود برو" className="h-12 w-12 rounded-xl border border-gold/40 object-cover" />
          <div className="leading-tight">
            <p className="font-display text-lg font-bold">جهود برو</p>
            <p className="text-xs text-gold-300">لاختبار التربة ومواد البناء</p>
          </div>
        </div>

        <div className="relative z-10 space-y-4">
          <h2 className="font-display text-3xl font-bold leading-snug text-gold">
            «جودة نختبرها..
            <br />
            وثقة نبني عليها»
          </h2>
          <p className="max-w-sm text-sm leading-relaxed text-white/70">
            نظام إدارة المختبر: طلبات الاختبار، النتائج والمنحنيات العلمية،
            التقارير المعتمدة، والتحقق بالباركود.
          </p>
        </div>

        <p className="relative z-10 text-xs text-white/40">
          الدمام · حي المنار · jpro.sa
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-nav.png" alt="جهود برو" className="mx-auto mb-3 h-14 w-14 rounded-xl border border-gold/40 object-cover" />
            <p className="font-display text-xl font-bold text-navy">جهود برو</p>
          </div>

          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold text-navy">
              تسجيل الدخول
            </h1>
            <p className="mt-1 text-sm text-navy/60">
              أدخل بياناتك للوصول إلى نظام المختبر
            </p>
          </div>

          {/* ‏وصل من رابط بعينه (مسح ملصق عيّنة غالبًا) — يُقال له إنّه لن يضيع بعد الدخول. */}
          {nextPath && (
            <div className="mb-4 rounded-lg border border-gold/40 bg-gold/5 p-3 text-sm leading-6 text-navy" role="status">
              سجّل الدخول وسنُكمل بك إلى الصفحة التي فتحتها.
            </div>
          )}

          {reason === "inactive" && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900" role="alert">
              حسابك موقوف أو أُزيل من النظام. تواصل مع مدير المختبر لإعادة تفعيله، أو سجّل الدخول بحساب آخر.
            </div>
          )}

          <LoginForm demoEnabled={demoEnabled} invitePending={invitePending} nextPath={nextPath} />
        </div>
      </div>
    </div>
  );
}
