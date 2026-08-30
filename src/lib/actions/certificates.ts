"use server";

import { arDbError } from "@/lib/db-error";
import { endorsementSnapshot } from "@/lib/company/accreditation-snapshot";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { runTestCalc } from "@/lib/tests/run";
import { certifiedFields } from "@/lib/tests/trust";
import { getTestDefinition } from "@/lib/tests/registry";
import { evaluateTestTraceability, combineGateReasons } from "@/lib/tests/traceability";
import { TEST_KEY_AR, REPORT_TYPE_AR, type TestKey, type ReportType } from "@/lib/types";
import type { ApprovalSnapshot } from "@/lib/reports/snapshot";
import { pickReportParty, type PartyCandidate } from "@/lib/reports/party";
import { certificateSummaryAr } from "@/lib/cert/summary-ar";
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

type Db = Awaited<ReturnType<typeof createClient>>;

type PartySnapshot = {
  client_name: string | null;
  client_name_en: string | null;
  client_code: string | null;
  project_name: string | null;
};

/**
 * الطرف الذي صدرت له الشهادة — الاسم لا المعرّف.
 *
 * ISO 17025 §7.8.2.1(e) يوجب أن يحمل التقرير اسم العميل. و`issue_certificate` تخزّن
 * `client_id`/`project_id` **كعمودين**، بينما الوثيقة المطبوعة وصفحة التحقّق العامة
 * تُصيّران من `snapshot` المجمَّد وحده. فمسارَا الاختبار والتقرير — وهما اللذان يصدر
 * منهما عمل المختبر فعلًا — كانا يُنتجان شهادةً تطبع «العميل: —» لعميلٍ تعرف القاعدة
 * اسمه. مسار الطلب وحده كان يملأه، فبدا الحقل سليمًا في المراجعة.
 *
 * ويفشل بصوتٍ عالٍ إن وُجد المعرّف وتعذّرت قراءة الاسم: إصدار وثيقة رسمية ناقصة الطرف
 * أسوأ من رفض الإصدار. أمّا غياب المعرّف أصلًا (اختبار بلا طلب) فليس عيبًا — لا طرفَ
 * ليُسمَّى، ويبقى الحقل فارغًا بصدق.
 */
