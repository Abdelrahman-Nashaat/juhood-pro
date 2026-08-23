import { ScanLine, ShieldAlert, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, isoHoursAgo } from "@/lib/utils";

/**
 * ‏نشاط التحقّق العلني على مستوى المختبر كلّه — خلال ٣٠ يومًا.
 *
 * ‏سجلّ الشهادة الواحدة يجيب «مَن فتح هذه؟». وهذا يجيب سؤالين لا يجيبهما ذاك:
 *
 * ‏١. **هل الرمز مُستعمَل أصلًا؟** رقمٌ واحد يقول إن الميزة حيّة أو ميتة. وقولُ صفر
 *    ‏صراحةً أنفع من إخفاء البطاقة: الغياب يُقرأ «لم أُبنَ»، والصفر يُقرأ «بُني ولم يُستعمل».
 *
 * ‏٢. **محاولاتٌ لرموز غير موجودة.** صفوفها بلا `certificate_id`، فلا تظهر في أي صفحة
 *    ‏شهادة إطلاقًا — وهي الإشارة الوحيدة التي يملكها المختبر على ورقةٍ تُقدَّم باسمه ولم
 *    ‏يُصدرها: رقمٌ مُختلَق، أو وثيقة انتُحلت. (في الإنتاج اليوم ١٣ منها، لم يرها أحد.)
 *
 * ‏والتأويل يُقال مع الرقم لا يُترك للقارئ: محاولةٌ فاشلة قد تكون خطأ طباعة، وقد تكون
 * ‏تزويرًا؛ الرقم وحده لا يفرّق، وادّعاءُ أنه يفرّق كذب.
 */

const WINDOW_HOURS = 24 * 30;

export async function VerificationActivity() {
  const supabase = await createClient();
  const since = isoHoursAgo(WINDOW_HOURS);

  /*
   * ‏استثناء حركة أدوات المختبر الآلية — كنسة الوصول تفتح `/verify/<token>` في كل تشغيل،
   * ‏وكل فتحةٍ تُسجَّل مسحًا، فكانت ستُراكم مرورًا يُقرأ عملًا لعملاء.
   *
   * ‏و`or` لا `not.ilike` وحده: في SQL تكون قيمة `null NOT ILIKE '…'` هي `null` لا `true`،
   * ‏فترشيحٌ ساذج كان **يُسقط كل صفٍّ بلا ترويسة** — وهي نداءات الـRPC المباشرة، أي صفوف
   * ‏حقيقية. وحذفٌ صامت لبيانات صحيحة أسوأ من الضجيج الذي جاء الترشيح ليزيله.
   */
  const NOT_TOOLING = "user_agent.is.null,user_agent.not.ilike.*jpro-lab-tooling*";

  const [total, missing, last] = await Promise.all([
    supabase.from("certificate_scans").select("*", { count: "exact", head: true })
      .gte("created_at", since).or(NOT_TOOLING),
    supabase.from("certificate_scans").select("*", { count: "exact", head: true })
      .gte("created_at", since).eq("result", "not_found").or(NOT_TOOLING),
    supabase.from("certificate_scans").select("created_at")
      .or(NOT_TOOLING).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);

  // ‏لا صمت على عطب: شريطٌ غائب يُقرأ «الميزة غير موجودة»، وصفرٌ يُقرأ «لم تُستعمل».
  if (total.error) {
    return (
      <p className="mb-4 text-xs text-muted-foreground">تعذّرت قراءة نشاط التحقّق العلني.</p>
    );
  }

  const opens = total.count ?? 0;
  const failed = missing.count ?? 0;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-border bg-white px-4 py-3">
      <span className="flex items-center gap-2 text-sm text-navy">
        <ScanLine className="h-4 w-4 text-gold-600" aria-hidden />
        <span className="font-semibold">{opens}</span>
        <span className="text-muted-foreground">فتحة لصفحة التحقّق خلال ٣٠ يومًا</span>
      </span>

      {failed > 0 && (
        <span className="flex items-center gap-2 text-sm">
          <ShieldAlert className="h-4 w-4 text-orange-600" aria-hidden />
          <span className="font-semibold text-orange-700">{failed}</span>
          <span className="text-muted-foreground">
            محاولة لرمزٍ غير موجود — خطأ طباعة، أو وثيقة لم يُصدرها المختبر
          </span>
        </span>
      )}

      {last.data?.created_at && (
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5" aria-hidden />
          آخر عملية <bdi dir="ltr" className="font-mono">{formatDateTime(last.data.created_at)}</bdi>
        </span>
      )}
    </div>
  );
}
