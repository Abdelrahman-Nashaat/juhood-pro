import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, Users, CalendarRange, Wallet, CheckCircle2, Activity, Compass, ArrowLeft, AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { reportError } from "@/lib/observability/report";
import { describeDbError } from "@/lib/observability/log";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { ROLE_LABELS_AR, REQUEST_STATUS_AR, REQUEST_STATUS_TONE, TEST_KEY_AR, type TestKey } from "@/lib/types";
import { formatSAR, formatDate, riyadhTodayIso, riyadhMonthKey, riyadhMonthStartIso } from "@/lib/utils";
import { receivablesKpis } from "@/lib/finance/receivables";
import { AUDIT_ACTION_AR, AUDIT_ENTITY_AR, auditEntityHref } from "@/lib/audit-labels";
import { TestTypePie, MonthlyBars } from "./dashboard-charts";

export const metadata: Metadata = { title: "لوحة التحكم | جهود برو" };

const MONTHS_BACK = 6;

function timeAgoAr(iso: string): string {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  const rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
  if (s < 60) return rtf.format(-s, "second");
  const m = Math.round(s / 60);
  if (m < 60) return rtf.format(-m, "minute");
  const h = Math.round(m / 60);
  if (h < 24) return rtf.format(-h, "hour");
  const d = Math.round(h / 24);
  if (d < 30) return rtf.format(-d, "day");
  return formatDate(iso);
}

