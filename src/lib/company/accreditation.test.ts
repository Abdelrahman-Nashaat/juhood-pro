import { describe, expect, it } from "vitest";
import {
  accreditationClaim,
  isMethodInScope,
  GAC_ISO17025_STATEMENT_EN,
  type AccreditationSettings,
  type ScopeEntry,
} from "./accreditation";

/**
 * ‏كل حالةٍ هنا بندٌ من `GAC TN 6.0` v5.1 مترجَمًا إلى جوابٍ معروف. والغرض ليس تغطية
 * ‏الأسطر بل **إثبات أن الادّعاء يُمنع حيث تمنعه الوثيقة** — لأن الخطأ في هذا الاتجاه
 * ‏(ادّعاءٌ بغير حقّ) عقوبتُه سحبُ الاعتماد، لا رسالة خطأ.
 */

const FULL: AccreditationSettings = {
  accreditation_body: "gac",
  accreditation_cert_no: "ATL 0999",
  accreditation_name: "شركة جهود برو المحدودة",
  accreditation_location: "الدمام — حي المنار",
  accreditation_valid_from: "2026-01-01",
  accreditation_valid_to: "2029-12-31",
  accreditation_symbol_url: "https://example.test/gac-symbol.png",
};

const SCOPE: ScopeEntry[] = [
  { test_key: "field_density", standard: "ASTM D1556" },
  { test_key: "proctor", standard: "ASTM D1557" },
  { test_key: "sieve", standard: "ASTM C136", valid_from: "2026-06-01", valid_to: "2026-12-31" },
];

describe("accreditationClaim — البوّابات التي تمنع", () => {
  it("بلا جهة اعتماد: لا ادّعاء", () => {
    const r = accreditationClaim({ ...FULL, accreditation_body: null }, SCOPE, ["field_density"], "2026-07-13");
    expect(r).toEqual({ ok: false, reason: "no_body" });
  });

  it("جهة غير معروفة تُرفض ولا تُمرَّر كنصّ حرّ", () => {
    // ‏قاعدة الجدول تمنع هذا عند المصدر، والدالّة لا تتّكئ عليها: مسارٌ ثانٍ للمنع.
    const r = accreditationClaim({ ...FULL, accreditation_body: "ukas" }, SCOPE, ["field_density"], "2026-07-13");
    expect(r).toEqual({ ok: false, reason: "no_body" });
  });

  it("§4.2 — بلا رقم شهادة لا يُذكر الادّعاء ولو كانت الجهة معروفة", () => {
    const r = accreditationClaim({ ...FULL, accreditation_cert_no: "   " }, SCOPE, ["field_density"], "2026-07-13");
    expect(r).toEqual({ ok: false, reason: "no_cert_no" });
  });

  it("بلا تاريخ انتهاء لا يُثبت السريان — فلا ادّعاء", () => {
    const r = accreditationClaim({ ...FULL, accreditation_valid_to: null }, SCOPE, ["field_density"], "2026-07-13");
    expect(r).toEqual({ ok: false, reason: "no_expiry" });
  });

  it("§4.2 — طالبُ اعتمادٍ لم يُمنح بعد: فحصٌ قبل بداية السريان", () => {
    const r = accreditationClaim(FULL, SCOPE, ["field_density"], "2025-11-30");
    expect(r).toEqual({ ok: false, reason: "not_yet_valid" });
  });

  it("AC 12.0 — فحصٌ بعد انتهاء الاعتماد لا يحمل علامته", () => {
    const r = accreditationClaim(FULL, SCOPE, ["field_density"], "2030-01-01");
    expect(r).toEqual({ ok: false, reason: "expired" });
  });

  it("§4.2 — وثيقةٌ لا يقع أيٌّ من عملها في النطاق: ممنوع الادّعاء", () => {
    const r = accreditationClaim(FULL, SCOPE, ["plate_load", "cbr"], "2026-07-13");
    expect(r).toEqual({ ok: false, reason: "nothing_in_scope" });
  });

  it("وثيقةٌ بلا فحوص إطلاقًا لا تحمل ادّعاءً", () => {
    const r = accreditationClaim(FULL, SCOPE, [], "2026-07-13");
    expect(r).toEqual({ ok: false, reason: "nothing_in_scope" });
  });
});

