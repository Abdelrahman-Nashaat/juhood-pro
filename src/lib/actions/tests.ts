"use server";

import { arDbError } from "@/lib/db-error";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { reviewerIsIndependent } from "@/lib/auth/separation-of-duties";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { getTestDefinition } from "@/lib/tests/registry";
import { runTestCalc } from "@/lib/tests/run";
import { notify, roleRecipients } from "@/lib/notify";
import { riyadhTodayIso } from "@/lib/utils";
import { traceabilityEditPolicy, instrumentSetChanged } from "@/lib/tests/traceability-edit";
import { hasValidCertificateForTest } from "@/lib/tests/certified";
import type { Json } from "@/lib/supabase/database.types";
import type { ActionResult } from "./clients";

type Db = Awaited<ReturnType<typeof createClient>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * ‏يسجّل طباعة **كشف الاختبار** — الوثيقة التي تصل العميل فعلًا.
 *
 * ‏الجدول الذي وافق عليه م. حمزة في محادثته يذكر «سجل كامل لكل من فتح أو **طبع** الوثيقة».
 * ‏وكان مسجَّلًا للتقرير المُجمَّع وللشهادة، **ولا شيء لكشف الاختبار** — وهو أكثر ما يُطبع
 * ‏ويُسلَّم. فطباعةٌ تخرج من المختبر بلا أثر.
 *
 * ‏ويتحقّق أوّلًا أن المستدعي **يقرأ** هذا الاختبار فعلًا قبل الكتابة بعميل الإدارة الذي
 * ‏يتخطّى RLS: بلا ذلك يصير سجلّ التدقيق قابلًا لأن يُبذَر بوقائع مُختلَقة.
 *
 * ‏ويرمي عند الفشل بدل أن يبتلع — والزرّ يلتقط الرمية ويُبلّغها إلى صندوق الأخطاء، فلا
 * ‏تُطبع وثيقةٌ ويُقال إنها سُجِّلت وهي لم تُسجَّل.
 */
export async function logTestPrintAction(testId: string): Promise<void> {
  const ctx = await getEmployeeContext();
  if (!ctx) return;
  if (!UUID.test(testId)) return;

  const supabase = await createClient();
  const { data: visible } = await supabase.from("tests").select("id").eq("id", testId).maybeSingle();
  if (!visible) return;

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { error } = await createAdminClient().from("audit_log").insert({
    actor_id: ctx.employee.id,
    action: "test_print",
    entity_type: "tests",
    entity_id: testId,
    summary: "طباعة / حفظ PDF لكشف الاختبار",
  });
  if (error) throw new Error(arDbError(error));
}


/**
 * ‏الحارس المشترك لتعديل أثر القياس (التاريخ + الأجهزة). القاعدة كاملةً في
 * `lib/tests/traceability-edit.ts` — هنا فقط جمع الوقائع التي تُغذّيها.
 */
async function guardTraceabilityEdit(
  supabase: Db,
  ctx: NonNullable<Awaited<ReturnType<typeof getEmployeeContext>>>,
  testId: string,
): Promise<
  | { ok: true; postApproval: boolean; test: { id: string; status: string; performed_date: string | null } }
  | { ok: false; error: string }
> {
  const { data: test, error } = await supabase
    .from("tests").select("id, status, performed_date").eq("id", testId).single();
  if (error || !test) return { ok: false, error: "تعذّر العثور على الاختبار." };

  const certified = await hasValidCertificateForTest(testId);
  if (!certified.ok) return certified;

  const policy = traceabilityEditPolicy({
    status: test.status,
    hasValidCertificate: certified.value,
    canEnter: ctx.can("tests.enter"),
    canReview: ctx.can("tests.review"),
  });
  if (!policy.editable) return { ok: false, error: policy.reason ?? "غير مسموح." };
  return { ok: true, postApproval: policy.postApproval, test };
}

