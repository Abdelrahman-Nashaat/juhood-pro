import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * فحص صحّة التشغيل — يقرأه مراقب خارجي (UptimeRobot/Better Stack) كل بضع دقائق.
 *
 * لا يكفي «الصفحة ردّت»: أكثر الأعطال إيلامًا هنا أن Next حيّ بينما القاعدة غير قابلة
 * للوصول (مشروع Supabase موقوف، مفتاح منتهٍ، شبكة). لذلك يضرب الفحص القاعدة ضربة
 * واحدة رخيصة (عدّ بلا صفوف) ويردّ 503 إن فشلت — فالمراقب يرى العطل قبل أن يتصل
 * المهندس حمزة على الواتساب.
 *
 * ⚠️ عام بلا مصادقة عمدًا (وإلا لَما استطاع المراقب قراءته)، لذلك لا يكشف شيئًا:
 * لا أسماء جداول ولا نصّ خطأ من المزوّد ولا إصدارات ولا متغيّرات بيئة — حالة ومدّة فقط.
 *
 * ⚠️ **عقد**: `status = dbOk ? 200 : 503`. المراقب الخارجي (UptimeRobot، `803742440`) لا يفحص
 * كلمةً مفتاحية في الجسم — يعتمد رمز الحالة وحده. فتحويلُ هذا يومًا إلى «٢٠٠ دائمًا مع علَم
 * في الجسم» يُعطّل الإنذار بصمت: يبقى المراقب أخضر بينما القاعدة ميتة، وهو بعينه العطل الذي
 * وُجد هذا المسار لأجله. إن تغيّر العقد فيجب تحويل المراقب إلى نوع «كلمة مفتاحية» في اللحظة نفسها.
 */
export async function GET() {
  const startedAt = Date.now();

  let dbOk = false;
  try {
    const admin = createAdminClient();
    // HEAD + count = رحلة ذهاب وإياب واحدة بلا نقل صفوف.
    const { error } = await admin.from("company_settings").select("id", { count: "exact", head: true });
    dbOk = !error;
  } catch {
    dbOk = false;
  }

  const body = {
    status: dbOk ? "ok" : "degraded",
    db: dbOk,
    // نسخة النشر تُعرّف أي إصدار يعمل الآن دون كشف أي سرّ — يضبطها Vercel تلقائيًّا.
    deployment: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    latency_ms: Date.now() - startedAt,
    checked_at: new Date().toISOString(),
  };

  return NextResponse.json(body, {
    status: dbOk ? 200 : 503,
    headers: { "cache-control": "no-store, max-age=0" },
  });
}
