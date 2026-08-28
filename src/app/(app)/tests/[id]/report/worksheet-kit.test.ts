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
   * ‏`dp` **دقّةُ تبليغٍ**: تُقرِّب ما زاد وتُكمِل ما نقص.
   *
   * ‏جرّبتُ جعلها حدًّا أدنى لا سقفًا — لأنّ كشف الكيميائي طبع كلوريدًا `0.1` والقيمةُ
   * ‏المعتمدة تحته `0.15` — فأصاب العلاجُ غيرَ موضعه: عمودُ «CORRECTED STRESS (MPA)»
   * ‏في كشف CBR صار يطبع `3.3592` و`4.4444` بجانب `6.9` و`10.3`، لأن وحدة الحساب
   * ‏تُبقي أربع خاناتٍ **للمنحنى** لا للورقة. رُئي بطباعة الكشوف التسعة كلِّها.
   * ‏فالدقّةُ تُصرَّح في صفّ الكشف الذي يخالف قاعدةَ وحدته — ولا تُرفع للجميع.
   */
  it("‏يقرّب لا يقتطع، ويقبل تصريحًا أدقَّ من قاعدة الوحدة", () => {
    expect(fmtN(1.7395, 3)).toBe("1.740");
    expect(fmtN(96.65, 1)).toBe("96.7");
    expect(fmtN(0.15, 2)).toBe("0.15");
    expect(fmtN(3.3592, 1)).toBe("3.4");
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

  it("‏الصفر اللاحق يظهر كما تطلب ورقة المالك", () => {
    expect(fmtN(4, 1)).toBe("4.0");
    expect(fmtN(97, 1)).toBe("97.0");
    expect(fmtN(2.0, 2)).toBe("2.00");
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
