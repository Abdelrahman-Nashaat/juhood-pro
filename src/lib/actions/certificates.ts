"use server";

import { arDbError } from "@/lib/db-error";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { runTestCalc } from "@/lib/tests/run";
import { certifiedFields } from "@/lib/tests/trust";
import { getTestDefinition } from "@/lib/tests/registry";
import { evaluateEquipmentGate, type LinkedInstrument } from "@/lib/tests/equipment-requirements";
import { calibrationStatus } from "@/lib/equipment";
import { TEST_KEY_AR, REPORT_TYPE_AR, type TestKey, type ReportType } from "@/lib/types";
import type { ApprovalSnapshot } from "@/lib/reports/snapshot";
import type { Database } from "@/lib/supabase/database.types";
import type { ActionResult } from "./clients";

// The generated RPC arg types don't model SQL NULLability (e.g. project_id / serial can
// legitimately be null), so we cast the args object to the function's Args type.
type IssueArgs = Database["public"]["Functions"]["issue_certificate"]["Args"];

/** Distribution traceability (spec §4): record who printed the QR-stamped certificate.
 *  Mirrors logReportPrintAction — best-effort, RLS-visibility-checked before the admin insert. */
export async function logCertificatePrintAction(certId: string): Promise<void> {
  const ctx = await getEmployeeContext();
  if (!ctx) return;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(certId)) return;
  try {
    const supabase = await createClient();
    const { data: visible } = await supabase.from("certificates").select("id, cert_number").eq("id", certId).maybeSingle();
    if (!visible) return;
    const { createAdminClient } = await import("@/lib/supabase/admin");
    await createAdminClient().from("audit_log").insert({
      actor_id: ctx.employee.id, action: "certificate_print", entity_type: "certificates", entity_id: certId,
      summary: `طباعة الشهادة ${visible.cert_number ?? ""}`.trim(),
    });
  } catch { /* best-effort */ }
}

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
    return { ok: false, error: arDbError(error) };
  }

  const cert = (Array.isArray(data) ? data[0] : data) as { id: string } | null;
  revalidatePath("/certificates");
  revalidatePath(`/requests/${requestId}`);
  if (cert?.id) revalidatePath(`/certificates/${cert.id}`);
  return { ok: true, id: cert?.id };
}

/**
 * Issue an official certificate for an APPROVED test. Recomputes results from raw_inputs
 * (never trusts the stored computed blob), includes ONLY Tier-A certified fields, and
 * enforces the calibration gate: any linked instrument lacking valid in-date calibration
 * blocks issuance.
 */
export async function issueCertificateForTestAction(testId: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.approve"))
    return { ok: false, error: "ليست لديك صلاحية اعتماد وإصدار الشهادات." };

  const supabase = await createClient();
  const { data: test, error: tErr } = await supabase
    .from("tests")
    .select(
      "id, test_key, standard, status, raw_inputs, performed_date, samples(code), service_requests(client_id, project_id, serial)",
    )
    .eq("id", testId)
    .single();
  if (tErr || !test) return { ok: false, error: "تعذّر العثور على الاختبار." };
  if (test.status !== "approved") return { ok: false, error: "يجب اعتماد الاختبار قبل إصدار الشهادة." };

  // Calibration gate (HARD) — every REQUIRED instrument category for this test type must be
  // satisfied by a linked instrument with valid in-date calibration. Missing category or an
  // overdue/uncalibrated instrument blocks issuance. This makes "the calibration gate holds".
  const { data: links } = await supabase
    .from("test_equipment")
    .select("equipment_id, equipment:equipment_id(category, requires_calibration, calibrations(due_at, calibrated_at))")
    .eq("test_id", testId);
  const linked: LinkedInstrument[] = (links ?? []).map((l) => {
    const eq = (l as {
      equipment: { category: string; requires_calibration: boolean; calibrations: { due_at: string | null; calibrated_at: string }[] } | null;
    }).equipment;
    const latest = (eq?.calibrations ?? []).slice().sort((a, b) => (a.calibrated_at < b.calibrated_at ? 1 : -1))[0] ?? null;
    return {
      equipment_id: l.equipment_id,
      category: eq?.category ?? "other",
      cal_status: calibrationStatus(eq?.requires_calibration ?? false, latest?.due_at),
    };
  });
  const gate = evaluateEquipmentGate(test.test_key as TestKey, linked);
  if (gate.blocked) {
    return {
      ok: false,
      error: `لا يمكن إصدار الشهادة — بوابة المعايرة (ISO 17025): ${gate.reasons.join("؛ ")}. اربط الأجهزة المعايرة المطلوبة من صفحة الاختبار ثم أعد المحاولة.`,
    };
  }

  // Authoritative recompute; certify only Tier-A fields.
  const run = runTestCalc(test.test_key, test.raw_inputs);
  if (!run.ok) return { ok: false, error: run.error };
  const certified = certifiedFields(run.result);
  // An official certificate with zero certified values must never exist (empty/dash-only
  // snapshot on the public verify page) — refuse and point the issuer at the gates.
  if (!certified.length) {
    return {
      ok: false,
      error: "لا توجد في هذا الاختبار نتائج معتمدة (Tier A) قابلة للإصدار — أكمل البيانات الناقصة وعالج بوابات الصلاحية ثم أعد المحاولة.",
    };
  }

  const def = getTestDefinition(test.test_key);
  const sample = (test as typeof test & { samples: { code: string } | null }).samples;
  const req = (test as typeof test & { service_requests: { client_id: string; project_id: string | null; serial: string | null } | null }).service_requests;

  const snapshot = {
    test_type: TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key,
    test_key: test.test_key,
    standard: test.standard ?? null,
    sample_code: sample?.code ?? null,
    results: certified.map((f) => ({ label: f.labelAr, value: f.value, unit: f.unit ?? null })),
    passed: run.result.passed,
    summary: `نتائج اختبار ${def?.labelAr ?? test.test_key} المعتمدة وفق ${test.standard ?? "المواصفة المعتمدة"}، صادرة عن شركة جهود برو المحدودة.`,
  };

  const { data, error } = await supabase.rpc("issue_certificate", {
    p_subject_type: "test",
    p_subject_id: test.id,
    p_subject_serial: sample?.code ?? req?.serial ?? null,
    p_title: `شهادة اعتماد نتائج ${TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key}`,
    p_client_id: req?.client_id ?? null,
    p_project_id: req?.project_id ?? null,
    p_snapshot: snapshot,
  } as IssueArgs);
  if (error) {
    if (/forbidden/i.test(error.message)) return { ok: false, error: "ليست لديك صلاحية اعتماد وإصدار الشهادات." };
    return { ok: false, error: arDbError(error) };
  }
  const cert = (Array.isArray(data) ? data[0] : data) as { id: string } | null;
  revalidatePath(`/tests/${testId}`);
  revalidatePath("/certificates");
  if (cert?.id) revalidatePath(`/certificates/${cert.id}`);
  return { ok: true, id: cert?.id };
}

