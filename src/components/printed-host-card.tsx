import { ShieldCheck, ShieldAlert } from "lucide-react";
import { verifyHostHealth } from "@/lib/cert/qr";
import { SITE_URL_SOURCE, SITE_URL_SOURCE_AR } from "@/lib/cert/site-url";
import { Card } from "@/components/ui/card";

/**
 * Shows whether the domain we print into QR codes actually opens this system.
 *
 * Rendered where the damage would be done: the settings page (where the domain is
 * configured) and the certificate page (where the QR is about to be printed).
 *
 * This card exists because of a defect that ran for 41 days without a single symptom
 * inside the app: `NEXT_PUBLIC_SITE_URL` was `https://jpro.sa`, the company's WordPress
 * marketing site, so every certificate QR scanned to «الصفحة غير موجودة». Types, build
 * and tests were all green — none of them can know where a domain points. Only asking it
 * can, which is exactly what `verifyHostHealth()` does.
 *
 * Green is deliberately a quiet one-liner; a check that shouts when everything is fine
 * teaches people to ignore it on the day it isn't. `onlyWhenBroken` goes further and
 * renders nothing at all — right for the certificate page, where a healthy domain is
 * simply the expected state and the page's job is the document, not the plumbing.
 */
export async function PrintedHostCard({ onlyWhenBroken = false }: { onlyWhenBroken?: boolean }) {
  const health = await verifyHostHealth();

  if (health.ok) {
    if (onlyWhenBroken) return null;
    return (
      <Card className="flex items-center gap-3 px-5 py-3">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
        <p className="text-sm text-muted-foreground">
          النطاق المطبوع في رموز QR يفتح هذا النظام:{" "}
          <span dir="ltr" className="font-mono text-navy">{health.url}</span>
          {" — "}
          {/* ‏المصدر مذكور لأن «لماذا هذا النطاق تحديدًا؟» سؤال تشغيليّ لا تفصيل تقنيّ:
              وهو أيضًا ما سيُظهر فعليًّا أن نطاق Vercel تولّى الأمر يوم يُسنَد نطاق مخصّص. */}
          <span className="text-xs">{SITE_URL_SOURCE_AR[SITE_URL_SOURCE]}</span>
        </p>
      </Card>
    );
  }

  return (
    <Card className="border-red-300 bg-red-50/60">
      <div className="flex items-start gap-3 p-5">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div className="flex flex-col gap-2">
          <p className="font-display text-base font-bold text-red-800">
            النطاق المطبوع في رموز QR لا يفتح هذا النظام
          </p>
          <p className="text-sm text-red-900/90">
            {health.reason} أي شهادة أو ملصق يُطبع الآن سيحمل رمزًا يقود إلى صفحة خاطئة —
            والورقة تخرج من المكتب ولا يمكن تصحيحها بعدها.
          </p>
          <p className="text-sm text-red-900/90">
            النطاق المُهيَّأ حاليًّا:{" "}
            <span dir="ltr" className="font-mono">{health.url}</span> — مصدره:{" "}
            {SITE_URL_SOURCE_AR[SITE_URL_SOURCE]}
          </p>
          <p className="text-sm text-red-900/90">
            الإصلاح: احذف <span dir="ltr" className="font-mono">NEXT_PUBLIC_SITE_URL</span> من
            إعدادات النشر ليتولّى نطاق الإنتاج تلقائيًّا، أو اضبطه على نطاق يفتح هذا التطبيق
            فعلًا. ثمّ أعد تحميل هذه الصفحة — الفحص يسأل النطاق ولا يصدّقه.
          </p>
        </div>
      </div>
    </Card>
  );
}
