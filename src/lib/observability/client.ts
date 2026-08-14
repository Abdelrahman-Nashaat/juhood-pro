import { errorMessage, logError, truncate } from "./log";

/**
 * إبلاغ من المتصفّح. انهيار في العميل لا يترك أثرًا في أي سجلّ خادم — يراه المستخدم
 * وحده، ثم يغلق التبويب. هذه هي القناة الوحيدة التي تجعله مرئيًّا.
 *
 * أفضل-جهد بالكامل: لا يرمي ولا يمنع حدّ الخطأ من العرض. ويعيد رمز الحادثة (`ref`) عند
 * نجاحه، ليعرضه الحدّ للمستخدم — فبخلاف أخطاء تصيير الصفحات، لا يعطي Next أي `digest`
 * لانهيار في المتصفّح، وبدون رمزٍ ما لا يملك المستخدم ما يقوله للمدير سوى «طلع خطأ».
 */
export async function reportClientError(
  error: unknown,
  extra?: { digest?: string | null; where?: string },
): Promise<string | null> {
  const message = errorMessage(error);
  logError("client.boundary", { where: extra?.where ?? null, digest: extra?.digest ?? null, msg: message });
  try {
    const body = JSON.stringify({
      message: truncate(message, 500),
      stack: error instanceof Error && error.stack ? truncate(error.stack, 4000) : null,
      digest: extra?.digest ?? null,
      where: extra?.where ?? null,
      path: typeof window !== "undefined" ? window.location.pathname : null,
    });
    const res = await fetch("/api/client-error", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    const ref = (json as { ref?: unknown })?.ref;
    return typeof ref === "string" ? ref : null;
  } catch {
    /* لا شيء: الإبلاغ لا يجوز أن يزيد الطين بلّة */
    return null;
  }
}
