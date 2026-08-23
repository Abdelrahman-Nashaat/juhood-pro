import { ScanLine, Smartphone, Monitor, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { scanDevice, isHandheld } from "@/lib/cert/scan-device";

/**
 * ‏سجلّ فتح صفحة التحقّق لهذه الشهادة — النصف الغائب من دورة الـQR.
 *
 * ‏كان النظام **يسجّل** كل عملية مسح منذ اليوم الأول (`verify_certificate` تكتب صفًّا في
 * ‏`certificate_scans` على كل نداء)، ولا يعرضها في أي شاشة. فالماسح يرى الشهادة،
 * ‏والمختبر — صاحبها — لا يرى شيئًا. ٥٦ عملية على ٨ شهادات كانت في قاعدة الإنتاج بلا
 * ‏سطرٍ واحد في الواجهة يقرؤها.
 *
 * ‏وقيمتها ليست تقنية فقط: فتحُ العميل للرمز دليلٌ أن الوثيقة وصلته، وفتحُها من جهاز
 * ‏محمول عبر واتساب يقول كيف تُتداول أوراق المختبر فعلًا.
 *
 * ‏**ما لا يُعرض عمدًا:** عنوان IP. يُخزَّن لأنه دلو تحديد المعدّل في `verify_certificate`
 * ‏(٦٠ نداءً/٢٤ساعة)، ولا يضيف لموظّف المختبر شيئًا يتصرّف بناءً عليه، ويحوّل شاشةً
 * ‏تشغيلية إلى مسألة بيانات شخصية. فلا يُقرأ هنا أصلًا.
 */

/** ‏سقفٌ معلَن: يُطبَع العدد الكلّي بجانبه فلا يقرأ أحدٌ «٥٠» على أنها كلّ ما جرى. */
const MAX_ROWS = 50;

const RESULT_LABEL: Record<string, string> = {
  valid: "معتمدة",
  revoked: "ملغاة",
  superseded: "مستبدَلة",
  not_found: "غير موجودة",
};

const RESULT_TONE: Record<string, string> = {
  valid: "bg-green-50 text-green-700 ring-green-200",
  revoked: "bg-red-50 text-red-700 ring-red-200",
  superseded: "bg-orange-50 text-orange-700 ring-orange-200",
  not_found: "bg-muted text-muted-foreground ring-border",
};

export async function CertificateScanLog({ certId }: { certId: string }) {
  const supabase = await createClient();

  // ‏لا يُقرأ عمود `ip` إطلاقًا. و`count: exact` مع `limit` يُعيد الإجماليّ الحقيقي لا
  // ‏عدد الصفوف المُعادة، فيبقى السقف معلومًا ومُعلَنًا.
  const [recent, earliest] = await Promise.all([
    supabase
      .from("certificate_scans")
      .select("id, result, user_agent, created_at", { count: "exact" })
      .eq("certificate_id", certId)
      .order("created_at", { ascending: false })
      .limit(MAX_ROWS),
    supabase
      .from("certificate_scans")
      .select("created_at")
      .eq("certificate_id", certId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  // ‏خطأ الاستعلام لا يُبتلع: قائمةٌ فارغة تُقرأ «لم تُفتح قطّ» — وهي أسوأ من رسالة عطل،
  // ‏لأنها جوابٌ واثقٌ خاطئ عن سؤالٍ يُبنى عليه قرار.
  if (recent.error) {
    return (
      <Shell>
        <p className="flex items-center gap-2 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          ‏تعذّرت قراءة سجلّ التحقّق. أعد تحميل الصفحة.
        </p>
      </Shell>
    );
  }

  const rows = recent.data ?? [];
  const total = recent.count ?? rows.length;

  if (total === 0) {
    return (
      <Shell>
        <p className="text-sm leading-7 text-muted-foreground">
          ‏لم يفتح أحدٌ صفحة التحقّق لهذه الشهادة بعد. امسح رمز الـQR المطبوع عليها بكاميرا
          الجوال، وستظهر العملية هنا فورًا.
        </p>
      </Shell>
    );
  }

  return (
    <Shell>
      <dl className="mb-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
        <Stat label="مرّات الفتح" value={String(total)} />
        <Stat label="آخر فتحة" value={formatDateTime(rows[0]?.created_at)} ltr />
        <Stat label="أول فتحة" value={formatDateTime(earliest.data?.created_at)} ltr />
      </dl>

      <ul className="divide-y divide-border rounded-lg border border-border">
        {rows.map((r) => {
          const dev = scanDevice(r.user_agent);
          const Icon = isHandheld(dev.os) ? Smartphone : Monitor;
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                {/* ‏الوقت رقمٌ مختلط الاتجاه: بلا عزلٍ صريح يُعاد ترتيبه داخل فقرة عربية. */}
                <bdi dir="ltr" className="font-mono text-xs text-navy">{formatDateTime(r.created_at)}</bdi>
                <span className="truncate text-xs text-muted-foreground">{dev.label}</span>
              </span>
              <span
                className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ring-1 ${
                  RESULT_TONE[r.result] ?? RESULT_TONE.not_found
                }`}
              >
                {/* ‏ما رآه الماسح لحظتَها — لا الحالة الآن. شهادةٌ أُلغيت بعد فتحها تُبقي
                    ‏الصفَّ القديم على «معتمدة»، وهو الصدق: هذا ما عُرض عليه فعلًا. */}
                {RESULT_LABEL[r.result] ?? r.result}
              </span>
            </li>
          );
        })}
      </ul>

      {total > rows.length && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          ‏تُعرض آخر {rows.length} عملية من أصل {total}.
        </p>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-white p-4 print:hidden sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-bold text-navy">
        <ScanLine className="h-4 w-4 text-gold-600" aria-hidden />
        سجلّ التحقّق العلني
      </h2>
      {children}
    </section>
  );
}

function Stat({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold text-navy">
        {ltr ? <bdi dir="ltr" className="font-mono text-xs">{value}</bdi> : value}
      </dd>
    </div>
  );
}