/**
 * Issue an official certificate for an APPROVED report/study. Issues from the frozen
 * approval_snapshot (recomputed Tier-A numbers + frozen narrative, captured at approval —
 * decision F), so the certificate reflects exactly what was approved and can't be mutated by
 * a later edit (which forks the report back to draft).
 */
export async function issueCertificateForReportAction(reportId: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("reports.approve"))
    return { ok: false, error: "ليست لديك صلاحية اعتماد وإصدار الشهادات." };

  const supabase = await createClient();
  const { data: report, error: rErr } = await supabase
    .from("reports")
    .select("id, title, serial, report_type, status, client_id, project_id, approval_snapshot")
    .eq("id", reportId).is("deleted_at", null).single();
  if (rErr || !report) return { ok: false, error: "تعذّر العثور على التقرير." };
  if (report.status !== "approved") return { ok: false, error: "يجب اعتماد التقرير قبل إصدار الشهادة." };

  const snap = report.approval_snapshot as ApprovalSnapshot | null;
  if (!snap || !snap.tests) return { ok: false, error: "لا توجد لقطة اعتماد للتقرير — أعد الاعتماد أولًا." };
  if (!snap.tests.some((t) => t.results.length > 0)) {
    return { ok: false, error: "لقطة الاعتماد لا تتضمن أي نتائج معتمدة (Tier A) — راجع بيانات الاختبارات ثم أعد الاعتماد قبل إصدار الشهادة." };
  }

  const typeAr = REPORT_TYPE_AR[report.report_type as ReportType] ?? report.report_type;
  const snapshot = {
    report_type: report.report_type,
    // per-test certified breakdown (Tier-A only) + a flat list for simple display
    report_tests: snap.tests.map((t) => ({ test_type: t.test_type, standard: t.standard, sample_code: t.sample_code, results: t.results, passed: t.passed })),
    results: snap.tests.flatMap((t) => t.results.map((r) => ({ label: `${t.test_type} — ${r.label}`, value: r.value, unit: r.unit }))),
    standards: snap.standards,
    passed: snap.overall_passed,
    summary: `${typeAr} «${report.title}» معتمدة وصحيحة، صادرة عن شركة جهود برو المحدودة.`,
  };

  const { data, error } = await supabase.rpc("issue_certificate", {
    p_subject_type: "report",
    p_subject_id: report.id,
    p_subject_serial: report.serial,
    p_title: `شهادة اعتماد ${typeAr} — ${report.title}`,
    p_client_id: report.client_id,
    p_project_id: report.project_id,
    p_snapshot: snapshot,
  } as IssueArgs);
  if (error) {
    if (/forbidden/i.test(error.message)) return { ok: false, error: "ليست لديك صلاحية اعتماد وإصدار الشهادات." };
    return { ok: false, error: arDbError(error) };
  }
  const cert = (Array.isArray(data) ? data[0] : data) as { id: string } | null;
  revalidatePath(`/reports/${reportId}`);
  revalidatePath("/certificates");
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
    return { ok: false, error: arDbError(error) };
  }

  revalidatePath("/certificates");
  revalidatePath(`/certificates/${certId}`);
  return { ok: true, id: certId };
}
