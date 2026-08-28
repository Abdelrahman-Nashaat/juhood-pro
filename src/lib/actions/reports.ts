"use server";

import { arDbError } from "@/lib/db-error";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reviewerIsIndependent } from "@/lib/auth/separation-of-duties";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { notify, roleRecipients } from "@/lib/notify";
import { reportError } from "@/lib/observability/report";
import { ReportContentSchema, blockTestIds } from "@/lib/reports/blocks";
import { pruneSilent } from "@/lib/reports/silent-blocks";
import { buildReportSkeleton } from "@/lib/reports/study";
import { buildApprovalSnapshot } from "@/lib/reports/snapshot";
import { TEST_KEY_AR, type ReportType, type TestKey } from "@/lib/types";
import type { Database, Json } from "@/lib/supabase/database.types";
import type { ActionResult } from "./clients";

// ── Denied-attempt logging (decision K / REQUIREMENTS §2) ────────────────────
// "Unauthorized attempts are rejected AND logged." Uses the service-role client so the
// row lands even though the caller lacks write RLS. Never allowed to block the rejection.
async function logDenied(actorId: string | null, action: string, entityId: string | null, reason: string) {
  try {
    await createAdminClient().from("audit_log").insert({
      actor_id: actorId, action: "denied", entity_type: "reports", entity_id: entityId,
      summary: `${action}: ${reason}`, after: { action, reason },
    });
  } catch { /* logging must never mask the primary rejection */ }
}

/** Distribution traceability (spec §4): record who printed/saved a report as PDF.
 *  Fired-and-forgotten from the print button — best-effort by design. */
export async function logReportPrintAction(reportId: string): Promise<void> {
  const ctx = await getEmployeeContext();
  if (!ctx) return;
  // The admin insert below bypasses RLS — verify the caller can actually read this report
  // (and that it exists) so the audit trail can't be seeded with fabricated entries.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(reportId)) return;
  try {
    const supabase = await createClient();
    const { data: visible } = await supabase.from("reports").select("id").eq("id", reportId).maybeSingle();
    if (!visible) return;
    await createAdminClient().from("audit_log").insert({
      actor_id: ctx.employee.id, action: "report_print", entity_type: "reports", entity_id: reportId,
      summary: "طباعة / حفظ PDF من المتصفح",
    });
  } catch { /* best-effort */ }
}

// ── Create ───────────────────────────────────────────────────────────────────
export type CreateReportInput = {
  mode: "study" | "single" | "blank" | "template";
  reportType?: ReportType;      // for blank
  testIds?: string[];           // for study
  testId?: string;              // for single
  templateId?: string;          // for template
  requestId?: string;
  projectId?: string;
  clientId?: string;
  title?: string;
};