/** ‏تصحيحٌ بعد الاعتماد لا يمرّ بلا أثر: من فعله، ومتى، وما القيمة قبله وبعده. */
async function logPostApprovalTraceabilityEdit(
  actorId: string,
  entity: "tests" | "test_equipment",
  testId: string,
  summary: string,
  before: Json,
  after: Json,
): Promise<void> {
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    await createAdminClient().from("audit_log").insert({
      actor_id: actorId,
      action: "traceability_correction",
      entity_type: entity,
      entity_id: testId,
      summary,
      before,
      after,
    });
  } catch { /* best-effort — لا يُفشل التصحيح نفسه */ }
}

/**
 * Create an empty test of a given type, attached to a sample and/or request — or, for
 * in-hole field tests like SPT, to a borehole with no sample at all (the whole hole is one
 * test; recovered samples are separate rows at their own depths).
 */
export async function createTestAction(input: {
  test_key: string;
  standard?: string;
  sample_id?: string | null;
  request_id?: string | null;
  borehole_id?: string | null;
  assigned_to?: string | null;
}): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("tests.enter")) return { ok: false, error: "ليست لديك صلاحية إدخال الاختبارات." };
  const def = getTestDefinition(input.test_key);
  if (!def) return { ok: false, error: "نوع اختبار غير مدعوم بعد." };
  // An SPT result is meaningless without the hole it came from — and the boring log is
  // assembled by querying tests BY borehole, so an unlinked SPT would be invisible.
  if (input.test_key === "spt" && !input.borehole_id) {
    return { ok: false, error: "اختبار الاختراق القياسي يجب أن يرتبط بجسّة — اختر الجسّة أولًا." };
  }
  // One SPT run per hole: a second row would silently split the log in two.
  if (input.test_key === "spt" && input.borehole_id) {
    const sb = await createClient();
    const { count } = await sb
      .from("tests").select("id", { count: "exact", head: true })
      .eq("borehole_id", input.borehole_id).eq("test_key", "spt").is("deleted_at", null);
    if ((count ?? 0) > 0) {
      return { ok: false, error: "لهذه الجسّة اختبار اختراق قياسي مسجَّل بالفعل — افتحه وأضف الفترات إليه بدل إنشاء اختبار ثانٍ." };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tests")
    .insert({
      test_key: input.test_key,
      standard: input.standard ?? def.defaultStandard,
      sample_id: input.sample_id || null,
      request_id: input.request_id || null,
      borehole_id: input.borehole_id || null,
      assigned_to: input.assigned_to || null,
      status: "pending",
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: arDbError(error) };
  revalidatePath("/tests");
  if (input.request_id) revalidatePath(`/requests/${input.request_id}`);
  if (input.borehole_id) revalidatePath(`/boreholes/${input.borehole_id}`);
  return { ok: true, id: data.id };
}

/**
 * Save raw inputs and AUTHORITATIVELY recompute `computed` server-side (never trust a
 * client-sent computed blob). Blocking validity errors keep the test in_progress.
 */
export async function saveTestResultAction(input: {
  testId: string;
  standard?: string | null;
  raw_inputs: unknown;
  performed_date?: string | null;
  remarks?: string | null;
  finalize?: boolean;
  equipment?: { equipment_id: string; calibration_id?: string | null }[];
  links?: { source_test_id: string; relation: string }[];
}): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("tests.enter")) return { ok: false, error: "ليست لديك صلاحية إدخال نتائج الاختبارات." };

  const supabase = await createClient();
  const { data: test, error: tErr } = await supabase
    .from("tests")
    .select("id, test_key, status, performed_date")
    .eq("id", input.testId)
    .single();
  if (tErr || !test) return { ok: false, error: "تعذّر العثور على الاختبار." };
  if (test.status === "approved") return { ok: false, error: "الاختبار معتمد ولا يمكن تعديله — أنشئ اختبارًا جديدًا." };

  // Cross-test MDD provenance guard: a linked proctor reference must be APPROVED and
  // curve-valid, and the frozen mdd_ref must match its stored MDD. The picker already limits
  // the choices in the UI; re-enforced here so a crafted payload can't smuggle in an
  // unapproved or Tier-B (invalid-peak) proctor as the basis of a certified RC verdict.
  if (test.test_key === "field_density" || test.test_key === "cbr") {
    const ri = input.raw_inputs as { mdd_source_test_id?: string | null; mdd_ref?: number | null } | null;
    if (ri?.mdd_source_test_id) {
      const { data: src } = await supabase
        .from("tests")
        .select("id, test_key, status, computed")
        .eq("id", ri.mdd_source_test_id)
        .is("deleted_at", null)
        .maybeSingle();
      const c = (src?.computed ?? {}) as { mdd?: number | null; mdd_corrected?: number | null; curveValid?: boolean };
      const srcMdd = c.mdd_corrected ?? c.mdd;
      if (!src || src.test_key !== "proctor" || src.status !== "approved" || c.curveValid !== true || srcMdd == null) {
        return { ok: false, error: "مرجع بروكتور غير صالح — يجب أن يكون اختبار بروكتور معتمدًا وذا قمة منحنى صالحة." };
      }
      if (ri.mdd_ref != null && Math.abs(ri.mdd_ref - srcMdd) > 0.0005) {
        return { ok: false, error: "قيمة MDD المرجعية لا تطابق نتيجة اختبار بروكتور المرتبط — أعد اختيار المرجع." };
      }
    }
  }

  // Authoritative recompute from raw_inputs.
  const run = runTestCalc(test.test_key, input.raw_inputs);
  if (!run.ok) return { ok: false, error: run.error };
  const blocking = run.result.gates.filter((g) => g.severity === "error" && !g.passed);
  const status = input.finalize && blocking.length === 0 ? "completed" : "in_progress";

  const { error } = await supabase
    .from("tests")
    .update({
      standard: input.standard ?? null,
      raw_inputs: input.raw_inputs as Json,
      computed: run.result.summary as Json,
      passed: run.result.passed,
      remarks: input.remarks ?? null,
      performed_by: ctx.employee.id,
      /*
       * تاريخ التنفيذ لا يُخمَّن. كان هنا `?? riyadhTodayIso()`، ولا حاسبة من التسع ترسل
       * الحقل، فكان كل اختبار يُختم بيوم *إدخال البيانات* بلا أن يكتبه أحد — ثم يُطبع تحت
       * DATE TESTED ويُبنى عليه حكم المعايرة. اختبار قرص تحميل نُفِّذ في الموقع وأُدخل بعد
       * يومين كان يحمل تاريخًا خاطئًا بيومين، بلا أثر يميّزه عن تاريخ كتبه إنسان.
       *
       * الآن يبقى فارغًا حتى يُسجَّل من «تاريخ التنفيذ» في صفحة الاختبار، وبوابة الشهادة
       * تطلبه صراحةً. الفراغ يُقال، والتخمين لا يُقال.
       */
      performed_date: input.performed_date ?? test.performed_date ?? null,
      status,
    })
    .eq("id", input.testId);
  if (error) return { ok: false, error: arDbError(error) };

  // Replace cross-test provenance links (the frozen values live in raw_inputs.references).
  // ISO 17025 traceability: a failed write here must surface — the results saved, the links didn't.
  if (input.links) {
    const { error: lDelErr } = await supabase.from("test_links").delete().eq("test_id", input.testId);
    if (lDelErr) return { ok: false, error: `حُفظت النتائج لكن تعذّر تحديث روابط المصدر (${arDbError(lDelErr)}) — أعد الحفظ.` };
    if (input.links.length) {
      const { error: lInsErr } = await supabase.from("test_links").insert(
        input.links.map((l) => ({ test_id: input.testId, source_test_id: l.source_test_id, relation: l.relation })),
      );
      if (lInsErr) return { ok: false, error: `حُفظت النتائج لكن تعذّر حفظ روابط المصدر (${arDbError(lInsErr)}) — أعد الحفظ.` };
    }
  }

  // Replace equipment links (traceability feeding the calibration gate) — same policy.
  if (input.equipment) {
    const { error: eDelErr } = await supabase.from("test_equipment").delete().eq("test_id", input.testId);
    if (eDelErr) return { ok: false, error: `حُفظت النتائج لكن تعذّر تحديث ربط الأجهزة (${arDbError(eDelErr)}) — أعد الحفظ.` };
    if (input.equipment.length) {
      const { error: eInsErr } = await supabase.from("test_equipment").insert(
        input.equipment.map((e) => ({
          test_id: input.testId,
          equipment_id: e.equipment_id,
          calibration_id: e.calibration_id ?? null,
        })),
      );
      if (eInsErr) return { ok: false, error: `حُفظت النتائج لكن تعذّر ربط الأجهزة (${arDbError(eInsErr)}) — أعد الحفظ.` };
    }
  }

  // Bell: a completed entry lands in the reviewers' queue.
  if (status === "completed") {
    await notify({
      recipients: await roleRecipients(["manager", "engineer"], ctx.employee.id),
      kind: "test_review",
      title: `اختبار جاهز للمراجعة — ${getTestDefinition(test.test_key)?.labelAr ?? test.test_key}`,
      entityType: "tests", entityId: input.testId, href: `/tests/${input.testId}`,
    });
  }

  revalidatePath(`/tests/${input.testId}`);
  revalidatePath("/tests");
  return { ok: true, id: input.testId };
}

