import type { Metadata } from "next";
import LoginForm from "./login-form";

export const metadata: Metadata = {
  title: "تسجيل الدخول | جهود برو",
};

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-white lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-1/3 left-1/2 h-[50rem] w-[50rem] -translate-x-1/2 rounded-full bg-gold/10 blur-3xl"
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-gold/70 font-display text-xl font-bold text-gold">
            JP
          </div>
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
          الدمام · الفيصلية · jpro.sa
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center lg:hidden">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-gold/70 font-display text-2xl font-bold text-gold">
              JP
            </div>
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

          <LoginForm />
        </div>
      </div>
    </div>
  );
}
