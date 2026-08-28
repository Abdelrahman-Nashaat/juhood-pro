/**
 * سطر سجلّ واحد مُهيكل (JSON) — يعمل على الخادم وفي المتصفّح.
 *
 * لماذا JSON وليس نصًّا حرًّا: سجلّات Vercel قابلة للبحث والتصفية بالحقول، و«فشل الإدراج»
 * المكتوبة بعشر صيغ مختلفة لا يمكن تجميعها ولا عدّها. الشكل الموحَّد هو ما يجعل السؤال
 * «كم مرة حدث هذا الأسبوع؟» قابلًا للإجابة أصلًا.
 *
 * ⚠️ لا يستورد `server-only` عمدًا: حدود الخطأ في العميل (`(app)/error.tsx`) ومصدّر
 * الرسوم يستعملانه أيضًا. طبقة قاعدة البيانات وحدها خادمية — انظر `report.ts`.
 */
export type LogLevel = "info" | "warn" | "error";
export type LogFields = Record<string, unknown>;

/** مفاتيح لا تُكتب قيمتها في سجلّ أبدًا مهما كان مصدرها. */
const SECRET_KEY_RE = /(secret|token|password|passwd|authorization|cookie|api[-_]?key|service[-_]?role|dsn|signature|private[-_]?key)/i;

const MAX_STRING = 500;
const MAX_STACK = 4000;
const MAX_ARRAY = 20;
const MAX_DEPTH = 4;

/** خطأ Postgres/PostgREST كما يصل من supabase-js. */
type PgLikeError = { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };

function isPgLike(v: object): v is PgLikeError {
  return "message" in v && ("code" in v || "hint" in v || "details" in v);
}

export function truncate(s: string, max = MAX_STRING): string {
  return s.length <= max ? s : `${s.slice(0, max)}…[+${s.length - max}]`;
}

/**
 * ينظّف قيمة قبل تسجيلها أو تخزينها: يحذف قيم المفاتيح السرّية، ويقصّ النصوص الطويلة،
 * ويحدّ العمق والطول. التعتيم **قبل** الكتابة لا بعدها — الصف المخزَّن يُقرأ لاحقًا من
 * واجهة، وما لم يُكتب لا يمكن أن يتسرّب.
 */
export function redact(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === "string") return truncate(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "function" || typeof value === "symbol") return `[${typeof value}]`;

  if (value instanceof Error) {
    return {
      name: value.name,
      message: truncate(value.message),
      stack: value.stack ? truncate(value.stack, MAX_STACK) : null,
    };
  }
  if (depth >= MAX_DEPTH) return "[depth]";
  if (Array.isArray(value)) {
    const head = value.slice(0, MAX_ARRAY).map((v) => redact(v, depth + 1));
    return value.length > MAX_ARRAY ? [...head, `…[+${value.length - MAX_ARRAY}]`] : head;
  }
  if (typeof value === "object") {
    // خطأ المزوّد يحمل `details`/`hint` وقد يتضمّنان قيم صفوف — نبقي الرمز والرسالة فقط.
    if (isPgLike(value)) {
      return { code: value.code ?? null, message: truncate(String(value.message ?? "")) };
    }
    const out: LogFields = {};
    for (const [k, v] of Object.entries(value as LogFields)) {
      out[k] = SECRET_KEY_RE.test(k) ? "[redacted]" : redact(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

/** رسالة قابلة للقراءة من أي شكل خطأ (Error، خطأ Postgres، نص، أو غير ذلك). */
export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || err.name;
  if (typeof err === "string") return err;
  /*
   * ‏**رسالةٌ فارغة ليست رسالة.** استعلامُ عدٍّ بـ`head: true` لا يُرجع جسمًا، فلا يجد
   * ‏`supabase-js` ما يفكّه عند الخطأ ويُخرج `{ message: "" }` وحدَها — بلا `code` ولا
   * ‏`details`. فكانت الحادثة تصل صندوق `/audit/errors` **بسطرٍ فارغ**: يعرف المدير أنّ
   * ‏شيئًا وقع في `/dashboard` ولا يعرف ماذا. (نفسُ الاستعلام بجسمٍ يُخرج
   * ‏`column … does not exist` كاملة — فالفراغُ خاصّيةُ `head` لا خاصّيةُ الخطأ.)
   * ‏فإن خلا الحقل نزلنا إلى تمثيل الكائن، ثم إلى `String`.
   */
  if (err && typeof err === "object" && "message" in err) {
    const m = String((err as { message: unknown }).message ?? "").trim();
    if (m) return m;
  }
  try {
    return JSON.stringify(err) ?? String(err);
  } catch {
    return String(err);
  }
}

/**
 * ‏**خطأُ ردٍّ من Supabase موصوفًا بما يكفي للتصرّف.**
 *
 * ‏استعلامُ عدٍّ بـ`head: true` لا جسمَ له، فخطؤه `{ message: "" }` بلا `code` ولا
 * ‏`details` — و«حدث خطأ» بلا وصفٍ في صندوق `/audit/errors` لا يقود إلى شيء. والحالةُ
 * ‏وحدَها تفصل ما يجب أن يُفصَل: **٤٠١/٤٠٣ منعٌ بـRLS** (صلاحيةٌ ناقصة يُصلحها المدير
 * ‏بنقرة)، **٤٠٠ استعلامٌ خاطئ** (عيبُ برمجة)، **5xx عطلُ قاعدة** (يمرّ من تلقائه).
 * ‏فحين تخلو الرسالة تُبنى من الحالة، وتُلحَق بها دائمًا.
 */
export function describeDbError(res: { error: unknown; status?: number; statusText?: string }): Error {
  const raw = errorMessage(res.error);
  const empty = !raw || raw === '{"message":""}' || raw === "{}";
  const where = res.status ? `${res.status}${res.statusText ? ` ${res.statusText}` : ""}` : "بلا حالة";
  const what = empty ? `استعلامٌ فشل بلا رسالة — الحالة ${where}` : `${raw} — الحالة ${where}`;
  return new Error(what);
}

export function errorStack(err: unknown): string | null {
  return err instanceof Error && err.stack ? truncate(err.stack, MAX_STACK) : null;
}

/**
 * يكتب سطرًا واحدًا. **لا يرمي أبدًا** — مسجّلٌ يُسقط الطلب الذي كان يسجّله أسوأ من
 * غياب السجلّ كلّه.
 */
export function log(level: LogLevel, event: string, fields?: LogFields): void {
  try {
    const line = JSON.stringify({
      t: new Date().toISOString(),
      lvl: level,
      evt: event,
      ...(fields ? (redact(fields) as LogFields) : null),
    });
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  } catch {
    try {
      console.error(`{"lvl":"${level}","evt":"${event}","note":"log serialization failed"}`);
    } catch {
      /* لا شيء أبعد من هذا */
    }
  }
}

export const logInfo = (event: string, fields?: LogFields) => log("info", event, fields);
export const logWarn = (event: string, fields?: LogFields) => log("warn", event, fields);
export const logError = (event: string, fields?: LogFields) => log("error", event, fields);
