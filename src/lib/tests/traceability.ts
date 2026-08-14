import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calibrationAtDate, type CalibrationRecord, type CalibrationAtDate } from "@/lib/equipment";
import { evaluateEquipmentGate, type EquipmentGateResult, type LinkedInstrument } from "./equipment-requirements";
import type { TestKey } from "@/lib/types";

// Re-exported so callers keep one import; the logic lives in a plain module so vitest can
// reach it (this file is server-only).
export { combineGateReasons } from "./gate-reasons";

/**
 * The one place that answers «هل كانت أجهزة هذا الاختبار معايرة يوم تنفيذه؟» for BOTH
 * certificate paths (single test, and report/study).
 *
 * ⚠️ The verdict is **re-derived** from `tests.performed_date` + the instrument's
 * `calibrations` rows. It deliberately does NOT read `test_equipment.calibration_id`, even
 * though that column usually holds the right record: there are two write paths into that
 * table and only one resolves the field server-side (`setTestEquipmentAction`), while
 * `saveTestResultAction` inserts whatever the client sent. A gate whose verdict depends on
 * which screen created the row is not a gate. `calibration_id` stays what it is — the audit
 * / display record of which certificate was on file.
 */
export type InstrumentTraceability = {
  equipment_id: string;
  code: string | null;
  name_ar: string | null;
  category: string;
  cal: CalibrationAtDate;
};

export type TestTraceability = {
  test_id: string;
  test_key: string;
  performed_date: string | null;
  instruments: InstrumentTraceability[];
  gate: EquipmentGateResult;
};

type EquipmentJoin = {
  id: string;
  code: string | null;
  name_ar: string | null;
  category: string | null;
  requires_calibration: boolean | null;
  calibrations: CalibrationRecord[] | null;
};

/**
 * Throws (Arabic) rather than degrading. A failed query here would otherwise surface as
 * "no instruments linked" — which happens to block, so it is fail-SAFE, but it would tell
 * the engineer to link equipment that is already linked and send them chasing a ghost.
 */
export async function evaluateTestTraceability(
  supabase: SupabaseClient,
  testIds: string[],
): Promise<Map<string, TestTraceability>> {
  const out = new Map<string, TestTraceability>();
  const ids = [...new Set(testIds.filter(Boolean))];
  if (!ids.length) return out;

  const [{ data: tests, error: tErr }, { data: links, error: lErr }] = await Promise.all([
    supabase.from("tests").select("id, test_key, performed_date").in("id", ids),
    supabase
      .from("test_equipment")
      .select(
        "test_id, equipment_id, equipment:equipment_id(id, code, name_ar, category, requires_calibration, calibrations(id, calibrated_at, due_at, certificate_no))",
      )
      .in("test_id", ids),
  ]);
  if (tErr) throw new Error(`تعذّر قراءة بيانات الاختبارات للتحقّق من المعايرة (${tErr.message}) — أعد المحاولة.`);
  if (lErr) throw new Error(`تعذّر قراءة أجهزة الاختبار وسجلات معايرتها (${lErr.message}) — أعد المحاولة.`);

  const byTest = new Map<string, typeof links>();
  for (const l of links ?? []) {
    const arr = byTest.get(l.test_id) ?? [];
    arr.push(l);
    byTest.set(l.test_id, arr);
  }

  for (const t of tests ?? []) {
    const instruments: InstrumentTraceability[] = (byTest.get(t.id) ?? []).map((l) => {
      const eq = (l as unknown as { equipment: EquipmentJoin | null }).equipment;
      return {
        equipment_id: l.equipment_id,
        code: eq?.code ?? null,
        name_ar: eq?.name_ar ?? null,
        category: eq?.category ?? "other",
        cal: calibrationAtDate(eq?.requires_calibration ?? false, eq?.calibrations ?? [], t.performed_date),
      };
    });
    const linked: LinkedInstrument[] = instruments.map((i) => ({
      equipment_id: i.equipment_id,
      code: i.code,
      category: i.category,
      cal_at_test: i.cal.status,
    }));
    out.set(t.id, {
      test_id: t.id,
      test_key: t.test_key,
      performed_date: t.performed_date,
      instruments,
      gate: evaluateEquipmentGate(t.test_key as TestKey, linked),
    });
  }

  /*
   * A requested test that came back from neither query would simply be ABSENT from the Map —
   * and `combineGateReasons` iterates the Map, so an absent test contributes no reason and
   * therefore does not block. A row the issuer cannot see under RLS, or one deleted between
   * approval and issuance, would sail through the calibration gate and print a blank test
   * date on the certificate. Silence is the failure mode; say it instead.
   */
  const missing = ids.filter((id) => !out.has(id));
  if (missing.length) {
    throw new Error(
      `تعذّر التحقّق من معايرة ${missing.length === 1 ? "اختبار" : `${missing.length} اختبارات`} مرتبطة بهذه الشهادة — قد تكون محذوفة أو خارج صلاحيتك. راجع الاختبارات المرتبطة ثم أعد المحاولة.`,
    );
  }
  return out;
}