/**
 * Set which calibrated instruments were used for a test (ISO 17025 traceability). Replaces
 * the test_equipment rows and, for each instrument, snapshots the calibration valid at the
 * test date (or the latest) for the report. Feeds the certificate-issuance calibration gate.
 *
 * ‏كان يرفض كل تعديل بعد الاعتماد — وبوابة الإصدار تعمل بعد الاعتماد وتطلب هذا الربط نفسه،
 * فكان اختبارٌ اعتُمد بلا أجهزة مربوطة لا يُشهَّد أبدًا. الحدّ الآن هو الشهادة السارية لا
 * الاعتماد (`lib/tests/traceability-edit.ts`).
 */
export async function setTestEquipmentAction(
  testId: string,
  equipmentIds: string[],
): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("tests.enter")) return { ok: false, error: "ليست لديك صلاحية ربط أجهزة الاختبار." };

  const supabase = await createClient();
  const guard = await guardTraceabilityEdit(supabase, ctx, testId);
  if (!guard.ok) return guard;
  const { test, postApproval } = guard;

  // ‏الحال قبل التصحيح، للتدقيق. `null` تعني **لم نستطع القراءة** لا «لا أجهزة مربوطة»:
  // ‏هذا الصفّ وحده غايته إثبات ما تغيّر بعد توقيع المراجع، فقراءةٌ فاشلة تُقلب إلى `[]`
  // ‏تجعله يشهد زورًا. ولا يُفشل التصحيح — منعُ إصلاح الطريق المسدود لتعذُّر قراءةٍ أسوأ.
  let before: string[] | null = null;
  if (postApproval) {
    const prev = await supabase.from("test_equipment").select("equipment_id").eq("test_id", testId);
    before = prev.error ? null : (prev.data ?? []).map((r) => r.equipment_id);
  }

  const ids = Array.from(new Set(equipmentIds.filter(Boolean)));
  // Record, per instrument, the calibration certificate that COVERS the test date — or null.
  //
  // Two deliberate changes from the original: it no longer falls back to the newest
  // calibration when none covers the date (a column named `calibration_id` on a row that
  // says "this instrument was used for this test" reads as "the calibration the test ran
  // under"; pointing it at an unrelated record makes the audit trail lie), and it no longer
  // substitutes today's date for a missing `performed_date` — an undated test gets null, and
  // the issuance gate says so out loud instead of quietly resolving against the wrong day.
  //
  // This value is the audit/display record only. The certificate gate re-derives its own
  // verdict (see lib/tests/traceability.ts) because the other write path into this table
  // takes `calibration_id` straight from the client.
  const onDate = test.performed_date;
  let calByEquipment: Record<string, string | null> = {};
  if (ids.length && onDate) {
    const { data: cals, error: calErr } = await supabase
      .from("calibrations")
      .select("id, equipment_id, calibrated_at, due_at")
      .in("equipment_id", ids)
      .order("calibrated_at", { ascending: false });
    // Without this the snapshot would silently store calibration_id = null for every instrument.
    if (calErr) return { ok: false, error: `تعذّر قراءة سجلات المعايرة (${arDbError(calErr)}) — أعد المحاولة.` };
    calByEquipment = ids.reduce<Record<string, string | null>>((acc, eqId) => {
      const eqCals = (cals ?? []).filter((c) => c.equipment_id === eqId);
      // Same predicate as `calibrationAtDate`: an open-ended record (no due date) does not
      // establish the instrument was in tolerance on that day, so it does not count.
      acc[eqId] = eqCals.find((c) => c.calibrated_at <= onDate && !!c.due_at && c.due_at >= onDate)?.id ?? null;
      return acc;
    }, {});
  }

  const { error: delErr } = await supabase.from("test_equipment").delete().eq("test_id", testId);
  if (delErr) return { ok: false, error: arDbError(delErr) };
  if (ids.length) {
    const { error } = await supabase.from("test_equipment").insert(
      ids.map((equipment_id) => ({ test_id: testId, equipment_id, calibration_id: calByEquipment[equipment_id] ?? null })),
    );
    if (error) return { ok: false, error: arDbError(error) };
  }
  // ‏لا يُقيَّد صفٌّ إلا إذا تغيّرت الأجهزة فعلًا — انظر `instrumentSetChanged`.
  if (postApproval && instrumentSetChanged(before, ids)) {
    await logPostApprovalTraceabilityEdit(
      ctx.employee.id, "test_equipment", testId,
      "تصحيح أجهزة اختبار معتمد (أثر المعايرة)",
      { equipment_ids: before } as Json, { equipment_ids: ids } as Json,
    );
  }
  revalidatePath(`/tests/${testId}`);
  return { ok: true, id: testId };
}