export async function createReportAction(input: CreateReportInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.edit")) {
    await logDenied(ctx.employee.id, "create", null, "missing reports.edit");
    return { ok: false, error: "ليست لديك صلاحية إنشاء التقارير." };
  }
  const supabase = await createClient();

  let reportType: ReportType = input.reportType ?? "soil_study";
  let content: unknown = { blocks: [] };
  let title = input.title ?? "تقرير جديد";
  let requestId = input.requestId ?? null;
  let projectId = input.projectId ?? null;
  let clientId = input.clientId ?? null;

  const loadTests = async (ids: string[]) => {
    if (!ids.length) return [] as { id: string; test_key: string; request_id: string | null }[];
    const { data } = await supabase.from("tests").select("id, test_key, request_id").in("id", ids).is("deleted_at", null);
    return data ?? [];
  };
  // Derive client/project from a request when not supplied.
  const deriveFromRequest = async (rid: string | null) => {
    if (!rid) return;
    const { data: req } = await supabase.from("service_requests").select("client_id, project_id, title").eq("id", rid).maybeSingle();
    if (req) { clientId = clientId ?? req.client_id; projectId = projectId ?? req.project_id; if (!input.title && req.title) title = `دراسة تربة — ${req.title}`; }
  };

  if (input.mode === "template") {
    if (!input.templateId) return { ok: false, error: "اختر القالب." };
    const { data: tpl } = await supabase.from("reports").select("report_type, content, title").eq("id", input.templateId).eq("is_template", true).maybeSingle();
    if (!tpl) return { ok: false, error: "القالب غير موجود." };
    reportType = tpl.report_type as ReportType;
    content = tpl.content;
    title = input.title ?? `${tpl.title ?? "تقرير"} (نسخة)`;
  } else if (input.mode === "single") {
    if (!input.testId) return { ok: false, error: "اختر الاختبار." };
    const tests = await loadTests([input.testId]);
    const t = tests[0];
    if (!t) return { ok: false, error: "الاختبار غير موجود." };
    reportType = "single_test";
    requestId = requestId ?? t.request_id;
    await deriveFromRequest(requestId);
    if (!input.title) title = `تقرير اختبار — ${TEST_KEY_AR[t.test_key as TestKey] ?? t.test_key}`;
    content = buildReportSkeleton("single_test", [{ id: t.id, test_key: t.test_key }]);
  } else if (input.mode === "study") {
    let tests = await loadTests(input.testIds ?? []);
    // "Create study from request": derive the request's tests when none were passed explicitly.
    if (!tests.length && requestId) {
      const { data } = await supabase.from("tests").select("id, test_key, request_id").eq("request_id", requestId).is("deleted_at", null);
      tests = data ?? [];
    }
    reportType = "soil_study";
    requestId = requestId ?? tests.find((t) => t.request_id)?.request_id ?? null;
    await deriveFromRequest(requestId);
    content = buildReportSkeleton("soil_study", tests.map((t) => ({ id: t.id, test_key: t.test_key })));
  } else {
    // blank
    await deriveFromRequest(requestId);
    content = buildReportSkeleton(reportType, []);
  }

  // Validate the seeded content through the block schema before persisting.
  const parsed = ReportContentSchema.safeParse(content);
  if (!parsed.success) return { ok: false, error: "تعذّر إنشاء محتوى التقرير." };

  const { data: report, error } = await supabase
    .from("reports")
    .insert({
      report_type: reportType, title, content: parsed.data as unknown as Json,
      client_id: clientId, project_id: projectId, request_id: requestId,
      performed_by: ctx.employee.id,
    })
    .select("id")
    .single();
  if (error || !report) return { ok: false, error: error ? arDbError(error) : "تعذّر إنشاء التقرير." };

  // Mirror the linked tests into report_tests for queryability (derivable from content, so a
  // failure is non-fatal — but it must be visible in the server log, not silent).
  const testIds = [...new Set(parsed.data.blocks.flatMap(blockTestIds))];
  if (testIds.length) {
    const { error: rtErr } = await supabase.from("report_tests").insert(testIds.map((tid, i) => ({ report_id: report.id, test_id: tid, sort_order: i })));
    if (rtErr) await reportError({
      source: "action", event: "reports.report_tests_mirror_failed", error: rtErr,
      employeeId: ctx.employee.id, context: { report_id: report.id, test_ids: testIds.length },
    });
  }

  revalidatePath("/reports");
  return { ok: true, id: report.id };
}

