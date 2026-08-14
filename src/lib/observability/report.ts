import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { errorMessage, errorStack, log, redact, truncate, type LogFields } from "./log";
import { createErrorThrottle, fingerprintOf, newErrorRef } from "./fingerprint";

/**
 * الطريق الوحيد الذي يسلكه أي خطأ تشغيلي: سطر سجلّ مُهيكل **أولًا**، ثم صفّ في
 * `app_errors` ليصبح مرئيًّا داخل التطبيق، ثم إشعار للمدير إن كانت البصمة جديدة.
 *
 * ترتيب الطبقات ليس تفصيلًا: أكثر الأعطال إيلامًا هنا هو سقوط قاعدة البيانات نفسها —
 * وعندها تفشل طبقة القاعدة على كل خطأ. سجلّات التشغيل (stdout) هي الطبقة التي تبقى
 * حيّة في تلك الحالة بالذات، فهي **الأصل**، والصفّ إضافة فوقها لا بديل عنها.
 *
 * ولا يرمي هذا الملف أبدًا. مُبلِّغ الأخطاء الذي يُسقط الطلب الذي كان يبلّغ عنه يحوّل
 * عطلًا صغيرًا إلى انهيار.
 */
export type ErrorSource = "request" | "action" | "job" | "client";

export type ReportErrorInput = {
  source: ErrorSource;
  /** معرّف ثابت للحدث يُجمَّع به، مثل `reports.mirror_insert_failed`. */
  event: string;
  error: unknown;
  level?: "error" | "warn";
  route?: string | null;
  method?: string | null;
  /** بصمة Next — لأخطاء تصيير الصفحات فقط، وهي ما يراه المستخدم على الشاشة. */
  digest?: string | null;
  employeeId?: string | null;
  context?: LogFields;
};

const DEPLOYMENT = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local";
const DB_TIMEOUT_MS = 2500;

/** خانق تخزين الحوادث — منطقه وحدوده في `fingerprint.ts` حيث تختبره اختبارات الوحدة. */
const throttle = createErrorThrottle();

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    p,
    new Promise<null>((resolve) => {
      const t = setTimeout(() => resolve(null), ms);
      (t as unknown as { unref?: () => void }).unref?.();
    }),
  ]);
}

/**
 * يسجّل الخطأ ويعيد رمز الحادثة (`ref`). آمن للاستدعاء من أي مسار خادمي.
 */
export async function reportError(input: ReportErrorInput): Promise<string> {
  const ref = newErrorRef();
  const level = input.level ?? "error";
  const message = truncate(errorMessage(input.error), 1000);
  const stack = errorStack(input.error);
  const fingerprint = fingerprintOf(input.event, message, input.route);

  // ① الطبقة التي تبقى حيّة حتى لو سقطت القاعدة.
  log(level, input.event, {
    ref,
    fp: fingerprint,
    source: input.source,
    route: input.route ?? null,
    method: input.method ?? null,
    digest: input.digest ?? null,
    employee_id: input.employeeId ?? null,
    deployment: DEPLOYMENT,
    msg: message,
    stack,
    ...(input.context ?? {}),
  });

  // ② الصفّ الذي يجعله مرئيًّا داخل المنتج — بلا رمي، وبلا انتظار غير محدود.
  if (!throttle.allow(fingerprint, Date.now())) return ref;

  try {
    const admin = createAdminClient();
    const row = {
      level,
      source: input.source,
      event: input.event,
      message,
      ref,
      digest: input.digest ?? null,
      fingerprint,
      route: input.route ?? null,
      method: input.method ?? null,
      stack,
      employee_id: input.employeeId ?? null,
      deployment: DEPLOYMENT,
      context: (redact(input.context ?? {}) ?? {}) as Json,
    };
    const res = await withTimeout(Promise.resolve(admin.from("app_errors").insert(row)), DB_TIMEOUT_MS);
    if (res === null) {
      log("warn", "observability.persist_timeout", { ref, fp: fingerprint });
      return ref;
    }
    if (res.error) {
      log("warn", "observability.persist_failed", { ref, fp: fingerprint, error: res.error });
      return ref;
    }
    if (level === "error") await notifyIfNewFingerprint(fingerprint, input.event, message, ref);
  } catch (e) {
    // آخر شبكة: حتى بناء العميل الإداري قد يفشل (متغيّر بيئة ناقص).
    log("warn", "observability.persist_threw", { ref, fp: fingerprint, error: errorMessage(e) });
  }
  return ref;
}

