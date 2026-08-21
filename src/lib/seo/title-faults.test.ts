import { describe, expect, it } from "vitest";
import { relatedPaths, titleFaults } from "./title-faults.mts";

const ROOT = "جهود برو | Juhood Pro — مختبر اختبار التربة ومواد البناء";

describe("titleFaults — تدقيقُ عناوين الصفحات", () => {
  it("عنوانٌ فارغ مخالفة", () => {
    expect(titleFaults([{ path: "/x", title: "" }], ROOT)).toEqual(["/x — بلا عنوان إطلاقًا"]);
  });

  it("وراثةُ عنوان الجذر مخالفة — وهي الإخفاق الصامت لـgenerateMetadata", () => {
    expect(titleFaults([{ path: "/tests/1", title: ROOT }], ROOT))
      .toEqual(["/tests/1 — يرث عنوان الجذر"]);
  });

  /*
   * ‏الحالة التي بُني الفحص لها: `/boreholes/{id}` و`/boreholes/{id}/log` كانا يحملان
   * ‏النصّ نفسه حرفيًّا. تضييقُ الشرط إلى المتقاربين يجب ألّا يُفلتها.
   */
  it("صفحتان متقاربتان بعنوان واحد ⇒ مخالفة", () => {
    const f = titleFaults([
      { path: "/boreholes/b1", title: "سجلّ الجسّة | جهود برو" },
      { path: "/boreholes/b1/log", title: "سجلّ الجسّة | جهود برو" },
    ], ROOT);
    expect(f).toHaveLength(1);
    expect(f[0]).toContain("/boreholes/b1/log");
  });

  /*
   * ‏والحالة التي يجب ألّا تُشعل الفحص: اختباران من النوع نفسه على العيّنة نفسها عملٌ
   * ‏مختبريّ عاديّ. إشارةٌ تكذب مرّةً تُطفأ للأبد.
   */
  it("سجلّان مختلفان يتشابه عنوانهما بحقّ ⇒ لا مخالفة", () => {
    expect(titleFaults([
      { path: "/tests/aaa", title: "اختبار · محتوى الرطوبة · S-1 | جهود برو" },
      { path: "/tests/bbb", title: "اختبار · محتوى الرطوبة · S-1 | جهود برو" },
    ], ROOT)).toEqual([]);
  });

  it("المسار الواحد يُزار مرّتين فلا يُعدّ تكرارًا", () => {
    expect(titleFaults([
      { path: "/tests/aaa", title: "اختبار | جهود برو" },
      { path: "/tests/aaa", title: "اختبار | جهود برو" },
    ], ROOT)).toEqual([]);
  });

  it("عناوين متمايزة على مسارات متقاربة ⇒ لا مخالفة", () => {
    expect(titleFaults([
      { path: "/boreholes/b1", title: "جسّة · BH-01 | جهود برو" },
      { path: "/boreholes/b1/log", title: "سجلّ الجسّة · BH-01 | جهود برو" },
    ], ROOT)).toEqual([]);
  });

  it("المخالفات لا تتكرّر في المخرَج", () => {
    const f = titleFaults([
      { path: "/a", title: ROOT }, { path: "/a", title: ROOT },
    ], ROOT);
    expect(f).toEqual(["/a — يرث عنوان الجذر"]);
  });
});

describe("relatedPaths — صفحتان عن السجلّ نفسه", () => {
  it.each([
    ["/reports/r1", "/reports/r1/edit", true],
    ["/tests/t1", "/tests/t1/report", true],
    ["/finance/invoices/i1", "/finance/invoices/i1/print", true],
    ["/tests/aaa", "/tests/bbb", false],
    ["/reports/r1", "/reports/r10", false],   // ‏بادئةُ نصٍّ ليست بادئةَ مسار
    ["/tests/t1", "/tests/t1", false],        // ‏المسار نفسه ليس «متقاربًا» مع ذاته
  ])("%s ↔ %s ⇒ %s", (a, b, want) => {
    expect(relatedPaths(a as string, b as string)).toBe(want);
  });
});
