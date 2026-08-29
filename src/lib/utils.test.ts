import { describe, it, expect, vi, afterEach } from "vitest";
import { riyadhTodayIso, riyadhMonthKey, riyadhMonthStartIso } from "./utils";

/**
 * ‏**يومُ الرياض وشهرُه — والخادمُ يعمل بـUTC.**
 *
 * ‏هذه الحدودُ الثلاثة (اليوم · الشهر · أوّلُ الشهر) هي ما تُبنى عليه أرقامٌ يقرؤها
 * ‏المالك: «طلبات هذا الشهر»، وأعمدةُ الطلبات والتقارير الشهرية، وحدودُ الاستحقاق.
 * ‏وبين **٠٠:٠٠ و٠٣:٠٠ بالرياض** يكون يومُ UTC هو أمس — فيقع الطلبُ المسجَّل ليلًا
 * ‏في أوّل الشهر **على الشهر الماضي**، ويُعَدّ يومُ الاستحقاق قبل موعده.
 *
 * ‏وقد أُصلح نصفُ العيب في القاعدة (هجرة `0034`)، وبقي نصفُه في التطبيق ثلاثةَ
 * ‏التزامات: `new Date().getMonth()` على خادمٍ يعمل بـUTC هو شهرُ UTC.
 */

afterEach(() => vi.useRealTimers());

/** ‏لحظةٌ داخل نافذة الخطر: ٢٢:٣٠ UTC = ٠١:٣٠ من اليوم التالي بالرياض. */
function freeze(utcIso: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(utcIso));
}

describe("حدودُ اليوم والشهر بتقويم الرياض", () => {
  it("‏اليوم: ٢٢:٣٠ UTC من ٣١ يناير هو ١ فبراير بالرياض", () => {
    freeze("2026-01-31T22:30:00Z");
    expect(new Date().toISOString().slice(0, 10)).toBe("2026-01-31"); // ‏يومُ الخادم
    expect(riyadhTodayIso()).toBe("2026-02-01");                       // ‏ويومُ المختبر
  });

  it("‏وقبل النافذة لا يتغيّر شيء", () => {
    freeze("2026-01-31T18:00:00Z");
    expect(riyadhTodayIso()).toBe("2026-01-31");
  });

  it("‏أوّلُ الشهر يُشتقّ من يوم الرياض لا من ساعة الخادم", () => {
    freeze("2026-01-31T22:30:00Z");
    // ‏شهرُ UTC ما زال يناير، وشهرُ الرياض فبراير — والفرقُ شهرٌ كاملٌ في العدّ.
    expect(riyadhMonthStartIso(0)).toBe("2026-02-01");
    expect(riyadhMonthStartIso(5)).toBe("2025-09-01");
  });

  it("‏ولا ينكسر عند حدّ السنة", () => {
    freeze("2026-12-31T21:00:00Z");
    expect(riyadhTodayIso()).toBe("2027-01-01");
    expect(riyadhMonthStartIso(0)).toBe("2027-01-01");
    expect(riyadhMonthStartIso(1)).toBe("2026-12-01");
  });

  it("‏شهرُ سجلٍّ: طلبٌ سُجّل ٢٢:٠٠ من آخر الشهر يقع على الشهر التالي", () => {
    // ‏وهو ما كان `created_at.slice(0, 7)` يضعه على الشهر الماضي.
    expect("2026-01-31T22:00:00Z".slice(0, 7)).toBe("2026-01");
    expect(riyadhMonthKey("2026-01-31T22:00:00Z")).toBe("2026-02");
    expect(riyadhMonthKey("2026-02-01T05:00:00Z")).toBe("2026-02");
  });

  it("‏قيمةٌ غائبة أو فاسدة تُعيد فراغًا — ولا تُخمَّن بشهرِ اليوم", () => {
    for (const v of [null, undefined, "", "ليس تاريخًا"]) {
      expect(riyadhMonthKey(v)).toBe("");
    }
  });
});
