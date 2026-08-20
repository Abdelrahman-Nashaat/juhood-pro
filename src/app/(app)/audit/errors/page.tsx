import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { orIlike } from "@/lib/supabase/filters";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { formatDateTime, isoHoursAgo } from "@/lib/utils";
import type { BadgeTone } from "@/lib/types";
import { AckGroupButton } from "./ack-button";

export const metadata: Metadata = { title: "أخطاء النظام | جهود برو" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

const SOURCE_AR: Record<string, string> = {
  request: "طلب/صفحة",
  action: "إجراء",
  job: "مهمة مجدولة",
  client: "متصفّح",
};

const LEVEL_TONE: Record<string, BadgeTone> = { error: "danger", warn: "warning" };
const LEVEL_AR: Record<string, string> = { error: "خطأ", warn: "تحذير" };

export default async function SystemErrorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; state?: string; source?: string; fp?: string; page?: string }>;
}) {
  const ctx = await getEmployeeContext();
  // نفس بوّابة سجلّ التدقيق، ومطابِقة لسياسة RLS على الجدول حرفًا بحرف.
  if (!ctx || (!ctx.can("audit.view") && ctx.employee.role !== "manager")) redirect("/dashboard");

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const state = sp.state === "all" ? "all" : "open";

  const supabase = await createClient();

  let query = supabase
    .from("app_errors")
    .select(
      "id, occurred_at, level, source, event, message, ref, digest, fingerprint, route, method, stack, deployment, employee_id, context, acknowledged_at",
      { count: "exact" },
    )
    .order("occurred_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (state === "open") query = query.is("acknowledged_at", null);
  if (sp.source) query = query.eq("source", sp.source);
  if (sp.fp) query = query.eq("fingerprint", sp.fp);
  if (sp.q) {
    // ‏تُزال محارف بناء تعبير `or` في PostgREST حتى لا يكسر نصُّ البحث الاستعلام.
    const q = sp.q.replace(/[,()%*]/g, " ").trim();
    if (q) query = query.or(orIlike(["ref", "digest", "message", "event"], q));
  }

  const since24h = isoHoursAgo(24);
  const since7d = isoHoursAgo(24 * 7);
  const [{ data: rows, count }, { count: last24 }, { count: openCount }, { data: lastCheck }, { count: downChecks }] =
    await Promise.all([
      query,
      supabase.from("app_errors").select("id", { count: "exact", head: true }).gte("occurred_at", since24h),
      supabase.from("app_errors").select("id", { count: "exact", head: true }).is("acknowledged_at", null),
      // حارس التشغيل يعيش في القاعدة (هجرة 0024) — يسأل /api/health كل ٥ دقائق من آلة
      // أخرى، فيشهد على سقوط الموقع في الوقت الذي لا يعمل فيه أي كود هنا ليشهد.
      supabase
        .from("uptime_checks").select("checked_at, ok, status_code")
        .not("ok", "is", null).order("checked_at", { ascending: false }).limit(1).maybeSingle(),
      supabase
        .from("uptime_checks").select("id", { count: "exact", head: true })
        .eq("ok", false).gte("checked_at", since7d),
    ]);

  const actorIds = [...new Set((rows ?? []).map((r) => r.employee_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length
    ? await supabase.from("employees").select("id, full_name").in("id", actorIds)
    : { data: [] as { id: string; full_name: string }[] };
  const actorName = (id: string | null) => (id ? actors?.find((a) => a.id === id)?.full_name ?? "—" : "—");

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (sp.q) u.set("q", sp.q);
    if (sp.state) u.set("state", sp.state);
    if (sp.source) u.set("source", sp.source);
    if (sp.fp) u.set("fp", sp.fp);
    if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return s ? `/audit/errors?${s}` : "/audit/errors";
  };

  return (
    <div>
      <PageHeader
        title="أخطاء النظام"
        description="كل خطأ تشغيلي يُسجَّل هنا لحظة وقوعه — بلا انتظار شكوى من مستخدم"
        backHref="/audit"
        backLabel="سجل التدقيق"
      />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">خلال ٢٤ ساعة</p>
          <p className="text-2xl font-bold text-navy">{last24 ?? 0}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">بلاغات مفتوحة</p>
          <p className={`text-2xl font-bold ${(openCount ?? 0) > 0 ? "text-destructive" : "text-navy"}`}>{openCount ?? 0}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">النتائج المعروضة</p>
          <p className="text-2xl font-bold text-navy">{count ?? 0}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground">حارس التشغيل (فحص كل ٥ دقائق)</p>
          {lastCheck ? (
            <>
              <p className={`text-2xl font-bold ${lastCheck.ok ? "text-navy" : "text-destructive"}`}>
                {lastCheck.ok ? "يعمل" : `متوقّف (${lastCheck.status_code ?? "بلا جواب"})`}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                آخر فحص {formatDateTime(lastCheck.checked_at)} · انقطاعات ٧ أيام: {downChecks ?? 0}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">لا فحص بعد — أول نبضة خلال ٥ دقائق</p>
          )}
          {/*
            الشاهد الثاني، خارج المبنى كلّه: مراقب مستقلّ يسأل نفس المسار ويُرسل بريدًا وقت
            التوقّف. هذه البطاقة تُقرأ من داخل النظام — فإن سقط النظام لم تُقرأ أصلًا، ولذلك
            يستحقّ رابطُ صفحةٍ لا تعتمد عليه مكانًا هنا. يختفي الرابط بلا متغيّر البيئة.
          */}
          {process.env.UPTIME_STATUS_URL && (
            <a
              href={process.env.UPTIME_STATUS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-block py-1.5 text-[11px] font-medium text-gold-600 hover:underline"
            >
              صفحة الحالة الخارجية (تعمل حتى لو سقط هذا الموقع) ←
            </a>
          )}
        </CardContent></Card>
      </div>

      <Card className="mb-4">
        <CardContent className="p-4">
          <form method="get" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="q" className="text-xs text-muted-foreground">بحث (رمز المتابعة / الرسالة)</label>
              <input
                id="q" name="q" defaultValue={sp.q ?? ""} placeholder="مثال: K7P2-9QXA"
                className="rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-gold"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="state" className="text-xs text-muted-foreground">الحالة</label>
              <select
                id="state" name="state" defaultValue={state}
                className="rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-gold"
              >
                <option value="open">غير مُعالَج</option>
                <option value="all">الكل</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="source" className="text-xs text-muted-foreground">المصدر</label>
              <select
                id="source" name="source" defaultValue={sp.source ?? ""}
                className="rounded-lg border border-navy/15 bg-white px-3 py-2 text-sm text-navy outline-none focus:border-gold"
              >
                <option value="">الكل</option>
                {Object.entries(SOURCE_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <button type="submit" className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy-700">تصفية</button>
              <Link href="/audit/errors" className="rounded-lg border border-navy/15 px-4 py-2 text-sm text-navy hover:bg-muted">مسح</Link>
            </div>
          </form>
          {sp.fp && (
            <p className="mt-3 text-xs text-muted-foreground">
              معروض تكرار بصمة واحدة <span className="font-mono" dir="ltr">{sp.fp}</span> —{" "}
              <Link href={qs(1).replace(/([?&])fp=[^&]*&?/, "$1")} className="text-navy underline">عرض الكل</Link>
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الوقت</TableHead>
                <TableHead>المستوى</TableHead>
                <TableHead>المصدر</TableHead>
                <TableHead>الحدث والرسالة</TableHead>
                <TableHead>رمز المتابعة</TableHead>
                <TableHead>المستخدم</TableHead>
                <TableHead>النشر</TableHead>
                <TableHead className="text-left">إجراء</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(!rows || rows.length === 0) && (
                <TableEmpty colSpan={8}>
                  {state === "open" ? "لا أخطاء غير مُعالَجة — النظام هادئ." : "لا توجد سجلات مطابقة."}
                </TableEmpty>
              )}
              {rows?.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(r.occurred_at)}</TableCell>
                  <TableCell><Badge tone={LEVEL_TONE[r.level] ?? "neutral"}>{LEVEL_AR[r.level] ?? r.level}</Badge></TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{SOURCE_AR[r.source] ?? r.source}</TableCell>
                  <TableCell className="max-w-md">
                    <p className="font-mono text-xs text-navy" dir="ltr">{r.event}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{r.message}</p>
                    {r.route && <p className="mt-0.5 font-mono text-[11px] text-muted-foreground/80" dir="ltr">{r.method ?? ""} {r.route}</p>}
                    {(r.stack || (r.context && Object.keys(r.context).length > 0)) && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-[11px] text-navy/70 hover:text-gold-600">التفاصيل الفنية</summary>
                        {r.context != null && (
                          <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted p-2 text-[10px] leading-4" dir="ltr">
                            {JSON.stringify(r.context, null, 2)}
                          </pre>
                        )}
                        {r.stack && (
                          <pre className="mt-1 max-h-56 overflow-auto rounded bg-muted p-2 text-[10px] leading-4" dir="ltr">{r.stack}</pre>
                        )}
                      </details>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-xs" dir="ltr">
                    <span className="text-navy">{r.ref}</span>
                    {r.digest && <span className="block text-[10px] text-muted-foreground">{r.digest}</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{actorName(r.employee_id)}</TableCell>
                  <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground" dir="ltr">{r.deployment ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-left">
                    <div className="flex items-center justify-end gap-2">
                      <Link href={`/audit/errors?fp=${r.fingerprint}&state=all`} className="-my-1.5 inline-block py-1.5 text-xs text-navy underline hover:text-gold-600">
                        المجموعة
                      </Link>
                      {r.acknowledged_at ? (
                        <Badge tone="success">مُعالَج</Badge>
                      ) : (
                        <AckGroupButton fingerprint={r.fingerprint} />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>صفحة {page} من {totalPages}</span>
        <div className="flex gap-2">
          {page > 1 && <Link href={qs(page - 1)} className="rounded-lg border border-navy/15 px-3 py-1.5 text-navy hover:bg-muted">السابق</Link>}
          {page < totalPages && <Link href={qs(page + 1)} className="rounded-lg border border-navy/15 px-3 py-1.5 text-navy hover:bg-muted">التالي</Link>}
        </div>
      </div>
    </div>
  );
}