/**
 * Record the date the test was ACTUALLY performed.
 *
 * There was no way to enter this. `saveTestResultAction` defaults it to «اليوم» at the
 * moment of data entry, which for field work — a plate load test run on site, typed up two
 * days later — silently stamps the wrong day onto a document whose header reads DATE TESTED.
 * It is also the anchor of the calibration gate, so a wrong date can flip a certificate's
 * traceability verdict either way.
 *
 * Re-links equipment afterwards so the stored calibration certificate follows the new date
 * instead of staying pinned to whatever the old one resolved.
 *
 * ‏وكان يرفض بعد الاعتماد، بينما بوابة الإصدار — التي تلي الاعتماد — تمنع بلا هذا التاريخ.
 * الحدّ الآن هو الشهادة السارية (`lib/tests/traceability-edit.ts`)، وتصحيحُ ما بعد الاعتماد
 * يتطلب صلاحية المراجعة ويُقيَّد في سجلّ التدقيق.
 */
export async function setTestPerformedDateAction(testId: string, date: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("tests.enter")) return { ok: false, error: "ليست لديك صلاحية تعديل بيانات الاختبار." };

  const value = (date ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false, error: "صيغة التاريخ غير صحيحة (YYYY-MM-DD)." };
  // Reject impossible calendar dates (e.g. 2026-02-31, which Postgres would refuse anyway,
  // and 2026-13-01) before they reach the database, so the user gets Arabic not SQLSTATE.
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    return { ok: false, error: "تاريخ غير موجود في التقويم." };
  }
  // A test performed tomorrow has not been performed. Compared in KSA time so a technician
  // entering "today" late at night isn't told their own date is in the future.
  if (value > riyadhTodayIso()) return { ok: false, error: "تاريخ التنفيذ لا يمكن أن يكون في المستقبل." };

  const supabase = await createClient();
  const guard = await guardTraceabilityEdit(supabase, ctx, testId);
  if (!guard.ok) return guard;
  const { test, postApproval } = guard;

  const { error } = await supabase.from("tests").update({ performed_date: value }).eq("id", testId);
  if (error) return { ok: false, error: arDbError(error) };
  if (postApproval) {
    await logPostApprovalTraceabilityEdit(
      ctx.employee.id, "tests", testId,
      "تصحيح تاريخ تنفيذ اختبار معتمد (مرساة بوابة المعايرة)",
      { performed_date: test.performed_date } as Json, { performed_date: value } as Json,
    );
  }

  // The calibration snapshot on each linked instrument was resolved against the OLD date.
  // Leaving it would keep pointing at a certificate that may not cover the new one.
  const { data: links, error: lErr } = await supabase.from("test_equipment").select("equipment_id").eq("test_id", testId);
  if (lErr) return { ok: false, error: `حُفظ التاريخ لكن تعذّرت إعادة ربط الأجهزة (${arDbError(lErr)}) — أعد حفظ الأجهزة.` };
  if (links?.length) {
    const res = await setTestEquipmentAction(testId, links.map((l) => l.equipment_id));
    if (!res.ok) return { ok: false, error: `حُفظ التاريخ لكن تعذّر تحديث معايرة الأجهزة عليه (${res.error})` };
  }

  revalidatePath(`/tests/${testId}`);
  revalidatePath("/tests");
  return { ok: true, id: testId };
}

