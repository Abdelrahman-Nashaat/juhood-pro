import { describe, it, expect } from "vitest";
import { silentBlocks, orphanHeadings, pruneSilent } from "./silent-blocks";
import { buildReportSkeleton } from "./study";
import { newBlock, EMPTY_DOC, type Block, type ReportContent } from "./blocks";
import type { ReportType } from "@/lib/types";

const c = (blocks: Block[]): ReportContent => ({ blocks });
const TID = "11111111-2222-4333-8444-555555555555";
const TID2 = "22222222-3333-4444-8555-666666666666";
const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "نصّ" }] }] };

describe("الكتل التي تُطبع فراغًا", () => {
  /**
   * ‏الحالة المقيسة: دراسةٌ مبذورة بلا اختباراتٍ مرتبطة — وهي ما فُتح على بيئة الاختبار
   * ‏(‏JPR-RPT-2026-00019) فقِيست كتلُه: ستٌّ بارتفاع صفر وثلاثةُ عناوينَ بلا قسم.
   */
  it("الدراسة المبذورة بلا اختبارات: تُكشف كتلُها الصامتة وعناوينُها اليتيمة", () => {
    const content = buildReportSkeleton("soil_study", []);
    const silent = silentBlocks(content);
    const orphans = orphanHeadings(content);
    expect(silent.length, silent.map((s) => s.type).join(",")).toBeGreaterThanOrEqual(5);
    expect(orphans.length).toBeGreaterThanOrEqual(2);
    expect(pruneSilent(content).removedAr.length).toBeGreaterThanOrEqual(7);
  });

  it("الدراسة المبذورة **باختبار** لا تُبلّغ عن كتل الاختبار — تلك تُطبع", () => {
    const content = buildReportSkeleton("soil_study", [{ id: TID, test_key: "proctor" }]);
    const types = silentBlocks(content).map((s) => s.type);
    expect(types).not.toContain("test_results");
    expect(types).not.toContain("test_chart");
    expect(types).not.toContain("method_equation");
    expect(types).not.toContain("references"); // ‏ترسم تلقائيًّا من الفحص المرتبط
  });

  it("وثيقةٌ كاملةٌ لا تُبلّغ عن شيء — ولا يمنع الاعتماد", () => {
    const content = c([
      newBlock("heading", { level: 2, textAr: "النتائج" }) as Block,
      newBlock("test_results", { test_id: TID }) as Block,
      newBlock("conclusion", { doc, passed: true }) as Block,
      newBlock("signatures") as Block,
      newBlock("qr_serial") as Block,
    ]);
    expect(silentBlocks(content)).toEqual([]);
    expect(orphanHeadings(content)).toEqual([]);
    expect(pruneSilent(content).removedAr).toEqual([]);
    expect(pruneSilent(content).blocks).toHaveLength(content.blocks.length);
  });

  it("كلُّ نوعٍ فارغ يُكشف بسببه — ولا يُكشف نوعٌ يُطبع دائمًا", () => {
    const content = c([
      newBlock("richtext", { doc: EMPTY_DOC }) as Block,
      newBlock("image", { path: "", widthPct: 100 }) as Block,
      newBlock("manual_data_table", { headers: ["أ", "ب"], rows: [["", ""]] }) as Block,
      newBlock("custom_chart", { chartType: "bar", categories: [], series: [] }) as Block,
      newBlock("borehole_log", { strata: [], waterTableM: null }) as Block,
      newBlock("bearing_foundation", { doc: EMPTY_DOC }) as Block,
      newBlock("equipment_used", { test_ids: [] }) as Block,
      newBlock("special_soils", { test_ids: [] }) as Block,
      newBlock("summary_table", { test_ids: [] }) as Block,
      // ‏هذه تُطبع دائمًا:
      newBlock("page_break") as Block,
      newBlock("signatures") as Block,
      newBlock("qr_serial") as Block,
      newBlock("cover") as Block,
    ]);
    const types = silentBlocks(content).map((s) => s.type).sort();
    expect(types).toEqual([
      "bearing_foundation", "borehole_log", "custom_chart", "equipment_used",
      "image", "manual_data_table", "richtext", "special_soils", "summary_table",
    ]);
    for (const s of silentBlocks(content)) expect(s.whyAr.trim().length).toBeGreaterThan(5);
  });

  it("جدولٌ يدويّ فيه خليّةٌ واحدة مملوءة يُطبع — فلا يُبلَّغ عنه", () => {
    const filled = c([newBlock("manual_data_table", { headers: ["أ"], rows: [["١٢"]] }) as Block]);
    expect(silentBlocks(filled)).toEqual([]);
  });

  it("العنوانُ اليتيم: عنوانٌ يليه صامتٌ ثم عنوانٌ آخر ⇒ يُكشف الأوّل وحده", () => {
    const content = c([
      newBlock("heading", { level: 2, textAr: "قسمٌ فارغ" }) as Block,
      newBlock("richtext", { doc: EMPTY_DOC }) as Block,
      newBlock("heading", { level: 2, textAr: "قسمٌ ممتلئ" }) as Block,
      newBlock("richtext", { doc }) as Block,
    ]);
    const o = orphanHeadings(content);
    expect(o.map((x) => x.textAr)).toEqual(["قسمٌ فارغ"]);
  });

  it("فاصلُ الصفحة وحده لا يُنقذ عنوانًا من اليُتم", () => {
    const content = c([
      newBlock("heading", { level: 2, textAr: "قسم" }) as Block,
      newBlock("page_break") as Block,
    ]);
    expect(orphanHeadings(content).length).toBe(1);
  });

  it("آخرُ عنوانٍ في الوثيقة بلا شيء بعده يُعدّ يتيمًا", () => {
    const content = c([
      newBlock("richtext", { doc }) as Block,
      newBlock("heading", { level: 2, textAr: "خاتمة" }) as Block,
    ]);
    expect(orphanHeadings(content).map((x) => x.textAr)).toEqual(["خاتمة"]);
  });
  /*
   * ‏**الحالة التي كادت تُشحن:** القالبُ المبذور نفسُه كان يُرفض عند الاعتماد. فأوّلُ
   * ‏اعتمادٍ يجرّبه المالك يُقابَل بقائمة رفض. الآن يمرّ، وتُحذف الكتلُ الفارغة
   * ‏وتُسمّى — والمطبوعُ لا يتغيّر حرفًا لأنّها كانت تخرج فراغًا.
   */
  it("القالبُ المبذور يمرّ الاعتماد — ولا يبقى فيه صامتٌ ولا عنوانٌ يتيم", () => {
    const cases: { type: ReportType; tests: { id: string; test_key: string }[] }[] = [
      { type: "soil_study", tests: [] },
      { type: "single_test", tests: [{ id: TID, test_key: "cbr" }] },
      { type: "soil_study", tests: [{ id: TID, test_key: "proctor" }] },
    ];
    for (const { type, tests } of cases) {
      const content = buildReportSkeleton(type, tests);
      const after = { blocks: pruneSilent(content).blocks };
      expect(silentBlocks(after), `${type}: بقي صامت`).toEqual([]);
      expect(orphanHeadings(after), `${type}: بقي عنوانٌ يتيم`).toEqual([]);
      // ‏ولا يُحذف ما يُطبع: التواقيع والرمز والنتائج تبقى.
      const kinds = after.blocks.map((b) => b.type);
      expect(kinds).toContain("signatures");
      expect(kinds).toContain("qr_serial");
    }
  });

  it("التشذيب لا يمسّ كتلةً تُطبع", () => {
    const content = c([
      newBlock("heading", { level: 2, textAr: "النتائج" }) as Block,
      newBlock("test_results", { test_id: TID }) as Block,
      newBlock("richtext", { doc: EMPTY_DOC }) as Block,
      newBlock("signatures") as Block,
    ]);
    const r = pruneSilent(content);
    expect(r.blocks.map((b) => b.type)).toEqual(["heading", "test_results", "signatures"]);
    expect(r.removedAr).toHaveLength(1);
  });
  /*
   * ‏عنوانٌ أعلى تحته عناوينُ فرعية مملوءة **ليس يتيمًا** — وكان يُعدّ كذلك، ثمّ
   * ‏يُحذف عند الاعتماد. القالبُ المبذور لا يضع عنوانين متجاورين فلم تظهر الحالة
   * ‏في أيٍّ من فحوصه؛ تظهر في أوّل دراسةٍ يبنيها المهندس بأقسامٍ فرعية.
   */
  it("عنوانٌ من المستوى ٢ تحته عناوينُ ٣ ممتلئة لا يُعدّ يتيمًا ولا يُحذف", () => {
    const content = c([
      newBlock("heading", { level: 2, textAr: "النتائج" }) as Block,
      newBlock("heading", { level: 3, textAr: "الكثافة الحقلية" }) as Block,
      newBlock("test_results", { test_id: TID }) as Block,
      newBlock("heading", { level: 3, textAr: "بروكتور" }) as Block,
      newBlock("test_results", { test_id: TID2 }) as Block,
    ]);
    expect(orphanHeadings(content)).toEqual([]);
    expect(pruneSilent(content).blocks).toHaveLength(5);
  });

  it("وعنوانٌ من المستوى ٢ كلُّ فروعه فارغة يبقى يتيمًا — هو وفروعُه", () => {
    const content = c([
      newBlock("heading", { level: 2, textAr: "قسمٌ فارغ" }) as Block,
      newBlock("heading", { level: 3, textAr: "فرعٌ فارغ" }) as Block,
      newBlock("richtext", { doc: EMPTY_DOC }) as Block,
    ]);
    expect(orphanHeadings(content).map((o) => o.textAr).sort()).toEqual(["فرعٌ فارغ", "قسمٌ فارغ"]);
    expect(pruneSilent(content).blocks).toEqual([]);
  });
});