export default async function DashboardPage() {
  const ctx = await getEmployeeContext();
  const employee = ctx?.employee;
  const canFinance = ctx?.can("finance.view") ?? false;
  const canAudit = ctx?.can("audit.view") ?? false;

  const supabase = await createClient();
  /*
   * ‏**حدودُ الشهر بتقويم الرياض لا بساعة الخادم.** خادمُ Vercel يعمل بـUTC،
   * ‏فـ`getMonth()` شهرُ UTC: بين ٠٠:٠٠ و٠٣:٠٠ من أوّل الشهر بالرياض يبدأ العدُّ من
   * ‏أوّل الشهر **الماضي**، ويقع طلبٌ سُجّل ليلًا خارج «طلبات هذا الشهر». وهو نصفُ
   * ‏العيب الذي أُصلح نصفُه الآخر في القاعدة (هجرة `0034`) — والنصفان يُقاسان معًا.
   */
  const monthStart = riyadhMonthStartIso(0);
  // ‏`+03:00` لا `Z`: `riyadhMonthStartIso` يُعيد **يومًا بتقويم الرياض**، وإلحاقُ `Z`
  // ‏يجعله الثالثة فجرًا بالرياض — فتسقط أوّلُ ثلاث ساعاتٍ من أقدم شهرٍ في النافذة،
  // ‏بينما `riyadhMonthKey` يُوزّع ما وصل بتقويم الرياض: **حدُّ الجلب يخالف حدَّ التوزيع**
  // ‏بمقدار الإزاحة نفسِها التي أُزيلت. (و`monthStart` سليم: `received_date` عمودُ `date`.)
  const chartsStart = `${riyadhMonthStartIso(MONTHS_BACK - 1)}T00:00:00+03:00`;

  const [activeReq, clientsCount, monthReq, recent, testRows, reqDates, repDates, auditRes] = await Promise.all([
    supabase.from("service_requests").select("*", { count: "exact", head: true }).in("status", ["new", "in_progress", "under_review"]),
    supabase.from("clients").select("*", { count: "exact", head: true }),
    supabase.from("service_requests").select("*", { count: "exact", head: true }).gte("received_date", monthStart),
    supabase.from("service_requests").select("*, clients(name_ar)").order("created_at", { ascending: false }).limit(8),
    supabase.from("tests").select("test_key").is("deleted_at", null),
    supabase.from("service_requests").select("created_at").gte("created_at", chartsStart),
    supabase.from("reports").select("created_at").is("deleted_at", null).gte("created_at", chartsStart),
    /*
     * ‏«آخر الأنشطة» موجزٌ تشغيليّ لصاحب المختبر، لا سجلُّ التدقيق. فتُستثنى منه صفوفُ
     * ‏أدوات المراجعة الآلية (`after->>tooling`) — سبعةُ صفوف «تصدير PDF» من سكربتاتي
     * ‏غطّت الموجزَ كلَّه في ساعتين. والصفوفُ باقيةٌ كاملةً في `/audit`.
     */
    supabase.from("audit_log").select("id, actor_id, action, entity_type, entity_id, summary, created_at")
      .or("after.is.null,after->>tooling.neq.true")
      .order("created_at", { ascending: false }).limit(8),
  ]);

  /*
   * ‏**قراءةٌ تفشل لا تصير صفرًا.**
   *
   * ‏كان كلُّ مؤشّرٍ يُكتب `String(x.count ?? 0)` ويُهمَل `x.error`. فإن رفضت `RLS`
   * ‏القراءة، أو تعذّرت القاعدة لحظةً، ظهرت أوّلُ شاشةٍ بعد الدخول تقول
   * ‏«العملاء: ٠» و«المبالغ المستحقة: ٠.٠٠ ر.س» — **رقمٌ خاطئٌ واثق** لا يفرّق قارئُه
   * ‏بينه وبين الحقيقة، وأسوأُه الماليّ: مدينٌ يُقرَأ مخلّصًا. وقاعدتُنا المكتوبة:
   * ‏**حقلٌ ناقصٌ يُحذف ولا يُملأ بقيمةٍ افتراضية**.
   *
   * ‏فالآن: المؤشّر «—»، وشريطٌ يسمّي ما تعذّر ويحمل رقمَ الحادثة،
   * ‏والخطأ يُرسَل إلى صندوق `/audit/errors` فيُرى بلا شكوى على واتساب.
   */
  /*
   * ‏البلاغات تُجمَع أوّلًا ثم تُرسَل **دفعةً واحدة**. الترتيب ليس ذوقًا: حين تسقط
   * ‏القاعدة تسقط القراءات السبع معًا، وإرسالٌ متسلسلٌ يضيف إلى صفحةٍ معطوبة أصلًا
   * ‏سبعَ رحلاتٍ متتابعة (لكلٍّ مهلةُ ٢٫٥ ثانية) — فيصير علاجُ الرؤية سببَ بطءٍ في
   * ‏أسوأ لحظة. والتجميع يجعل الأسوأ رحلةً واحدة.
   */
  type Failure = { labelAr: string; event: string; error: unknown; context?: Record<string, unknown> };
  const failures: Failure[] = [];
  const noteFailure = (labelAr: string, event: string, error: unknown) => { failures.push({ labelAr, event, error }); };
  const num = (
    res: { count: number | null; error: unknown; status?: number; statusText?: string },
    labelAr: string,
    event: string,
  ): string => {
    if (!res.error) return String(res.count ?? 0);
    // ‏`head: true` لا يُرجع جسمًا، فخطؤه بلا `code` ولا `details` — والحالةُ هي كلُّ
    // ‏ما يميّز منعًا بـRLS (401/403) من استعلامٍ خاطئ (400) من عطلِ قاعدة (5xx).
    failures.push({
      labelAr, event, error: describeDbError(res),
      context: { status: res.status ?? null, status_text: res.statusText ?? null },
    });
    return "—";
  };

  let financeValue = "—";
  let financeLabel = "الطلبات المكتملة";
  if (canFinance) {
    const { data: inv, error: invErr } = await supabase
      .from("invoices")
      .select("total, paid_amount, status, zatca_status, note_type");
    financeLabel = "المبالغ المستحقة";
    if (invErr) noteFailure(financeLabel, "dashboard.invoices_query_failed", invErr);
    else financeValue = formatSAR(receivablesKpis(inv ?? [], riyadhTodayIso()).outstanding);
  } else {
    financeValue = num(
      await supabase.from("service_requests").select("*", { count: "exact", head: true }).in("status", ["completed", "delivered"]),
      financeLabel,
      "dashboard.completed_requests_query_failed",
    );
  }

  const kpis = [
    { label: "طلبات نشطة", value: num(activeReq, "طلبات نشطة", "dashboard.active_requests_query_failed"), icon: ClipboardList, tone: "text-blue-600" },
    { label: "العملاء", value: num(clientsCount, "العملاء", "dashboard.clients_query_failed"), icon: Users, tone: "text-green-700" },
    { label: "طلبات هذا الشهر", value: num(monthReq, "طلبات هذا الشهر", "dashboard.month_requests_query_failed"), icon: CalendarRange, tone: "text-gold-600" },
    { label: financeLabel, value: financeValue, icon: canFinance ? Wallet : CheckCircle2, tone: "text-navy" },
  ];

  // ‏والرسوم والنشاط مثلُها: رسمٌ فارغٌ يُقرَأ «لا فحوص هذا الشهر» لا «تعذّرت القراءة».
  if (testRows.error) noteFailure("توزيع الفحوص", "dashboard.tests_query_failed", testRows.error);
  if (reqDates.error) noteFailure("منحنى الطلبات", "dashboard.request_dates_query_failed", reqDates.error);
  if (repDates.error) noteFailure("منحنى التقارير", "dashboard.report_dates_query_failed", repDates.error);
  if (auditRes.error) noteFailure("سجلّ النشاط", "dashboard.audit_query_failed", auditRes.error);
  if (recent.error) noteFailure("أحدث الطلبات", "dashboard.recent_requests_query_failed", recent.error);

  const failedAr = failures.map((f) => f.labelAr);
  /*
   * ‏`allSettled` لا `all`: مُبلِغٌ يُسقِط الصفحةَ التي يُبلِغ عنها أسوأ من غياب البلاغ
   * ‏كلّه — وهي عبارةُ `log.ts` عن نفسه. و`reportError` تبدو غيرَ راميةٍ اليوم
   * ‏(عملُ القاعدة داخل `try`)، لكنَّ `Promise.all` يجعل مصيرَ اللوحة معلّقًا على بقاء
   * ‏ذلك صحيحًا — فتصير لوحةٌ **معطوبة** لوحةً **منهارة**. والبديل بلا ثمن.
   */
  const settled = await Promise.allSettled(
    failures.map((f) =>
      reportError({
        source: "request", event: f.event, error: f.error, route: "/dashboard",
        employeeId: employee?.id ?? null, context: f.context,
      }),
    ),
  );
  const firstRef = settled.find((r) => r.status === "fulfilled")?.value ?? null;

  // ── Charts data (approved prototype: dashPie + dashBar) ──
  const testCounts = new Map<string, number>();
  for (const t of testRows.data ?? []) testCounts.set(t.test_key, (testCounts.get(t.test_key) ?? 0) + 1);
  const pieData = [...testCounts.entries()]
    .map(([key, value]) => ({ name: TEST_KEY_AR[key as TestKey] ?? key, value }))
    .sort((a, b) => b.value - a.value);

  const monthKeys: string[] = [];
  const monthLabels: string[] = [];
  for (let i = MONTHS_BACK - 1; i >= 0; i--) {
    const start = riyadhMonthStartIso(i);          // ‏YYYY-MM-01 بتقويم الرياض
    monthKeys.push(start.slice(0, 7));
    // ‏التسميةُ تُبنى من منتصف اليوم لا من منتصف الليل: `YYYY-MM-01` تُقرأ منتصفَ ليلٍ
    // ‏بـUTC، وأيُّ إزاحةٍ سالبة في التنسيق كانت ستُرجعها إلى الشهر السابق.
    monthLabels.push(
      new Intl.DateTimeFormat("ar", { month: "short", year: "2-digit", timeZone: "UTC" })
        .format(new Date(`${start}T12:00:00Z`)),
    );
  }
  const bucket = (rows: { created_at: string }[] | null | undefined) => {
    const counts = new Map(monthKeys.map((k) => [k, 0]));
    for (const r of rows ?? []) {
      // ‏`slice(0, 7)` يقصّ شهرَ UTC: سجلٌّ أُنشئ ٢٢:٠٠ من آخر الشهر يقع على الشهر
      // ‏الماضي وهو في الرياض من الشهر التالي — انظر `riyadhMonthKey`.
      const k = riyadhMonthKey(r.created_at);
      if (counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return monthKeys.map((k) => counts.get(k) ?? 0);
  };

  // ── Activity feed (audit_log; RLS: manager sees all, others their own actions) ──
  const audit = auditRes.data ?? [];
  const actorIds = [...new Set(audit.map((a) => a.actor_id).filter(Boolean))] as string[];
  const { data: actorRows } = actorIds.length
    ? await supabase.from("employees").select("id, full_name").in("id", actorIds)
    : { data: [] as { id: string; full_name: string }[] };
  const actorName = (id: string | null) => actorRows?.find((a) => a.id === id)?.full_name ?? "النظام";

  return (
    <div className="space-y-6">
      {failedAr.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <p>
            <span className="font-bold">تعذّرت قراءة {failedAr.length === 1 ? "مؤشّر" : "مؤشّرات"}:</span>{" "}
            {failedAr.join(" · ")}. ما تعذّر معروضٌ «—» وليس صفرًا — والرقمُ صفرٌ لو كان صفرًا حقًّا.
            {firstRef ? <> رقم الحادثة: <span dir="ltr" className="font-mono">{firstRef}</span>.</> : null}
          </p>
        </div>
      )}

      <div>
        <h1 className="font-display text-2xl font-bold text-navy">أهلاً، {employee?.full_name} 👋</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {employee && ROLE_LABELS_AR[employee.role]} · لوحة تحكم نظام مختبر جهود برو
        </p>
      </div>

      {/*
        الفرق الذي أُصلح يعيش داخل الكشوف، على بُعد ستّ نقرات — ولا أحد يتصفّح نظام مختبر
        ليكتشف أن حسابًا تغيّر. هذا الشريط هو الطريق إليه من أول شاشة بعد الدخول.
      */}
      <Link
        href="/start"
        className="group flex items-center gap-4 rounded-xl border border-gold/40 bg-gold/5 p-5 transition hover:border-gold hover:bg-gold/10"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-navy text-gold">
          <Compass className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-bold text-navy">
            ابدأ من هنا — تقريراكم المُصدَران، محسوبَين من جديد
          </span>
          <span className="mt-0.5 block text-sm leading-6 text-muted-foreground">
            كشف الكثافة الحقلية طبع 96.6٪ «مطابق»؛ النظام يطبع 92.9٪ «غير مطابق» من البيانات
            الخام نفسها. الصفحة تضع الرقمين جنبًا إلى جنب وتشرح السبب.
          </span>
        </span>
        <ArrowLeft className="hidden h-5 w-5 shrink-0 text-gold-600 transition group-hover:-translate-x-1 sm:block" aria-hidden />
      </Link>

      {/*
        ‏عمودان على الهاتف لا عمودٌ واحد: أربعُ بطاقاتٍ كلٌّ بعرض الشاشة تدفع الرسومَ
        ‏والنشاطَ تحت الطيّة، فيصير أوّلُ ما يراه الفنيّ على هاتفه أربعةَ أرقامٍ وحدها.
      */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
              <div className="min-w-0">
                <p className="truncate text-xs text-muted-foreground sm:text-sm">{kpi.label}</p>
                <p className={`mt-1.5 font-display text-2xl font-bold sm:mt-2 sm:text-3xl ${kpi.tone}`}>{kpi.value}</p>
              </div>
              <div className={`hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-muted sm:flex ${kpi.tone}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts (spec §4: pie + monthly bars) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="border-b border-border px-5 py-4">
            <h2 className="font-display text-base font-bold text-navy">توزيع الاختبارات حسب النوع</h2>
          </div>
          <div className="p-4"><TestTypePie data={pieData} /></div>
        </Card>
        <Card>
          <div className="border-b border-border px-5 py-4">
            <h2 className="font-display text-base font-bold text-navy">الطلبات والتقارير شهريًا</h2>
          </div>
          <div className="p-4">
            <MonthlyBars months={monthLabels} requests={bucket(reqDates.data)} reports={bucket(repDates.data)} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* min-w-0: this grid item wraps a 5-col table. Grid items default to min-width:auto, so
            without this the table's min-content (~444px) refuses to shrink and overflows the phone
            viewport — the Table's own overflow-x-auto only kicks in once the item can shrink. */}
        <Card className="lg:col-span-2 min-w-0">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="font-display text-base font-bold text-navy">أحدث الطلبات</h2>
            <Link href="/requests" className="-my-1 inline-block py-1 text-sm text-gold-600 hover:underline">عرض الكل</Link>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الرقم التسلسلي</TableHead>
                <TableHead>العميل</TableHead>
                <TableHead>العنوان</TableHead>
                <TableHead>الحالة</TableHead>
                <TableHead>التاريخ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(!recent.data || recent.data.length === 0) && <TableEmpty colSpan={5}>لا توجد طلبات بعد.</TableEmpty>}
              {recent.data?.map((r) => {
                const client = (r as typeof r & { clients: { name_ar: string } | null }).clients;
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">
                      <Link href={`/requests/${r.id}`} className="text-navy hover:text-gold-600">{r.serial}</Link>
                    </TableCell>
                    <TableCell className="text-sm font-medium">{client?.name_ar ?? "—"}</TableCell>
                    <TableCell className="text-sm">{r.title ?? "—"}</TableCell>
                    <TableCell><Badge tone={REQUEST_STATUS_TONE[r.status]}>{REQUEST_STATUS_AR[r.status]}</Badge></TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(r.created_at)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>

        {/* Live activity feed (spec §4; audit_log-backed) */}
        <Card>
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-navy">
              <Activity className="h-4 w-4 text-gold-600" /> آخر الأنشطة
            </h2>
            {canAudit && <Link href="/audit" className="-my-1 inline-block py-1 text-sm text-gold-600 hover:underline">سجل التدقيق</Link>}
          </div>
          <ul className="divide-y divide-border/60 px-5 py-2">
            {audit.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">لا نشاط بعد.</li>}
            {audit.map((a) => {
              const href = auditEntityHref(a.entity_type, a.entity_id);
              const line = `${AUDIT_ACTION_AR[a.action] ?? a.action} — ${AUDIT_ENTITY_AR[a.entity_type] ?? a.entity_type}`;
              return (
                <li key={a.id} className="py-2.5 text-sm">
                  <p className="text-navy">
                    {/* ‏`py-1`: كان ارتفاع الرابط ١٩px — دون ٢٤ في WCAG 2.5.8، ولا ينطبق استثناء
                        ‏«داخل جملة» لأنه وحده في سطره ولا نصّ غيره يحدّ ارتفاعه. */}
                    {href ? <Link href={href} className="-my-1 inline-block py-1 hover:text-gold-600 hover:underline">{line}</Link> : line}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {actorName(a.actor_id)} · {timeAgoAr(a.created_at)}
                  </p>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
