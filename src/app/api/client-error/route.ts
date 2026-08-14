import { NextResponse } from "next/server";
import { getCurrentEmployee } from "@/lib/auth/current-employee";
import { reportError } from "@/lib/observability/report";
import { truncate } from "@/lib/observability/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * مستقبِل أخطاء المتصفّح. الانهيار في العميل لا يمرّ بأي مصفاة خادم، فبدون هذا المسار
 * يبقى صفرَ ظهور مهما تكرّر.
 *
 * مغلق عمدًا: **موظّف مسجَّل فقط** (والوسيط يعيد غير المسجَّل إلى /login قبل الوصول
 * أصلًا)، وجسم محدود الحجم، وسقف لكل موظّف داخل النسخة. نقطة كتابة عامة بلا هذه
 * القيود تصبح مضخّة تلويث لصندوق الأخطاء نفسه.
 */
const MAX_BODY_BYTES = 8_000;
const WINDOW_MS = 60_000;
const MAX_PER_EMPLOYEE = 10;
const seen = new Map<string, { n: number; until: number }>();

function allow(employeeId: string): boolean {
  const now = Date.now();
  const slot = seen.get(employeeId);
  if (!slot || now > slot.until) {
    seen.set(employeeId, { n: 1, until: now + WINDOW_MS });
    if (seen.size > 200) for (const [k, v] of seen) if (now > v.until) seen.delete(k);
    return true;
  }
  slot.n += 1;
  return slot.n <= MAX_PER_EMPLOYEE;
}

export async function POST(req: Request) {
  const employee = await getCurrentEmployee();
  if (!employee) return NextResponse.json({ ok: false }, { status: 401 });
  if (!allow(employee.id)) return NextResponse.json({ ok: true, throttled: true });

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return NextResponse.json({ ok: false, error: "too_large" }, { status: 413 });

  let body: { message?: unknown; stack?: unknown; digest?: unknown; where?: unknown; path?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  const message = truncate(String(body.message ?? "").trim() || "خطأ في المتصفّح بلا رسالة", 500);
  // ‏تُبنى نسخة Error ليمرّ المكدّس عبر نفس مسار التعتيم الذي تمرّ به أخطاء الخادم.
  const err = new Error(message);
  if (typeof body.stack === "string") err.stack = truncate(body.stack, 4000);

  const ref = await reportError({
    source: "client",
    event: `client.${typeof body.where === "string" && body.where ? body.where : "boundary"}`,
    error: err,
    route: typeof body.path === "string" ? truncate(body.path, 200) : null,
    method: "CLIENT",
    digest: typeof body.digest === "string" ? truncate(body.digest, 64) : null,
    employeeId: employee.id,
    context: { user_agent: truncate(req.headers.get("user-agent") ?? "", 200) },
  });

  return NextResponse.json({ ok: true, ref });
}