// ── Save (content + title/language) ──────────────────────────────────────────
export async function saveReportAction(reportId: string, contentInput: unknown, meta?: { title?: string; language?: string }): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.edit")) {
    await logDenied(ctx.employee.id, "save", reportId, "missing reports.edit");
    return { ok: false, error: "ليست لديك صلاحية تعديل التقارير." };
  }

  const parsed = ReportContentSchema.safeParse(contentInput);
  if (!parsed.success) return { ok: false, error: "محتوى التقرير غير صالح." };

  const supabase = await createClient();
  const { data: current } = await supabase.from("reports").select("status, version").eq("id", reportId).is("deleted_at", null).maybeSingle();
  if (!current) return { ok: false, error: "التقرير غير موجود." };

  const patch: Database["public"]["Tables"]["reports"]["Update"] = { content: parsed.data as unknown as Json };
  if (meta?.title) patch.title = meta.title;
  if (meta?.language) patch.language = meta.language;
  // Editing an APPROVED report forks it back to draft (decision K + versioning, msg 32).
  if (current.status === "approved") {
    patch.status = "draft";
    patch.version = (current.version ?? 1) + 1;
    patch.reviewed_by = null; patch.reviewed_at = null;
    patch.approved_by = null; patch.approved_at = null;
    patch.approval_snapshot = null;
  }

  const { error } = await supabase.from("reports").update(patch).eq("id", reportId);
  if (error) return { ok: false, error: arDbError(error) };

  // Re-sync report_tests to the current block set. If the delete fails, keep the old mirror
  // (inserting anyway would duplicate) — log, don't silently diverge.
  const testIds = [...new Set(parsed.data.blocks.flatMap(blockTestIds))];
  const { error: rtDelErr } = await supabase.from("report_tests").delete().eq("report_id", reportId);
  if (rtDelErr) {
    await reportError({
      source: "action", event: "reports.report_tests_resync_delete_failed", error: rtDelErr,
      employeeId: ctx.employee.id, context: { report_id: reportId },
    });
  } else if (testIds.length) {
    const { error: rtInsErr } = await supabase.from("report_tests").insert(testIds.map((tid, i) => ({ report_id: reportId, test_id: tid, sort_order: i })));
    if (rtInsErr) await reportError({
      source: "action", event: "reports.report_tests_resync_insert_failed", error: rtInsErr,
      employeeId: ctx.employee.id, context: { report_id: reportId, test_ids: testIds.length },
    });
  }

  revalidatePath("/reports");
  revalidatePath(`/reports/${reportId}`);
  return { ok: true, id: reportId };
}

export async function submitReportForReviewAction(reportId: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.edit")) {
    await logDenied(ctx.employee.id, "submit", reportId, "missing reports.edit");
    return { ok: false, error: "ليست لديك صلاحية تعديل التقارير." };
  }
  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("reports")
    .update({ status: "in_review" })
    .eq("id", reportId).eq("status", "draft")
    .select("title, serial")
    .maybeSingle();
  if (error) return { ok: false, error: arDbError(error) };
  // Zero rows matched = the report is not a draft (already in review/approved/rejected):
  // succeeding silently here would notify reviewers about nothing.
  if (!updated) return { ok: false, error: "لا يمكن إرسال هذا التقرير للمراجعة — حالته الحالية ليست «مسودة»." };

  // Bell: approvers hear a report entered the review queue.
  await notify({
    recipients: await roleRecipients(["manager", "engineer"], ctx.employee.id),
    kind: "report_review",
    title: `تقرير جاهز للمراجعة — ${updated.serial ?? updated.title ?? ""}`.trim(),
    entityType: "reports", entityId: reportId, href: `/reports/${reportId}`,
  });

  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/reports");
  return { ok: true, id: reportId };
}

export async function saveReportAsTemplateAction(reportId: string, templateName: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.edit")) {
    await logDenied(ctx.employee.id, "template", reportId, "missing reports.edit");
    return { ok: false, error: "ليست لديك صلاحية إنشاء القوالب." };
  }
  if (!templateName.trim()) return { ok: false, error: "أدخل اسم القالب." };
  const supabase = await createClient();
  const { data: src } = await supabase.from("reports").select("report_type, content").eq("id", reportId).maybeSingle();
  if (!src) return { ok: false, error: "التقرير غير موجود." };
  const { data, error } = await supabase.from("reports").insert({
    report_type: src.report_type, content: src.content, is_template: true,
    template_name: templateName.trim(), title: templateName.trim(),
  }).select("id").single();
  if (error || !data) return { ok: false, error: error ? arDbError(error) : "تعذّر حفظ القالب." };
  revalidatePath("/reports/new");
  return { ok: true, id: data.id };
}

