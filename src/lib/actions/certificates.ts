"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { Database } from "@/lib/supabase/database.types";
import type { ActionResult } from "./clients";

// The generated RPC arg types don't model SQL NULLability (e.g. project_id / serial can
// legitimately be null), so we cast the args object to the function's Args type.
type IssueArgs = Database["public"]["Functions"]["issue_certificate"]["Args"];

/**
 * Issue an official "معتمد" certificate for a subject (currently a service request;
 * reports/tests plug in later via the same DEFINER RPC). The server reads the subject
 * under RLS — so the issuer can only certify what they're allowed to see — assembles an
 * immutable snapshot of the certified facts, then calls issue_certificate(), which
 * re-checks the reports.approve permission, generates the number+token+hash, and
 * supersedes any prior live certificate for the same subject.
 */
export async function issueCertificateForRequestAction(
  requestId: string,
  opts?: { summary?: string },
): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.approve"))
    return { ok: false, error: "ليست لديك صلاحية اعتماد وإصدار الشهادات." };

  const supabase = await createClient();
  const { data: req, error: reqErr } = await supabase
    .from("service_requests")
    .select(
      "id, serial, title, client_id, project_id, clients(name_ar, name_en, code), projects(name_ar, name_en)",
    )
    .eq("id", requestId)
    .single();
  if (reqErr || !req) return { ok: false, error: "تعذّر العثور على الطلب." };

  const client = req.clients as { name_ar: string; name_en: string | null; code: string | null } | null;
  const project = req.projects as { name_ar: string; name_en: string | null } | null;

  const snapshot = {
    client_name: client?.name_ar ?? null,
    client_name_en: client?.name_en ?? null,
    client_code: client?.code ?? null,
    project_name: project?.name_ar ?? null,
    request_title: req.title ?? null,
    summary:
      opts?.summary?.trim() ||
      `تشهد شركة جهود برو المحدودة باعتماد طلب الاختبار رقم ${req.serial} وصحة بياناته الصادرة عنها.`,
  };

  const { data, error } = await supabase.rpc("issue_certificate", {
    p_subject_type: "service_request",
    p_subject_id: req.id,
    p_subject_serial: req.serial,
    p_title: "شهادة اعتماد طلب اختبار",
    p_client_id: req.client_id,
    p_project_id: req.project_id,
    p_snapshot: snapshot,
  } as IssueArgs);
  if (error) {
    if (/forbidden/i.test(error.message)) return { ok: false, error: "ليست لديك صلاحية اعتماد وإصدار الشهادات." };
    return { ok: false, error: error.message };
  }

  const cert = (Array.isArray(data) ? data[0] : data) as { id: string } | null;
  revalidatePath("/certificates");
  revalidatePath(`/requests/${requestId}`);
  if (cert?.id) revalidatePath(`/certificates/${cert.id}`);
  return { ok: true, id: cert?.id };
}

/** Revoke a valid certificate (reports.approve). Public verification then shows it revoked. */
export async function revokeCertificateAction(certId: string, reason: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.approve"))
    return { ok: false, error: "ليست لديك صلاحية إلغاء الشهادات." };
  if (!reason?.trim()) return { ok: false, error: "سبب الإلغاء مطلوب." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_certificate", { p_id: certId, p_reason: reason.trim() });
  if (error) {
    if (/forbidden/i.test(error.message)) return { ok: false, error: "ليست لديك صلاحية إلغاء الشهادات." };
    return { ok: false, error: error.message };
  }

  revalidatePath("/certificates");
  revalidatePath(`/certificates/${certId}`);
  return { ok: true, id: certId };
}
