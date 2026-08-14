"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, HardHat, FlaskConical, Calculator, ChevronDown, Crown, Link2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { demoLogin, type DemoRole } from "@/lib/actions/auth";

const DEMO_ROLES: { role: DemoRole; label: string; desc: string; icon: React.ReactNode }[] = [
  { role: "manager", label: "مدير", desc: "صلاحيات كاملة", icon: <ShieldCheck className="h-5 w-5" /> },
  { role: "engineer", label: "مهندس", desc: "اعتماد وشهادات", icon: <HardHat className="h-5 w-5" /> },
  { role: "technician", label: "فني", desc: "إدخال الاختبارات", icon: <FlaskConical className="h-5 w-5" /> },
  { role: "accountant", label: "محاسب", desc: "الفوترة والمدفوعات", icon: <Calculator className="h-5 w-5" /> },
];

export default function LoginForm({
  demoEnabled = false,
  invitePending = false,
  nextPath = null,
}: {
  demoEnabled?: boolean;
  /** الدخول السريع مُهيّأ على الخادم، لكن هذا المتصفح لا يحمل كعكة الدعوة. */
  invitePending?: boolean;
  /**
   * الوجهة المقصودة، **مُصفّاة على الخادم** بـ`safeNextPath`. تصل إلى هنا مسارًا داخليًّا
   * أو null — لا يُقرأ من `window.location` هنا إطلاقًا حتى لا يعود مسار غير مفحوص.
   */
  nextPath?: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [pending, startTransition] = useTransition();
  const [showForm, setShowForm] = useState(!demoEnabled);

  function pickRole(role: DemoRole) {
    setError(null);
    startTransition(async () => {
      const res = await demoLogin(role, nextPath ?? undefined);
      // on success the server action redirects; only a failure returns here
      if (res?.error) setError(res.error);
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setError("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
      setLoading(false);
      return;
    }

    // ‏دخول البريد وكلمة المرور يهبط على لوحة التحكّم كما كان — إلا إن جاء صاحبه من رابط بعينه.
    router.push(nextPath ?? "/dashboard");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      {/* ── Quick demo access by role (Eng. Hamza's preview) — server-gated, hidden in production ── */}
      {demoEnabled && (
        <>
          <div className="flex flex-col gap-3">
            <p className="text-center text-sm font-medium text-navy">اختر حسابك للدخول</p>

            {/*
              حساب المالك الشخصي. النقرة نفسها واحدة، لكن السجل يسجّل **حمزة** لا هوية عرض
              مشتركة — وتوقيعه على التقارير يحمل اسمه. أُزيل هذا الزرّ سهوًا في e545f68
              (التزام يخصّ الشهادات) قبل أن يستخدمه ولو مرة، فأُعيد.
            */}
            <button
              type="button"
              onClick={() => pickRole("owner")}
              disabled={pending}
              className="flex items-center gap-3 rounded-xl border-2 border-gold/50 bg-gold/5 px-4 py-3.5 text-right transition hover:border-gold hover:bg-gold/10 hover:shadow-sm disabled:opacity-60"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-navy text-gold">
                <Crown className="h-5 w-5" />
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-bold text-navy">م. حمزة أبو تركي</span>
                <span className="text-[11px] text-muted-foreground">مالك المختبر — مدير النظام</span>
              </span>
            </button>

            <p className="text-center text-[11px] text-muted-foreground">أو استعرض النظام بعيون فريق العمل</p>
            <div className="grid grid-cols-2 gap-3">
              {DEMO_ROLES.map((r) => (
                <button
                  key={r.role}
                  type="button"
                  onClick={() => pickRole(r.role)}
                  disabled={pending}
                  className="flex flex-col items-center gap-1.5 rounded-xl border border-navy/15 bg-white px-3 py-4 text-center transition hover:border-gold hover:bg-gold/5 hover:shadow-sm disabled:opacity-60"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy/5 text-gold-600">{r.icon}</span>
                  <span className="text-sm font-semibold text-navy">{r.label}</span>
                  <span className="text-[11px] text-muted-foreground">{r.desc}</span>
                </button>
              ))}
            </div>
            {pending && <p className="text-center text-xs text-muted-foreground">جارٍ الدخول…</p>}
          </div>
        </>
      )}

      {/*
        الدعوة مُهيّأة لكنها ليست في هذا المتصفح. أشيع سبب: فُتح الرابط داخل متصفح واتساب
        المدمج، فحُفظت الكعكة هناك، ثم فُتح الموقع لاحقًا في كروم أو سفاري. بلا هذا الشرح
        يرى المالك نموذج بريد وكلمة مرور لا يملكهما، فيستنتج أن النظام معطّل.
      */}
      {invitePending && (
        <div className="rounded-xl border border-gold/40 bg-gold/5 p-4 text-sm leading-6 text-navy" role="status">
          <p className="flex items-center gap-2 font-semibold">
            <Link2 className="h-4 w-4 shrink-0 text-gold-600" aria-hidden />
            افتح رابط الدعوة في هذا المتصفح
          </p>
          <p className="mt-1.5 text-[13px] leading-6 text-navy/75">
            الدخول بنقرة واحدة متاح، لكنه مربوط بالمتصفح الذي فُتح فيه رابط الدعوة أول مرة.
            إن كنت فتحته من داخل واتساب فافتحه مرة أخرى من كروم أو سفاري — يكفي مرة واحدة،
            ويبقى بعدها سنة كاملة على هذا الجهاز.
          </p>
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>
      )}

      {/* ── Divider ── */}
      {demoEnabled && (
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-navy/10" />
          <span>أو</span>
          <span className="h-px flex-1 bg-navy/10" />
        </div>
      )}

      {/* ── Normal email/password login (kept for real accounts) ── */}
      {!showForm ? (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-navy/15 px-4 py-2.5 text-sm font-medium text-navy transition hover:bg-navy/5"
        >
          تسجيل الدخول بالبريد وكلمة المرور <ChevronDown className="h-4 w-4" />
        </button>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label htmlFor="email" className="text-sm font-medium text-navy">البريد الإلكتروني</label>
            <input
              id="email" type="email" required autoComplete="email" dir="ltr"
              value={email} onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-navy/15 bg-white px-4 py-2.5 text-left text-navy outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/30"
              placeholder="name@jpro.sa"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="password" className="text-sm font-medium text-navy">كلمة المرور</label>
            <input
              id="password" type="password" required autoComplete="current-password" dir="ltr"
              value={password} onChange={(e) => setPassword(e.target.value)}
              className="rounded-lg border border-navy/15 bg-white px-4 py-2.5 text-left text-navy outline-none transition focus:border-gold focus:ring-2 focus:ring-gold/30"
              placeholder="••••••••"
            />
          </div>
          <button
            type="submit" disabled={loading}
            className="mt-1 rounded-lg bg-navy px-4 py-3 font-semibold text-white transition hover:bg-navy-700 disabled:opacity-60"
          >
            {loading ? "جارٍ الدخول…" : "تسجيل الدخول"}
          </button>
        </form>
      )}
    </div>
  );
}
