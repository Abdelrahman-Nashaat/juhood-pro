import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notify, roleRecipients } from "@/lib/notify";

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
  const today = new Date().toISOString().slice(0, 10);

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

  return NextResponse.json({ ok: true, checked: due?.length ?? 0, notified: sent });
}
