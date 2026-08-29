import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { riyadhTodayIso } from "@/lib/utils";
import { notify, roleRecipients } from "@/lib/notify";
import { logWarn } from "@/lib/observability/log";

export const runtime = "nodejs";

/**
 * Daily deadline sweep (spec §4 «تنبيهات المواعيد النهائية»), invoked by Vercel Cron
 * (vercel.json). Notifies the assigned engineer + managers about service requests whose
 * due_date is today or already past while still open. Deduped per request per day.
 */
export async function GET(req: Request) {
  // FAIL CLOSED: the route runs with the service role, so it must never execute without
  // auth. CRON_SECRET is required in every environment (Vercel Cron sends it as
  // Authorization: Bearer ${CRON_SECRET} once the env var is set; set it locally to test).
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  /*
   * ‏**يومُ المختبر لا يومُ الخادم.** المهمّة تعمل بساعة UTC، فإن جرت في نافذة
   * ‏٢١:٠٠–٢٤:٠٠ UTC (٠٠:٠٠–٠٣:٠٠ بالرياض) كان `today` يومَ أمس: طلبٌ يستحقّ اليوم
   * ‏لا يُنبَّه عليه، وإزالةُ التكرار تقيس نافذةً خاطئة.
   */
  const today = riyadhTodayIso();

  const { data: due, error } = await admin
    .from("service_requests")
    .select("id, serial, title, due_date, assigned_to")
    .lte("due_date", today)
    .in("status", ["new", "in_progress", "under_review"])
    .is("deleted_at", null);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Dedup: skip requests already reminded today.
  const startOfDay = `${today}T00:00:00Z`;
  const { data: already } = await admin
    .from("notifications")
    .select("entity_id")
    .eq("kind", "request_due")
    .gte("created_at", startOfDay);
  const remindedToday = new Set((already ?? []).map((n) => n.entity_id));

  const managers = await roleRecipients(["manager"]);
  let sent = 0;
  for (const r of due ?? []) {
    if (remindedToday.has(r.id)) continue;
    const overdue = (r.due_date ?? "") < today;
    await notify({
      recipients: [...managers, r.assigned_to],
      kind: "request_due",
      title: overdue
        ? `طلب متأخر عن موعده — ${r.serial ?? ""}`.trim()
        : `طلب يستحق اليوم — ${r.serial ?? ""}`.trim(),
      body: r.title ?? undefined,
      entityType: "service_requests", entityId: r.id, href: `/requests/${r.id}`,
    });
    sent++;
  }

  // ‏تشذيب صندوق الأخطاء. جدول يُكتب فيه تلقائيًّا وبلا حدّ ينمو حتى يصير هو المشكلة —
  // ‏والاحتفاظ سياسةٌ تُنفَّذ، لا نيّة تُكتب في وثيقة.
  const pruned = await pruneAppErrors(admin);

  return NextResponse.json({ ok: true, checked: due?.length ?? 0, notified: sent, pruned });
}

const ACK_RETENTION_DAYS = 30;
const MAX_RETENTION_DAYS = 90;

async function pruneAppErrors(admin: ReturnType<typeof createAdminClient>): Promise<number> {
  const iso = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  let removed = 0;
  try {
    // ‏المُعالَج يذهب مبكرًا؛ غير المُعالَج يبقى حتى السقف الأقصى حتى لا يختفي عطلٌ قائم.
    const { data: acked } = await admin
      .from("app_errors").delete()
      .lt("occurred_at", iso(ACK_RETENTION_DAYS)).not("acknowledged_at", "is", null)
      .select("id");
    removed += acked?.length ?? 0;

    const { data: old } = await admin
      .from("app_errors").delete()
      .lt("occurred_at", iso(MAX_RETENTION_DAYS))
      .select("id");
    removed += old?.length ?? 0;
  } catch (e) {
    logWarn("cron.app_errors_prune_failed", { error: e });
  }
  return removed;
}