/** Engineer/manager review: approve (→ certifiable) or reject (back for rework). */
export async function reviewTestAction(
  testId: string,
  decision: "approve" | "reject",
  remarks?: string,
): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("tests.review")) return { ok: false, error: "ليست لديك صلاحية مراجعة واعتماد الاختبارات." };
  if (decision === "reject" && !remarks?.trim()) return { ok: false, error: "سبب الرفض مطلوب." };

  const supabase = await createClient();

  /* ‏استقلالُ المراجِع عن المنفِّذ — يُقرأ **قبل** الكتابة لا بعدها: `performed_by` كان
     ‏يُقرأ في نفس النداء الذي يعتمد، فيصل متأخّرًا عن القرار. `ISO/IEC 17025 §6.2.6`. */
  const { data: before } = await supabase
    .from("tests").select("performed_by").eq("id", testId).is("deleted_at", null).maybeSingle();
  if (!before) return { ok: false, error: "الاختبار غير موجود." };
  const indep = reviewerIsIndependent(before.performed_by, ctx.employee.id, "الاختبار");
  if (!indep.ok) return { ok: false, error: indep.error };

  const now = new Date().toISOString();
  const patch =
    decision === "approve"
      ? { status: "approved" as const, reviewed_by: ctx.employee.id, reviewed_at: now, approved_by: ctx.employee.id, approved_at: now }
      : { status: "rejected" as const, reviewed_by: ctx.employee.id, reviewed_at: now, remarks: remarks?.trim() ?? null };

  const { data: updated, error } = await supabase
    .from("tests")
    .update(patch)
    .eq("id", testId)
    .select("performed_by, test_key")
    .single();
  if (error) return { ok: false, error: arDbError(error) };

  // Bell: tell the technician who entered the results what the reviewer decided.
  if (updated?.performed_by && updated.performed_by !== ctx.employee.id) {
    await notify({
      recipients: [updated.performed_by],
      kind: "test_decided",
      title: decision === "approve"
        ? `اعتُمد اختبار ${getTestDefinition(updated.test_key)?.labelAr ?? updated.test_key}`
        : `أُعيد اختبار ${getTestDefinition(updated.test_key)?.labelAr ?? updated.test_key} للتصحيح`,
      body: decision === "reject" ? remarks?.trim() : undefined,
      entityType: "tests", entityId: testId, href: `/tests/${testId}`,
    });
  }

  revalidatePath(`/tests/${testId}`);
  revalidatePath("/tests");
  return { ok: true, id: testId };
}

