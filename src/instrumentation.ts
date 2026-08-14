/**
 * مصفاة الأخطاء الخادمية. يستدعيها Next لكل خطأ غير مُلتقَط في تصيير صفحة أو معالِج
 * مسار أو إجراء خادم — وهي المكان الوحيد الذي يرى الثلاثة معًا.
 *
 * ⚠️ الموضع مقصود: المشروع يستعمل `src/`، فالملف يجب أن يجاور `app/` داخل `src`.
 * وضعه في جذر المستودع لا يُنتج خطأً — لا يُستدعى أبدًا، وهو أسوأ فشل ممكن هنا.
 *
 * ما أثبتَته تجربة على بناء إنتاجي فعلي (ثلاث رميات مقصودة، لا تخمين):
 *   • تصيير صفحة (RSC): `err.digest` موجود — **ونفسه** يُطبع للمستخدم في حدّ الخطأ،
 *     فالمستخدم يقرأ «رمز المتابعة» ونحن نجده في الصندوق.
 *   • معالِج مسار (route handler): لا `digest` إطلاقًا (`ownKeys = [stack, message]`).
 *   • إجراء خادم (server action): لا `digest` إطلاقًا، و`routeType = "render"`.
 *   • تُستدعى مرّة واحدة لكل خطأ في الحالات الثلاث — لا تكرار.
 * لذلك لا يُبنى الربط على `digest` وحده: `reportError` يصدر `ref` خاصًّا بنا دائمًا.
 *
 * وهذه المصفاة تلتقط الانهيارات فقط. أكثر أخطاء هذا التطبيق شيوعًا ليست انهيارات
 * أصلًا — إجراءات تعيد `{ ok: false }` بهدوء — ولذلك تستدعي تلك المواضع `reportError`
 * مباشرةً. المصفاة نصف الصورة، لا الصورة.
 */
/** يُستدعى مرّة عند إقلاع الخادم — قبل أي طلب وقبل أي خطأ. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { announceSentryGap } = await import("@/lib/observability/report");
  announceSentryGap();
}

type RequestInfo = { path?: string; method?: string; headers?: Record<string, string> };
type ErrorContext = { routerKind?: string; routePath?: string; routeType?: string; renderSource?: string };

export async function onRequestError(err: unknown, request: RequestInfo, context: ErrorContext): Promise<void> {
  try {
    const method = request?.method ?? null;
    /*
     * لا يعطي Next نوعًا صريحًا لإجراء الخادم: يصل بـ`routeType = "render"` مع POST.
     * التمييز تجميليّ (يظهر في تصنيف الصندوق) ولا يترتّب عليه سلوك، فخطؤه لا يُخفي خطأ.
     */
    const isAction = context?.routeType === "render" && method === "POST";
    const payload = {
      source: (context?.routeType === "route" ? "request" : isAction ? "action" : "request") as
        | "request"
        | "action",
      event: `next.${context?.routeType ?? "unknown"}${isAction ? ".action" : ""}`,
      error: err,
      route: context?.routePath ?? request?.path ?? null,
      method,
      digest: (err as { digest?: string } | null)?.digest ?? null,
      context: {
        request_path: request?.path ?? null,
        router_kind: context?.routerKind ?? null,
        render_source: context?.renderSource ?? null,
        user_agent: request?.headers?.["user-agent"] ?? null,
      },
    };

    // بيئة الحافّة لا تملك `node:crypto` ولا عميل دور الخدمة — سطر سجلّ مُهيكل ثم توقّف.
    if (process.env.NEXT_RUNTIME !== "nodejs") {
      const { log, errorMessage } = await import("@/lib/observability/log");
      log("error", payload.event, { route: payload.route, method, msg: errorMessage(err), edge: true });
      return;
    }

    const { reportError } = await import("@/lib/observability/report");
    await reportError(payload);
  } catch {
    /* لا شيء يُرمى من المصفاة: خطؤها يُخفي الخطأ الأصلي. */
  }
}
