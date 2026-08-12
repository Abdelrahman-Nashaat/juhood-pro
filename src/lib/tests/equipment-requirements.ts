import type { TestKey } from "@/lib/types";
import type { CalStatus } from "@/lib/equipment";

/**
 * ISO 17025 traceability: which calibrated instrument categories each test type requires.
 * A requirement is satisfied by AT LEAST ONE linked instrument from `categories` whose
 * calibration is usable (valid / due-soon / not-required). This drives both the live UI
 * checklist and the HARD certificate-issuance gate (issueCertificateForTestAction), so the
 * success criterion "the calibration gate holds" is literally enforced — a certified test's
 * required equipment must have valid in-date calibration evidence, else issuance is blocked.
 *
 * `categories` with >1 entry is an "any one of" group (e.g. field-density density apparatus
 * may be a sand cone OR a nuclear gauge). Categories match `equipment.category`.
 */
export type EquipmentRequirement = {
  id: string;
  /** at least one linked, in-date instrument from any of these categories satisfies it */
  categories: string[];
  labelAr: string;
};

export const REQUIRED_EQUIPMENT: Record<TestKey, EquipmentRequirement[]> = {
  moisture: [
    { id: "balance", categories: ["balance"], labelAr: "ميزان معاير" },
    { id: "oven", categories: ["oven"], labelAr: "فرن تجفيف معاير الحرارة" },
  ],
  proctor: [
    { id: "balance", categories: ["balance"], labelAr: "ميزان معاير" },
    { id: "oven", categories: ["oven"], labelAr: "فرن تجفيف معاير الحرارة" },
  ],
  sieve: [
    { id: "balance", categories: ["balance"], labelAr: "ميزان معاير" },
    { id: "sieves", categories: ["sieve_set"], labelAr: "مجموعة مناخل مُتحقَّق من فتحاتها" },
  ],
  atterberg: [
    { id: "balance", categories: ["balance"], labelAr: "ميزان معاير" },
    { id: "oven", categories: ["oven"], labelAr: "فرن تجفيف معاير الحرارة" },
  ],
  field_density: [
    { id: "balance", categories: ["balance"], labelAr: "ميزان معاير" },
    { id: "density_apparatus", categories: ["sand_cone", "nuclear_gauge"], labelAr: "جهاز قياس الكثافة (مخروط رملي أو جهاز نووي)" },
  ],
  cbr: [
    { id: "balance", categories: ["balance"], labelAr: "ميزان معاير" },
    { id: "load", categories: ["proving_ring", "load_frame", "cbr_apparatus"], labelAr: "جهاز قياس الحمل المعاير (حلقة تحميل/إطار تحميل/جهاز CBR)" },
  ],
  plate_load: [
    { id: "load", categories: ["proving_ring", "load_frame"], labelAr: "جهاز قياس الحمل المعاير (حلقة تحميل/إطار تحميل)" },
  ],
  chemical: [
    { id: "balance", categories: ["balance"], labelAr: "ميزان معاير" },
  ],
  // SPT: الجهاز الذي يُنتج النتيجة هو نظام الدقّ نفسه — كتلة المطرقة ومسافة سقوطها (ونسبة
  // طاقتها ER) وأبعاد الآخذة المشقوقة. بلا تحقّق منها تكون N رقمًا بلا أثر معايرة.
  spt: [
    { id: "spt_hammer", categories: ["spt_hammer"], labelAr: "مطرقة SPT مُتحقَّق من كتلتها (٦٣٫٥ كجم) ومسافة سقوطها (٧٦٢ مم)" },
    { id: "split_spoon", categories: ["split_spoon"], labelAr: "آخذة مشقوقة قياسية مُتحقَّق من أبعادها (٥١/٣٥ مم)" },
  ],
};

/** A linked instrument with its category + current calibration status. */
export type LinkedInstrument = {
  equipment_id: string;
  category: string;
  cal_status: CalStatus;
};

/** A calibration status is usable for certification when not overdue and not missing. */
export function isUsableCalibration(s: CalStatus): boolean {
  return s === "valid" || s === "due_soon" || s === "not_required";
}

export type RequirementResult = {
  requirement: EquipmentRequirement;
  status: "ok" | "missing" | "expired";
  /** the linked instrument ids in this requirement's categories (for display) */
  matchedIds: string[];
};

export type EquipmentGateResult = {
  results: RequirementResult[];
  blocked: boolean;
  /** Arabic reasons for each unmet requirement (used in the issuance error). */
  reasons: string[];
};

/**
 * Evaluate the per-test equipment requirements against the linked instruments. Pure.
 * - `ok`      : at least one linked instrument in the category group is in-date / usable.
 * - `missing` : no linked instrument in any of the requirement's categories.
 * - `expired` : instrument(s) linked, but all that require calibration are overdue/uncalibrated.
 */
export function evaluateEquipmentGate(testKey: TestKey, linked: LinkedInstrument[]): EquipmentGateResult {
  const reqs = REQUIRED_EQUIPMENT[testKey] ?? [];
  const results: RequirementResult[] = reqs.map((requirement) => {
    const inGroup = linked.filter((l) => requirement.categories.includes(l.category));
    const matchedIds = inGroup.map((l) => l.equipment_id);
    let status: RequirementResult["status"];
    if (inGroup.length === 0) status = "missing";
    else if (inGroup.some((l) => isUsableCalibration(l.cal_status))) status = "ok";
    else status = "expired";
    return { requirement, status, matchedIds };
  });
  const reasons = results
    .filter((r) => r.status !== "ok")
    .map((r) =>
      r.status === "missing"
        ? `لم يُربط ${r.requirement.labelAr}`
        : `${r.requirement.labelAr}: المعايرة منتهية أو غير مسجّلة`,
    );
  return { results, blocked: reasons.length > 0, reasons };
}