describe("accreditationClaim — ما يجوز، وبأيّ شروط", () => {
  it("فحصٌ داخل النطاق ومدّةٌ سارية: ادّعاءٌ كامل بالنصّ والرقم", () => {
    const r = accreditationClaim(FULL, SCOPE, ["field_density"], "2026-07-13");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.certNo).toBe("ATL 0999");
    expect(r.inScope).toEqual(["field_density"]);
    expect(r.outOfScope).toEqual([]);
    expect(r.statementEn).toBe(GAC_ISO17025_STATEMENT_EN);
    // §4.2 — ‏من استعمل النصّ لزمه توفير منفذٍ إلى البيان المشترك.
    expect(r.communiqueUrl).toMatch(/^https:\/\//);
  });

  it("§4.2 — اختلاطُ معتمَدٍ بغير معتمَد يجوز، بشرط تمييز غير المعتمَد", () => {
    const r = accreditationClaim(FULL, SCOPE, ["field_density", "plate_load", "proctor"], "2026-07-13");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.inScope.sort()).toEqual(["field_density", "proctor"]);
    // ‏هذه القائمة هي التي **تُلزم** الوثيقة بطباعة تمييزٍ صريح. فراغُها هنا يعني وثيقةً
    // ‏تُطبع بعلامة اعتماد على فحصٍ خارجه — وهو عين ما تمنعه الوثيقة.
    expect(r.outOfScope).toEqual(["plate_load"]);
  });

  it("مفتاحٌ مكرَّر لا يُضاعف في القائمتين", () => {
    const r = accreditationClaim(FULL, SCOPE, ["field_density", "field_density", "cbr", "cbr"], "2026-07-13");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.inScope).toEqual(["field_density"]);
    expect(r.outOfScope).toEqual(["cbr"]);
  });

  it("الرمز غير مرفوع: يُذكر الاعتماد نصًّا ورقمًا، ولا يُخترع رمز", () => {
    // ‏§4.2 يوجب استعمال الرمز **الذي تزوّده الجهة**. فغيابُه يُسقط الصورة لا الادّعاء،
    // ‏ولا يُرسَم عندنا بديلٌ مهما بلغت مطابقته.
    const r = accreditationClaim({ ...FULL, accreditation_symbol_url: null }, SCOPE, ["field_density"], "2026-07-13");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.symbolUrl).toBeNull();
    expect(r.certNo).toBe("ATL 0999");
  });

  it("المركز السعودي: يُذكر بجهته ورقمه، وبلا نصّ GAC المنصوص عليه", () => {
    // ‏نصّ `TN 6.0` وثيقة GAC. نسبتُه إلى جهةٍ لم أقرأ سياستها اختلاقٌ بالقياس.
    const r = accreditationClaim({ ...FULL, accreditation_body: "sac" }, SCOPE, ["proctor"], "2026-07-13");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.bodyLabelAr).toContain("السعودي");
    expect(r.statementEn).toBeNull();
    expect(r.statementAr).toBeNull();
    expect(r.communiqueUrl).toBeNull();
  });
});

describe("isMethodInScope — الحكم عند تاريخ الفحص لا عند اليوم", () => {
  it("الصفّ الغائب خارج النطاق دائمًا", () => {
    expect(isMethodInScope(SCOPE, "chemical", "2026-07-13")).toBe(false);
  });

  it("مدّةُ الطريقة تُحترم داخل مدّة الشهادة", () => {
    // sieve ‏سارية 2026-06-01 → 2026-12-31 داخل شهادةٍ أوسع منها.
    expect(isMethodInScope(SCOPE, "sieve", "2026-07-13")).toBe(true);
    expect(isMethodInScope(SCOPE, "sieve", "2026-05-31")).toBe(false);
    expect(isMethodInScope(SCOPE, "sieve", "2027-01-01")).toBe(false);
  });

  it("طريقةٌ خرجت من النطاق لاحقًا تبقى معتمدةً لفحصٍ أُجري قبل خروجها", () => {
    // ‏هذا هو الفرق بين الحكم عند تاريخ الفحص والحكم عند اليوم — ولو حُكم باليوم
    // ‏لفقدت شهاداتٌ صحيحة صفتَها بأثرٍ رجعيّ.
    const r = accreditationClaim(FULL, SCOPE, ["sieve"], "2026-08-01");
    expect(r.ok).toBe(true);
    const later = accreditationClaim(FULL, SCOPE, ["sieve"], "2027-03-01");
    expect(later.ok).toBe(false);
  });

  it("طابعٌ زمنيّ كامل يُقارَن بيومه لا بمنطقته", () => {
    // ‏قيمةٌ من قاعدة البيانات قد تصل `2026-12-31T21:00:00Z`؛ تحويلها بـ`new Date` في
    // ‏منطقةٍ متقدّمة يقلبها إلى اليوم التالي فيسقط ادّعاءٌ صحيح.
    expect(isMethodInScope(SCOPE, "sieve", "2026-12-31T23:30:00+03:00")).toBe(true);
  });
});