/**
 * ‏ربط اختبارٍ قائم بطلب خدمة — أي بعميل.
 *
 * ‏كان `request_id` يُكتب عند الإنشاء وحده، ونافذة الإنشاء تختار «بدون ربط بطلب» افتراضًا.
 * ‏فاختبارٌ أُنشئ على عجلٍ في الموقع **لا سبيل بعدها لربطه**، وشهادتُه تصدر بلا اسم عميل —
 * ‏عنصرٌ يوجبه ISO 17025 §7.8.2.1(e). قِيس على الإنتاج: `JPR-CERT-2026-00014` سارية وبلا عميل.
 *
 * ‏والحدّ هنا هو حدّ أثر القياس نفسه (`traceability-edit.ts`): الطرف الذي صدرت له الشهادة
 * ‏مُجمَّد في لقطتها الموقَّعة، فتغيير الطلب تحت شهادة سارية يجعل السجلّ يكذب. قبل الشهادة
 * ‏يُصحَّح، وبعد الاعتماد يُقيَّد في سجلّ التدقيق.
 */
export async function setTestRequestAction(testId: string, requestId: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("tests.enter")) return { ok: false, error: "ليست لديك صلاحية تعديل بيانات الاختبار." };

  const value = (requestId ?? "").trim();
  if (!value) return { ok: false, error: "اختر طلب الخدمة." };

  const supabase = await createClient();
  const guard = await guardTraceabilityEdit(supabase, ctx, testId);
  if (!guard.ok) return guard;
  const { postApproval } = guard;

  // ‏الطلب موجودٌ وغير محذوف — وإلّا رُبط الاختبار بمعرّفٍ لا يُقرأ منه عميل، فعاد الحقل
  // ‏فارغًا في اللقطة والمستخدم يظنّ أنه أصلح شيئًا.
  const { data: req, error: rErr } = await supabase
    .from("service_requests").select("id, serial, client_id")
    .eq("id", value).is("deleted_at", null).maybeSingle();
  if (rErr) return { ok: false, error: arDbError(rErr) };
  if (!req) return { ok: false, error: "طلب الخدمة غير موجود أو محذوف." };

  // ‏الحارس يقرأ `id, status, performed_date` فقط، فقراءة القيمة السابقة صريحة هنا:
  // ‏قيدُ تدقيقٍ يقول «كان null» عن حقلٍ لم يُقرأ = واقعة مُختلَقة في السجلّ.
  let before: string | null = null;
  if (postApproval) {
    const { data: prev } = await supabase.from("tests").select("request_id").eq("id", testId).single();
    before = prev?.request_id ?? null;
  }

  const { error } = await supabase.from("tests").update({ request_id: value }).eq("id", testId);
  if (error) return { ok: false, error: arDbError(error) };

  if (postApproval) {
    await logPostApprovalTraceabilityEdit(
      ctx.employee.id, "tests", testId,
      "ربط اختبار معتمد بطلب خدمة (طرف الشهادة)",
      { request_id: before } as Json,
      { request_id: value } as Json,
    );
  }

  revalidatePath(`/tests/${testId}`);
  revalidatePath("/tests");
  revalidatePath(`/requests/${value}`);
  return { ok: true, id: testId };
}