async function partySnapshot(
  supabase: Db,
  clientId: string | null | undefined,
  projectId: string | null | undefined,
): Promise<{ ok: true; value: PartySnapshot } | { ok: false; error: string }> {
  const [c, p] = await Promise.all([
    clientId
      ? supabase.from("clients").select("name_ar, name_en, code").eq("id", clientId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    projectId
      ? supabase.from("projects").select("name_ar").eq("id", projectId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (c.error || (clientId && !c.data)) {
    return { ok: false, error: `تعذّر قراءة بيانات العميل المرتبط — لا تُصدر شهادة بلا اسم العميل (ISO 17025 §7.8.2.1). ${c.error ? arDbError(c.error) : ""}`.trim() };
  }
  if (p.error || (projectId && !p.data)) {
    return { ok: false, error: `تعذّر قراءة بيانات المشروع المرتبط. ${p.error ? arDbError(p.error) : ""}`.trim() };
  }
  return {
    ok: true,
    value: {
      client_name: c.data?.name_ar ?? null,
      client_name_en: c.data?.name_en ?? null,
      client_code: c.data?.code ?? null,
      project_name: p.data?.name_ar ?? null,
    },
  };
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
    .select("id, serial, title, client_id, project_id")
    .eq("id", requestId)
    .single();
  if (reqErr || !req) return { ok: false, error: "تعذّر العثور على الطلب." };

  const party = await partySnapshot(supabase, req.client_id, req.project_id);
  if (!party.ok) return party;

  const snapshot = {
    ...party.value,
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
 * enforces the calibration gate **as of the date the test was performed** — an instrument
 * calibrated after the work was done does not make that work traceable, and one whose
 * calibration lapsed since does not make it untraceable.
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

  // ISO 17025 §7.8.2.1 — a report/certificate states the date of performance. Beyond the
  // document being incomplete without it, it is the anchor the calibration gate below needs:
  // with no date there is no day whose calibration we could check.
  if (!test.performed_date) {
    return {
      ok: false,
      error: "لا يمكن إصدار الشهادة — تاريخ تنفيذ الاختبار غير مسجّل. سجّله من صفحة الاختبار (يُطبع على الشهادة، وعليه تُبنى بوابة المعايرة) ثم أعد المحاولة.",
    };
  }

  // Calibration gate (HARD) — every REQUIRED instrument category for this test type must be
  // satisfied by a linked instrument that was in calibration ON `performed_date`. Anchoring
  // to the test date rather than to today is the correctness point: an instrument
  // re-calibrated after the fact does not retroactively make the result traceable.
  let traceability;
  try {
    traceability = await evaluateTestTraceability(supabase, [testId]);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "تعذّر التحقّق من معايرة الأجهزة." };
  }
  const reasons = combineGateReasons(traceability, () => ""); // single test — no prefix needed
  if (reasons.length) {
    return {
      ok: false,
      error: `لا يمكن إصدار الشهادة — بوابة المعايرة (ISO 17025) بتاريخ التنفيذ ${test.performed_date}: ${reasons.join("؛ ")}. اربط الأجهزة المعايرة المطلوبة أو سجّل شهادة المعايرة السارية في ذلك التاريخ ثم أعد المحاولة.`,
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

  // بلا `request_title`: حقل «الموضوع» يعود عندئذٍ إلى عنوان الشهادة نفسها («شهادة اعتماد
  // نتائج الكثافة الحقلية») بدل تكرار اسم المشروع المطبوع في السطر الذي فوقه.
  const party = await partySnapshot(supabase, req?.client_id, req?.project_id);
  if (!party.ok) return party;

  const snapshot = {
    ...party.value,
    test_type: TEST_KEY_AR[test.test_key as TestKey] ?? test.test_key,
    test_key: test.test_key,
    standard: test.standard ?? null,
    sample_code: sample?.code ?? null,
    // ISO 17025 §7.8.2.1(g). Until now this was SELECTed and then dropped, so not one issued
    // certificate stated when the work was done — leaving a client unable to tie the document
    // to the pour/layer it describes, with only the issue date to go on.
    performed_date: test.performed_date,
    results: certified.map((f) => ({ label: f.labelAr, value: f.value, unit: f.unit ?? null })),
    passed: run.result.passed,
    summary: `نتائج اختبار ${def?.labelAr ?? test.test_key} المعتمدة وفق ${test.standard ?? "المواصفة المعتمدة"}، صادرة عن شركة جهود برو المحدودة.`,
    // ‏قرارُ الاعتماد وقاعدةُ القرار يُجمَّدان هنا لا يُحسبان عند المسح: جدولُ النطاق
    // ‏يتغيّر، واللقطة عقدٌ يقول ماذا كان الحال **يوم الإصدار**.
    ...(await endorsementSnapshot(
      supabase,
      [{ testKey: test.test_key as string, atDate: test.performed_date as string | null }],
      test.performed_date as string | null,
      { hasVerdict: run.result.passed != null },
    )),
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

  // Calibration gate for the REPORT path. This path had none at all — a study certificate
  // could be issued with zero traceability checking, and reports are the form the lab
  // actually issues to clients (both of the owner's real documents are reports). Same rule
  // as the single-test path: every linked test's required instruments must have been in
  // calibration on that test's own performed date.
  //
  // Derived LIVE from the database rather than read out of `approval_snapshot`, so reports
  // approved before this existed are still evaluated instead of sailing through on a missing
  // field — and so the verdict never depends on the age of a stored blob.
  let traceability;
  try {
    traceability = await evaluateTestTraceability(supabase, snap.tests.map((t) => t.test_id));
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "تعذّر التحقّق من معايرة الأجهزة." };
  }
  const labelOf = (testId: string) => {
    const t = snap.tests.find((x) => x.test_id === testId);
    return t ? `${t.test_type}${t.sample_code ? ` (${t.sample_code})` : ""}` : "اختبار";
  };
  const reasons = combineGateReasons(traceability, labelOf);
  if (reasons.length) {
    return {
      ok: false,
      error: `لا يمكن إصدار الشهادة — بوابة المعايرة (ISO 17025): ${reasons.join("؛ ")}. عالج الأجهزة أو تواريخ التنفيذ من صفحات الاختبارات ثم أعد المحاولة.`,
    };
  }

  const typeAr = REPORT_TYPE_AR[report.report_type as ReportType] ?? report.report_type;

  /*
   * ‏طرف الشهادة: `reports.client_id` يُكتب مرّةً عند الإنشاء (`deriveFromRequest`)، فتقريرٌ
   * ‏أُنشئ من اختبارٍ لم يكن مربوطًا بطلبٍ بعد يبقى بلا عميل إلى الأبد — ولو رُبط الاختبار
   * ‏لاحقًا. وهذا ما أنتج `JPR-CERT-2026-00014` على الإنتاج: سارية ولقطتها بلا عميل.
   *
   * ‏فيُشتقّ حيًّا من اختبارات التقرير عند الإصدار — مثل بوّابة المعايرة أعلاه بالضبط.
   */
  let clientId = report.client_id;
  let projectId = report.project_id;
  if (!clientId) {
    const { data: linked, error: lErr } = await supabase
      .from("tests")
      .select("service_requests(client_id, project_id)")
      .in("id", snap.tests.map((t) => t.test_id))
      .is("deleted_at", null);
    if (lErr) return { ok: false, error: `تعذّر تحديد عميل التقرير — ${arDbError(lErr)}` };
    const picked = pickReportParty(
      (linked ?? [])
        .map((r) => (r as { service_requests: PartyCandidate | null }).service_requests)
        .filter((v): v is PartyCandidate => !!v),
    );
    if (!picked.ok) {
      return {
        ok: false,
        error: "اختبارات هذا التقرير تتبع أكثر من عميل — لا تُصدَر شهادة واحدة لعميلين. افصل التقرير أو صحّح ربط الاختبارات بطلباتها.",
      };
    }
    clientId = picked.clientId;
    projectId = projectId ?? picked.projectId;
    // ‏يُثبَّت على التقرير كي تتّسق كل السطوح (صفحة التقرير · تصدير DOCX · شهادة لاحقة)،
    // ‏ولا يُكتب إلا فوق فراغ — لا تُدهَس قيمةٌ اختارها إنسان.
    if (clientId) {
      await supabase.from("reports").update({ client_id: clientId, project_id: projectId }).eq("id", reportId).is("client_id", null);
    }
  }

  const party = await partySnapshot(supabase, clientId, projectId);
  if (!party.ok) return party;

  const snapshot = {
    ...party.value,
    report_type: report.report_type,
    // per-test certified breakdown (Tier-A only) + a flat list for simple display
    report_tests: snap.tests.map((t) => ({
      test_type: t.test_type, standard: t.standard, sample_code: t.sample_code, results: t.results, passed: t.passed,
      // From the live record, not the snapshot: snapshots frozen before this field existed
      // would otherwise print a blank test date on the certificate.
      performed_date: t.performed_date ?? traceability.get(t.test_id)?.performed_date ?? null,
    })),
    results: snap.tests.flatMap((t) => t.results.map((r) => ({ label: `${t.test_type} — ${r.label}`, value: r.value, unit: r.unit }))),
    standards: snap.standards,
    passed: snap.overall_passed,
    summary: certificateSummaryAr(typeAr, report.title),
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