export async function deleteReportAction(reportId: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.delete")) {
    await logDenied(ctx.employee.id, "delete", reportId, "missing reports.delete");
    return { ok: false, error: "ليست لديك صلاحية حذف التقارير." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "reports", p_id: reportId });
  if (error) return { ok: false, error: arDbError(error) };
  revalidatePath("/reports");
  return { ok: true, id: reportId };
}

// ── Uploads (images + attachments) — validated (decision K) ──────────────────
const MAX_BYTES = 20 * 1024 * 1024; // 20 MB
const IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const ATTACH_MIME = new Set([
  ...IMAGE_MIME,
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // xlsx
  "application/vnd.ms-excel", "text/csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // docx
  "text/plain",
]);
const EXT: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-excel": "xls", "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
};

async function validateAndStore(
  reportId: string, file: File, allowed: Set<string>,
): Promise<{ ok: true; path: string; bytes: number; mime: string } | { ok: false; error: string }> {
  if (!file || typeof file.arrayBuffer !== "function") return { ok: false, error: "لم يتم اختيار ملف." };
  const mime = file.type || "";
  if (mime === "image/svg+xml") return { ok: false, error: "ملفات SVG غير مسموح بها (قد تحوي سكربتات)." };
  if (!allowed.has(mime)) return { ok: false, error: "نوع الملف غير مسموح به." };
  if (file.size <= 0 || file.size > MAX_BYTES) return { ok: false, error: "حجم الملف يتجاوز الحد المسموح (20 ميجابايت)." };

  const buf = new Uint8Array(await file.arrayBuffer());
  // Light magic-byte sniff for the raster image types (defense-in-depth).
  if (IMAGE_MIME.has(mime)) {
    const okMagic =
      (mime === "image/png" && buf[0] === 0x89 && buf[1] === 0x50) ||
      (mime === "image/jpeg" && buf[0] === 0xff && buf[1] === 0xd8) ||
      (mime === "image/webp" && buf[8] === 0x57 && buf[9] === 0x45) ||
      (mime === "image/gif" && buf[0] === 0x47 && buf[1] === 0x49);
    if (!okMagic) return { ok: false, error: "محتوى الملف لا يطابق نوعه المُعلن." };
  }

  const supabase = await createClient();
  const path = `${reportId}/${crypto.randomUUID()}.${EXT[mime] ?? "bin"}`;
  const { error } = await supabase.storage.from("report-assets").upload(path, buf, { contentType: mime, upsert: false });
  if (error) return { ok: false, error: arDbError(error) };
  return { ok: true, path, bytes: file.size, mime };
}

export async function uploadReportImageAction(reportId: string, formData: FormData): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.edit")) { await logDenied(ctx.employee.id, "upload_image", reportId, "missing reports.edit"); return { ok: false, error: "ليست لديك صلاحية الرفع." }; }
  const res = await validateAndStore(reportId, formData.get("file") as File, IMAGE_MIME);
  return res.ok ? { ok: true, path: res.path } : res;
}

export async function addReportAttachmentAction(reportId: string, formData: FormData): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.edit")) { await logDenied(ctx.employee.id, "attach", reportId, "missing reports.edit"); return { ok: false, error: "ليست لديك صلاحية إضافة مرفقات." }; }
  const file = formData.get("file") as File;
  const res = await validateAndStore(reportId, file, ATTACH_MIME);
  if (!res.ok) return res;
  const supabase = await createClient();
  const { error } = await supabase.from("report_attachments").insert({
    report_id: reportId, name: file.name || "مرفق", storage_path: res.path, mime: res.mime, size_bytes: res.bytes,
  });
  if (error) {
    // Compensate: without this the uploaded object stays orphaned in storage forever.
    const { error: rmErr } = await supabase.storage.from("report-assets").remove([res.path]);
    if (rmErr) await reportError({
      source: "action", event: "reports.orphan_upload_cleanup_failed", error: rmErr,
      employeeId: ctx.employee.id, context: { report_id: reportId, storage_path: res.path },
    });
    return { ok: false, error: arDbError(error) };
  }
  revalidatePath(`/reports/${reportId}`);
  revalidatePath(`/reports/${reportId}/edit`);
  return { ok: true, id: reportId };
}

