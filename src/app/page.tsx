const services = [
  "اختبار التربة",
  "اختبار الخرسانة",
  "اختبار الأسفلت",
  "اختبار مواد البناء",
];

export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-navy px-6 py-20 text-center text-white">
      {/* subtle gold glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-1/3 left-1/2 h-[60rem] w-[60rem] -translate-x-1/2 rounded-full bg-gold/10 blur-3xl"
      />

      <div className="relative z-10 flex max-w-2xl flex-col items-center gap-8">
        {/* Monogram mark */}
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-gold/70 font-display text-3xl font-bold text-gold">
          JP
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">
            شركة جهود برو المحدودة
          </h1>
          <p className="text-lg text-gold-300">
            لاختبار التربة ومواد البناء — Juhood Pro
          </p>
        </div>

        <p className="font-display text-2xl font-semibold text-gold sm:text-3xl">
          «جودة نختبرها.. وثقة نبني عليها»
        </p>

        <ul className="flex flex-wrap items-center justify-center gap-2">
          {services.map((s) => (
            <li
              key={s}
              className="rounded-full border border-gold/30 bg-white/5 px-4 py-1.5 text-sm text-white/90"
            >
              {s}
            </li>
          ))}
        </ul>

        <div className="mt-2 rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm text-white/70">
          النظام قيد الإنشاء — جارٍ بناء منصّة إدارة المختبر والتقارير المعتمدة.
        </div>

        <footer className="mt-6 text-xs text-white/40">
          الدمام · الفيصلية · +966&nbsp;55&nbsp;929&nbsp;9897 · jpro.sa
        </footer>
      </div>
    </main>
  );
}
