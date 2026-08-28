import { describe, expect, it } from "vitest";
import { dpFromLabel, fmtN } from "./worksheet-kit";

/**
 * ‏الصفرُ العشريّ في كشف المختبر **معلومة**: «1.8» تقول قيست لخانةٍ واحدة، و«1.80»
 * ‏تقول خانتين. وكنّا نطبع `String(97.0)` فيسقط الصفر وتسقط معه دقّة القياس — وهو
 * ‏أظهرُ ما بقي في ورقتنا يقول «مخرَجُ برنامج» لا «كشفُ مختبر».
 * ‏القيم المرجعية أدناه مقروءةٌ من ورقة الكحيلي الصادرة فعلًا (`_spec_source/real_reports`).
 */
describe("fmtN — ‏الخانات العشرية", () => {
  it("‏يُظهر الصفر العشريّ الذي يحذفه String()", () => {
    expect(String(97.0)).toBe("97");
    expect(fmtN(97.0, 1)).toBe("97.0");
    expect(fmtN(1.8, 2)).toBe("1.80");
    expect(fmtN(4, 1)).toBe("4.0");
  });

  it("‏لا يخترع رقمًا: القيمة نفسها بخاناتٍ أكثر لا قيمةٌ أخرى", () => {
    expect(Number(fmtN(1.8, 3))).toBe(1.8);
    expect(Number(fmtN(96.6, 1))).toBe(96.6);
  });

  /*
   * ‏كان هنا `fmtN(1.7395, 3) === "1.740"` — أي أنّ `dp` **سقفٌ يقرّب**. وهي القاعدة
   * ‏نفسها التي طبعت كلوريدًا `0.1` بينما القيمة `0.15`. وقياسٌ على وحدات الحساب
   * ‏التسع بيّن أنّ كلَّ حقلٍ **مُبلَّغ** يخرج مقرَّبًا من وحدته أصلًا (`33.3` لا
   * ‏`33.333…`)، والقيمُ الطويلة الوحيدة مسمّاةٌ `…_unrounded`. فالتقريب في العرض
   * ‏لا يُصلح شيئًا، ويُخفي رقمًا قِيس.
   */
  it("‏لا يُقرّب ما قاسته الوحدة — التقريب مسؤولية الحساب لا العرض", () => {
    expect(fmtN(1.7395, 3)).toBe("1.7395");
    expect(fmtN(96.65, 1)).toBe("96.65");
  });

  it("‏يمرّر غير الرقميّ كما هو — «B-1» رقمُ علبة لا كمّية", () => {
    expect(fmtN("B-1", 2)).toBe("B-1");
    expect(fmtN("3rd", 1)).toBe("3rd");
  });

  it("‏الحقل الفارغ يبقى شرطة — لا يصير 0.00", () => {
    expect(fmtN(null, 2)).toBe("—");
    expect(fmtN(undefined, 2)).toBe("—");
    expect(fmtN("", 2)).toBe("—");
    expect(fmtN(Number.NaN, 2)).toBe("NaN");
  });

  it("‏بلا dp يبقى السلوك القديم", () => {
    expect(fmtN(97.0)).toBe("97");
    expect(fmtN(1.739)).toBe("1.739");
  });

  /*
   * ‏**انحدار مقيس بالعين.** كشف `JPR-S-2026-00001` طبع «WATER-SOLUBLE CHLORIDE (%)
   * ‏= 0.1» بينما جدولُ النتائج المعتمدة تحته يقول **0.15٪** — رقمان للكمّية نفسها
   * ‏على الصفحة نفسها، لأن قاعدة `(%)` تعطي خانةً واحدة **سقفًا**.
   *
   * ‏وفي الكبريتات الأثر أخطر: عتبات فئة التعرّض 0.10 / 0.20 / 2.00 بخانتين.
   */
  it("‏dp حدٌّ أدنى لا سقف: لا تُحذف خانةٌ قاسها الحساب", () => {
    expect(fmtN(0.15, 1)).toBe("0.15");     // ‏كان «0.1»
    expect(fmtN(0.155, 1)).toBe("0.155");
    expect(fmtN(2.0, 1)).toBe("2.0");
    expect(fmtN(1.739, 1)).toBe("1.739");
    // ‏وما لم يُقَس يظهر بالصفر اللاحق كما تطلب ورقة المالك:
    expect(fmtN(4, 1)).toBe("4.0");
    expect(fmtN(97, 1)).toBe("97.0");
  });

  it("‏أثرُ الفاصلة العائمة ليس قياسًا — يُهمَل ويُترك الحكم للتسمية", () => {
    expect(fmtN(0.1 + 0.2, 1)).toBe("0.3");
    expect(fmtN(0.30000000000000004, 2)).toBe("0.30");
  });
});

describe("dpFromLabel — ‏الاستنتاج من وحدة التسمية", () => {
  it.each([
    ["FILL DRY DENSITY (GM/CM3)", 3],
    ["SAND BULK DENSITY (GM/CM3)", 3],
    ["TEST HOLE VOLUME (CM3)", 1],
    ["WATER CONTENT (%)", 1],
    ["PERCENT COMPACTION (%)", 1],
    ["CAN WEIGHT (GM)", 1],
    ["SETTLEMENT (MM)", 2],
    ["LOAD (KN)", 1],
  ])("‏%s ⇐ %i خانة", (label, dp) => {
    expect(dpFromLabel(label)).toBe(dp);
  });

  it("‏(GM/CM3) تسبق (CM3): الترتيب في الدالّة ليس اعتباطيًّا", () => {
    // ‏لو فُحصت (CM3) أولًا لالتقطت الكثافة بخانةٍ واحدة بدل ثلاث.
    expect(dpFromLabel("WET DENSITY (GM/CM3)")).toBe(3);
    expect(dpFromLabel("MOLD VOLUME (CM3)")).toBe(1);
  });

  it("‏تسميةٌ بلا وحدة لا يُفرَض عليها تنسيق", () => {
    expect(dpFromLabel("TEST NO.")).toBeUndefined();
    expect(dpFromLabel("CAN NO.")).toBeUndefined();
    expect(dpFromLabel("MATERIAL")).toBeUndefined();
    expect(dpFromLabel("NO. OF BLOWS")).toBeUndefined();
  });

  it("‏القيم المرجعية من ورقة الكحيلي تخرج كما طُبعت عليها", () => {
    expect(fmtN(4, dpFromLabel("WATER CONTENT (%)"))).toBe("4.0");
    expect(fmtN(1.739, dpFromLabel("FILL WET DENSITY (GM/CM3)"))).toBe("1.739");
    expect(fmtN(1210.8, dpFromLabel("TEST HOLE VOLUME (CM3)"))).toBe("1210.8");
    expect(fmtN(97, dpFromLabel("PERCENT COMPACTION (%)"))).toBe("97.0");
  });
});