export async function deleteReportAttachmentAction(attachmentId: string, reportId: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.edit")) { await logDenied(ctx.employee.id, "attach_delete", reportId, "missing reports.edit"); return { ok: false, error: "ليست لديك صلاحية حذف المرفقات." }; }
  const supabase = await createClient();
  const { data: att } = await supabase.from("report_attachments").select("storage_path").eq("id", attachmentId).maybeSingle();
  // DB row first, storage second: if the object removal then fails we get a harmless orphan file
  // (logged) — the reverse order left a live row pointing at a deleted file.
  const { error } = await supabase.from("report_attachments").delete().eq("id", attachmentId);
  if (error) return { ok: false, error: arDbError(error) };
  if (att?.storage_path) {
    const { error: rmErr } = await supabase.storage.from("report-assets").remove([att.storage_path]);
    if (rmErr) await reportError({
      source: "action", event: "reports.attachment_object_removal_failed", error: rmErr,
      employeeId: ctx.employee.id, context: { report_id: reportId, storage_path: att.storage_path },
    });
  }
  revalidatePath(`/reports/${reportId}/edit`);
  return { ok: true, id: reportId };
}

// ── Approval workflow (gated reports.approve; enforced by the DB guard too) ───
export async function approveReportAction(reportId: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.approve")) {
    await logDenied(ctx.employee.id, "approve", reportId, "missing reports.approve");
    return { ok: false, error: "ليست لديك صلاحية اعتماد التقارير." };
  }
  const supabase = await createClient();
  const { data: report } = await supabase
    .from("reports").select("id, report_type, title, serial, status, content, reviewed_by, performed_by")
    .eq("id", reportId).is("deleted_at", null).maybeSingle();
  if (!report) return { ok: false, error: "التقرير غير موجود." };
  if (report.status === "approved") return { ok: false, error: "التقرير معتمد بالفعل." };

  /* ‏نفس القاعدة على التقرير المُجمَّع: `performed_by` كان يُقرأ ولا يُقارَن بالفاعل. */
  const indep = reviewerIsIndependent(report.performed_by, ctx.employee.id, "التقرير");
  if (!indep.ok) return { ok: false, error: indep.error };

  const parsed = ReportContentSchema.safeParse(report.content);
  if (!parsed.success) return { ok: false, error: "محتوى التقرير غير صالح." };

  /*
   * ‏**ما لا يُطبع يُحذف عند الاعتماد — ولا يُمنع الاعتماد بسببه.**
   *
   * ‏القالبُ المبذور يضع كتلًا فارغةً لتُملأ، والعارضُ يُسقطها بصمت: صحيحٌ للمسودّة،
   * ‏وكارثةٌ في وثيقةٍ تُسلَّم. قِيس تقريرٌ حقيقيّ ففيه **ستُّ كتلٍ ارتفاعُها صفر**
   * ‏وثلاثةُ عناوينَ تَعِد بقسمٍ لا يأتي.
   *
   * ‏والمنعُ كان خطأً: النظام يزرعها ثمّ يرفضها — عطبُ «البوابة تطلب ما جمّدَتْه»
   * ‏نفسه. فتُحذف وتُقيَّد بالاسم. والمطبوع لا يتغيّر حرفًا: المحذوفُ كان فراغًا.
   */
  const pruned = pruneSilent(parsed.data);
  const content = { blocks: pruned.blocks };
  report.content = content as unknown as typeof report.content;

  // Freeze recomputed Tier-A numbers + narrative at approval (decision F). Throws in Arabic when
  // the snapshot would be incomplete (query failure / deleted test / failed recompute).
  const now = new Date().toISOString();
  let snapshot: Awaited<ReturnType<typeof buildApprovalSnapshot>>;
  try {
    snapshot = await buildApprovalSnapshot(supabase, report, content, now);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "تعذّر بناء لقطة الاعتماد." };
  }

  /*
   * ‏**كتابةُ المحتوى المشذَّب مع الاعتماد نفسه لا قبله.**
   *
   * ‏كانت تُكتب قبل بناء اللقطة، فلو رمَت اللقطةُ لبقيت الكتلُ محذوفةً وفي سجلّ التدقيق
   * ‏قيدُ حذفٍ لاعتمادٍ لم يقع. الأثرُ صغير (المحذوفُ كان يخرج فراغًا)، والصواب أصغر
   * ‏كلفة: تحديثٌ واحد يحمل الحالةَ واللقطةَ والمحتوى معًا.
   */
  const { error } = await supabase.from("reports").update({
    content: content as unknown as Json,
    status: "approved",
    approved_by: ctx.employee.id, approved_at: now,
    reviewed_by: report.reviewed_by ?? ctx.employee.id, reviewed_at: now,
    passed: snapshot.overall_passed,
    approval_snapshot: snapshot as unknown as Json,
  }).eq("id", reportId);
  if (error) {
    if (/forbidden/i.test(error.message)) return { ok: false, error: "ليست لديك صلاحية اعتماد التقارير." };
    return { ok: false, error: arDbError(error) };
  }

  // ‏أثرٌ مقروء بعد نجاح الاعتماد: أيُّ كتلةٍ حُذفت ولماذا. الحذفُ الصامت هو ما نمنعه أصلًا.
  if (pruned.removedAr.length) {
    await createAdminClient().from("audit_log").insert({
      actor_id: ctx.employee.id, action: "update", entity_type: "reports", entity_id: reportId,
      summary: `حُذف عند الاعتماد ما لا يُطبع (${pruned.removedAr.length}): ${pruned.removedAr.join("؛ ")}`,
      after: { pruned: pruned.removedAr },
    });
  }

  // Bell: the author hears the approval.
  if (report.performed_by && report.performed_by !== ctx.employee.id) {
    await notify({
      recipients: [report.performed_by],
      kind: "report_decided",
      title: `اعتُمد التقرير ${report.serial ?? report.title ?? ""}`.trim(),
      entityType: "reports", entityId: reportId, href: `/reports/${reportId}`,
    });
  }

  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/reports");
  return { ok: true, id: reportId };
}

export async function rejectReportAction(reportId: string, reason: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.approve")) {
    await logDenied(ctx.employee.id, "reject", reportId, "missing reports.approve");
    return { ok: false, error: "ليست لديك صلاحية مراجعة التقارير." };
  }
  if (!reason?.trim()) return { ok: false, error: "سبب الرفض مطلوب." };
  const supabase = await createClient();
  const { data: updated, error } = await supabase.from("reports")
    .update({ status: "rejected", reviewed_by: ctx.employee.id, reviewed_at: new Date().toISOString(), remarks: reason.trim() })
    .eq("id", reportId)
    .select("serial, title, performed_by")
    .maybeSingle();
  if (error) return { ok: false, error: arDbError(error) };

  // Bell: the author hears the rejection + the reason.
  if (updated?.performed_by && updated.performed_by !== ctx.employee.id) {
    await notify({
      recipients: [updated.performed_by],
      kind: "report_decided",
      title: `أُعيد التقرير ${updated.serial ?? updated.title ?? ""} للتصحيح`.trim(),
      body: reason.trim(),
      entityType: "reports", entityId: reportId, href: `/reports/${reportId}/edit`,
    });
  }

  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/reports");
  return { ok: true, id: reportId };
}