/**
 * إشعار المدير عندما **لا يوجد لهذه البصمة بلاغ مفتوح** — لا عند أول ظهور على الإطلاق.
 *
 * الفرق جوهري لا تفصيلي: «أول ظهور» يعني أن خطأً وقع مرّتين في دقيقته الأولى يُشعِر
 * مرّة واحدة ثم **يصمت إلى الأبد**، بما في ذلك عودته بعد شهور وبعد أن أُغلق. المعيار
 * الصحيح هو ما يقوله زرّ «معالَج» نفسه: ما دام في الصندوق بلاغ مفتوح بهذه البصمة فقد
 * أُبلِغ المدير وانتهى الأمر؛ وإن أُغلق ثم تكرّر الخطأ فهذه خبر جديد يستحقّ جرسًا.
 */
async function notifyIfNewFingerprint(fingerprint: string, event: string, message: string, ref: string): Promise<void> {
  try {
    const admin = createAdminClient();
    /*
     * ‏القرار يُقرأ من القاعدة في كل مرّة، بلا ذاكرة داخل النسخة. ذاكرةٌ كهذه كانت ستوفّر
     * ‏استعلام عدٍّ رخيصًا (والخانق يحدّه أصلًا) مقابل عطلين حقيقيين: نسخة دافئة تبتلع
     * ‏تكرارًا **بعد** إغلاق البلاغ فلا يرنّ الجرس لعودة الخطأ، ونسخ متعدّدة قصيرة العمر
     * ‏تجعلها بلا أثر عمليًّا على أي حال. القاعدة هي المصدر الوحيد للحقيقة هنا.
     */
    const { count, error } = await admin
      .from("app_errors")
      .select("id", { count: "exact", head: true })
      .eq("fingerprint", fingerprint)
      .is("acknowledged_at", null)
      .neq("ref", ref); // استثناء الصفّ الذي أدرجناه للتوّ
    if (error) return;
    if ((count ?? 0) > 0) return;

    const { notify, roleRecipients } = await import("@/lib/notify");
    const managers = await roleRecipients(["manager"]);
    await notify({
      recipients: managers,
      kind: "system_error",
      title: `خطأ جديد في النظام — ${ref}`,
      body: truncate(`${event}: ${message}`, 300),
      entityType: "app_errors",
      entityId: fingerprint,
      href: `/audit/errors?q=${encodeURIComponent(ref)}`,
    });
  } catch {
    /* الإشعار أفضل-جهد بالتعريف؛ الصفّ محفوظ على أي حال. */
  }
}

/**
 * مقبس Sentry — غير مُركَّب عمدًا في هذه الدفعة.
 *
 * `@sentry/nextjs` تلتفّ على `next.config.ts` وتعدّل خط البناء لرفع خرائط المصدر، وهذا
 * سطح خطرٍ حقيقي على Next 16 مقابل صفر فائدة ما دام لا مفتاح DSN. إضافتها لاحقًا =
 * ملف واحد + تبعية، لا إعادة هيكلة.
 *
 * وإن ضُبط `SENTRY_DSN` يومًا بلا تركيب الحزمة فالصمت أسوأ احتمال: يظنّ من ضبطه أن
 * الأخطاء تصل إلى Sentry وهي لا تصل. تُستدعى من `register()` **عند الإقلاع** لا من
 * مسار الخطأ — فمن ضبط المفتاح على نشرٍ سليم يجب أن يعرف فورًا، لا بعد أول عطل.
 */
export function announceSentryGap(): void {
  if (!process.env.SENTRY_DSN) return;
  log("warn", "observability.sentry_dsn_set_but_not_installed", {
    note: "SENTRY_DSN مضبوط لكن لا ناقل مركَّب — الأخطاء تُسجَّل في سجلّ التشغيل وفي app_errors فقط",
  });
}
