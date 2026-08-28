import { describe, it, expect } from "vitest";
import {
  BlockSchema, ReportContentSchema, newBlock, blockClass, blockTestIds, BLOCK_DEFS,
  COMPUTED_BLOCK_TYPES,
} from "./blocks";
import { makeTestResolver, resolveTest, selectFields, certifiedHeadline } from "./resolve";
import { sanitizeReportHtml } from "./html-sanitize";

const TEST_UUID = "11111111-1111-4111-8111-111111111111";
const OTHER_UUID = "22222222-2222-4222-8222-222222222222";

describe("report block schema", () => {
  it("newBlock builds valid narrative + computed blocks", () => {
    expect(newBlock("heading", { textAr: "مقدمة" }).type).toBe("heading");
    expect(newBlock("richtext").type).toBe("richtext");
    const tr = newBlock("test_results", { test_id: TEST_UUID });
    expect(tr).toMatchObject({ type: "test_results", test_id: TEST_UUID, layout: "table", fields: "all" });
  });

  it("rejects a computed block created without a test_id", () => {
    expect(() => newBlock("test_results")).toThrow();
  });

  it("rejects an unknown block type and a malformed block", () => {
    expect(BlockSchema.safeParse({ id: "x", type: "nope" }).success).toBe(false);
    expect(BlockSchema.safeParse({ id: "x", type: "image", path: 7 }).success).toBe(false);
  });

  /*
   * ‏كلُّ زرٍّ في لوحة الكتل يُنشئ كتلته فعلًا.
   *
   * ‏كان هنا اختبارٌ يُثبِّت العكس: «كتلةُ صورةٍ بلا مسار تُرفَض». وكان صحيحًا في
   * ‏الشكل، وقاتلًا في الاستعمال — لأن القيمة الافتراضية للمسار سلسلةٌ فارغة، فكلُّ
   * ‏ضغطةٍ على «صورة» ترمي وتُسقط صفحة التحرير كلَّها. والاختبارُ الذي كان يجاوره
   * ‏يفحص أن لكلّ زرٍّ **نوعًا في المخطّط** — لا أن ضغطَه يعمل. فبقي الطلب الحرفيّ
   * ‏«اقدر اضيف صور» معطَّلًا وكلُّ اختباراتنا خضراء.
   */
  it("كلّ زرٍّ في لوحة الكتل يُنشئ كتلته — لا يرمي", () => {
    const boundToTest = new Set(["test_results", "test_chart", "classification", "method_equation"]);
    for (const def of BLOCK_DEFS) {
      const init = boundToTest.has(def.type) ? { test_id: TEST_UUID } : {};
      expect(() => newBlock(def.type, init), `الزرّ «${def.labelAr}» يرمي`).not.toThrow();
    }
  });

  it("ReportContentSchema parses an ordered blocks array and defaults empty", () => {
    const parsed = ReportContentSchema.parse({ blocks: [newBlock("heading"), newBlock("page_break")] });
    expect(parsed.blocks).toHaveLength(2);
    expect(ReportContentSchema.parse({}).blocks).toEqual([]);
  });

  it("blockClass + blockTestIds classify correctly", () => {
    expect(blockClass("test_results")).toBe("computed");
    expect(blockClass("richtext")).toBe("narrative");
    expect(blockTestIds(newBlock("test_results", { test_id: TEST_UUID }))).toEqual([TEST_UUID]);
    expect(blockTestIds(newBlock("summary_table", { test_ids: [TEST_UUID] }))).toEqual([TEST_UUID]);
    expect(blockTestIds(newBlock("heading"))).toEqual([]);
  });

  it("every palette def has a schema member and consistent class", () => {
    for (const def of BLOCK_DEFS) {
      expect(def.klass).toBe(blockClass(def.type));
    }
    // every computed type is represented in the palette
    for (const t of COMPUTED_BLOCK_TYPES) {
      expect(BLOCK_DEFS.some((d) => d.type === t)).toBe(true);
    }
  });
});

describe("recompute resolver (integrity core)", () => {
  // ASTM D2216 known answer (mirrors moisture.golden): w = 33.3% (Method B)
  const moistureSrc = {
    id: TEST_UUID, test_key: "moisture",
    raw_inputs: { method: "B", determinations: [{ m_c: 50, m_cws: 250, m_cs: 200 }] },
  };

  it("resolveTest recomputes from raw_inputs (w = 33.3%)", () => {
    const r = resolveTest(moistureSrc);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.result.fields.find((f) => f.key === "w")?.value).toBe(33.3);
  });

  it("makeTestResolver memoizes and flags a missing/removed source", () => {
    const resolve = makeTestResolver([moistureSrc]);
    expect(resolve(TEST_UUID).ok).toBe(true);
    const missing = resolve(OTHER_UUID);
    expect(missing.ok).toBe(false);
  });

  it("selectFields honours 'all' vs an explicit key list", () => {
    const r = resolveTest(moistureSrc);
    if (!r.ok) throw new Error("expected ok");
    expect(selectFields(r.result, "all").length).toBe(r.result.fields.length);
    expect(selectFields(r.result, ["w"]).map((f) => f.key)).toEqual(["w"]);
  });

  it("certifiedHeadline returns only Tier-A certified fields", () => {
    const r = resolveTest(moistureSrc);
    if (!r.ok) throw new Error("expected ok");
    const head = certifiedHeadline(r.result);
    expect(head.length).toBeGreaterThan(0);
    for (const f of head) { expect(f.trust).toBe("A"); expect(f.certified).toBe(true); }
  });
});

describe("HTML sanitize allowlist (XSS hardening, decision K)", () => {
  it("strips a javascript: href but keeps the link text + safe formatting", () => {
    const out = sanitizeReportHtml('<p><a href="javascript:alert(1)">اضغط</a> <strong>آمن</strong></p>');
    expect(out.toLowerCase()).not.toContain("javascript:");
    expect(out).toContain("اضغط");
    expect(out).toContain("<strong>آمن</strong>");
  });

  it("removes <script> entirely", () => {
    const out = sanitizeReportHtml('<p>ok</p><script>alert(1)</script>');
    expect(out.toLowerCase()).not.toContain("<script");
    expect(out).toContain("ok");
  });

  it("drops event-handler attributes and disallowed tags (img/onerror, onclick)", () => {
    const out = sanitizeReportHtml('<img src=x onerror="alert(1)"><p onclick="x()">hi</p>');
    expect(out.toLowerCase()).not.toContain("onerror");
    expect(out.toLowerCase()).not.toContain("onclick");
    expect(out.toLowerCase()).not.toContain("<img");
    expect(out).toContain("hi");
  });

  it("keeps allowed formatting (bold, headings, lists, tables)", () => {
    const out = sanitizeReportHtml("<h2>ت</h2><ul><li>أ</li></ul><table><tbody><tr><td>خ</td></tr></tbody></table>");
    expect(out).toContain("<h2>");
    expect(out).toContain("<li>");
    expect(out).toContain("<td>");
  });
});
