import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AppRole } from "@/lib/types";

/**
 * In-app notifications (spec §4). Written with the service role — RLS allows recipients
 * to read/mark-read only. ALWAYS best-effort: a notification failure must never block
 * or fail the primary action.
 */
export type NotifyInput = {
  recipients: (string | null | undefined)[];
  kind: string;
  title: string;
  body?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  href?: string | null;
};

export async function notify(input: NotifyInput): Promise<void> {
  try {
    const ids = [...new Set(input.recipients.filter((x): x is string => !!x))];
    if (!ids.length) return;
    await createAdminClient().from("notifications").insert(
      ids.map((recipient_id) => ({
        recipient_id,
        kind: input.kind,
        title: input.title,
        body: input.body ?? null,
        entity_type: input.entityType ?? null,
        entity_id: input.entityId ?? null,
        href: input.href ?? null,
      })),
    );
  } catch { /* best-effort by design */ }
}

/** Active employees holding any of the given roles (optionally excluding the actor). */
export async function roleRecipients(roles: AppRole[], excludeId?: string | null): Promise<string[]> {
  try {
    const { data } = await createAdminClient()
      .from("employees")
      .select("id, role")
      .in("role", roles)
      .eq("is_active", true)
      .is("deleted_at", null);
    return (data ?? []).map((e) => e.id).filter((id) => id !== excludeId);
  } catch {
    return [];
  }
}
