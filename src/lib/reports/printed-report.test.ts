import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReportDocument, type ReportModel } from "@/app/(app)/reports/[id]/report-document";
import { reportToHtml, type ExportModel } from "./report-html";
import { STAMP_ALT_AR } from "@/lib/company/stamp";
import type { Report, ReportStatus } from "@/lib/types";
import { runTestCalc } from "@/lib/tests/run";
import { FORMULA_CASES } from "@/lib/tests/xlsx-formulas.cases";

/**
 * ‏السطحان اللذان كانا بلا تغطية.
 *
 * ‏فحص التصيير السابق (`company/stamp-render.test.ts`) يقود **الشهادة** وحدها. أمّا التقرير
 * ‏المطبوع وتصدير DOCX فسقطا وقتها لأن سلسلة استيرادهما تمرّ بـ`server-only`، فاكتفيتُ
 * ‏بمطابقة نصّية على التذييل — **وهي تمرّ سواءٌ وُصِّل السلك أم لم يُوصَّل**. وهذا بعينه
 * ‏العطب الذي كُتب فحص الشهادة لمنعه. `vitest.config.ts` صار يستبدل `server-only` ببديل
 * ‏فارغ (حارسٌ يخصّ مُجمِّع Next لا vitest)، فعاد السطحان قابلَين للقيادة حقيقةً.
 *
 * ‏ولا يوجد على الإنتاج تقرير معتمد حتى الآن، فهذان الفحصان هما الدليل الوحيد على المسار.
 */

const STAMP = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
const hasStamp = (html: string) => html.includes(`alt="${STAMP_ALT_AR}"`);

const COMPANY = {
  name_ar: "شركة جهود برو المحدودة",
  slogan_ar: "جودة نختبرها.. وثقة نبني عليها",
  report_footer_ar: "فحص تربة ومواد بناء",
  phone: "00966 0511451505",
};

/**
 * ‏`reports` صفٌّ مولَّد من مخطّط القاعدة بعشرات الأعمدة، والوثيقتان تقرآن منه سبعة حقول
 * ‏فقط (عُدَّت بالبحث). فالتحويل هنا مقصود ومحصور في مصنع واحد — لا يخفي عطلًا لأن أي حقل
 * ‏جديد تقرأه الوثيقة سيصل `undefined` فيظهر أثره في الناتج.
 */
const reportRow = (status: ReportStatus): Report =>
  ({
    id: "00000000-0000-4000-8000-000000000001",
    serial: "JPR-R-2026-00007",
    title: "تقرير فحص كثافة حقلية",
    report_type: "single_test",
    status,
    version: 1,
    created_at: "2026-07-13T06:00:00.000Z",
    approved_at: status === "approved" ? "2026-07-14T06:00:00.000Z" : null,
  }) as unknown as Report;

const CONTENT = {
  blocks: [
    { id: "b1", type: "heading" as const, level: 2 as const, textAr: "النتائج", textEn: null },
    { id: "b2", type: "signatures" as const },
  ],
};

function docModel(status: ReportStatus, stampUrl: string | null): ReportModel {
  return {
    report: reportRow(status),
    content: CONTENT,
    company: { ...COMPANY, stamp_url: stampUrl },
    clientName: "مؤسسة الكحيلي",
    projectName: "مشروع الدمام",
    requestSerial: "JPR-REQ-2026-00012",
    actors: {
      performed: { full_name: "فني المختبر", role: "technician" },
      reviewed: { full_name: "م. حمزة أبو تركي", role: "engineer" },
      approved: status === "approved" ? { full_name: "م. حمزة أبو تركي", role: "manager" } : null,
    },
    resolveTest: () => ({ ok: false, error: "غير مرتبط" }),
    testMeta: new Map(),
    equipmentByTest: new Map(),
    signedUrls: new Map(),
    cert: null,
  } as ReportModel;
}

function exportModel(status: ReportStatus, stampUrl: string | null): ExportModel {
  return {
    report: reportRow(status),
    content: CONTENT,
    company: { ...COMPANY, stamp_url: stampUrl },
    clientName: "مؤسسة الكحيلي",
    projectName: "مشروع الدمام",
    requestSerial: "JPR-REQ-2026-00012",
    actors: { performed: "فني المختبر", reviewed: "م. حمزة أبو تركي", approved: status === "approved" ? "م. حمزة أبو تركي" : null },
    resolveTest: () => ({ ok: false, error: "غير مرتبط" }),
    testMeta: new Map(),
    equipmentByTest: new Map(),
    imageDataUris: new Map(),
    cert: null,
  } as ExportModel;
}

/*
 * ‏**كتلةُ «الأكواد المرجعية» على السطحين معًا.**
 *
 * ‏السطحان يرسمانها بيدين مختلفتين (React للشاشة/الطباعة، وHTML لتصدير Word)، ومصدرُ
 * ‏المحتوى واحد (`autoReferences`). وهذا بالضبط شكلُ عطب سجلّ المخطّطات: خريطةٌ
 * ‏مكتوبةٌ مرّتين تتباعد فتخرج إحدى القناتين ناقصةً بلا رسالة. ولم يكن في قوالب هذا
 * ‏الملفّ كتلةُ مراجع أصلًا، فمسارُ Word لم يُنفَّذ في أيّ اختبار.
 */
const TEST_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const REF_CONTENT = {
  blocks: [
    { id: "r1", type: "test_results" as const, test_id: TEST_ID, fields: "all" as const, layout: "table" as const, showPassFail: true },
    { id: "r2", type: "references" as const, items: [] },
  ],
};
const REF_META = new Map([[TEST_ID, { test_key: "proctor", standard: "ASTM D698 (A)", sample_code: "JPR-S-1" }]]);

describe("الأكواد المرجعية — الشاشة وWord يقولان الشيء نفسه", () => {
  const screen = () =>
    renderToStaticMarkup(createElement(ReportDocument, {
      model: { ...docModel("approved", null), content: REF_CONTENT, testMeta: REF_META } as ReportModel,
    }));
  const word = () =>
    reportToHtml({ ...exportModel("approved", null), content: REF_CONTENT, testMeta: REF_META } as unknown as ExportModel).body;

  it("‏كلاهما يطبع المعيار **ووصفَه** — لا رمزًا عاريًا", () => {
    for (const [name, html] of [["الشاشة", screen()], ["Word", word()]] as const) {
      expect(html, `${name}: لا يذكر ASTM D698`).toContain("ASTM D698");
      expect(html, `${name}: لا وصفَ للمعيار`).toContain("طاقة الدمك القياسية");
      expect(html, `${name}: لا دورَ للمرجع`).toContain("طريقة الفحص");
    }
  });

  it("‏ولا يُطبع المعيار نفسه سطرين — وهو ما كان يحدث لبروكتور ثلاث مرّات", () => {
    for (const [name, html] of [["الشاشة", screen()], ["Word", word()]] as const) {
      // ‏«ASTM D698» تظهر مرّةً في سطرها ومرّةً داخل «ASTM D698 / D1557»؟ لا:
      // ‏السجلّ يفصل D698 عن D1557، فكلٌّ سطرُه. والمواصفة المسجَّلة «(A)» لا تضيف ثالثًا.
      const rows = html.split(/<li|<\/li>/).filter((x) => x.includes("ASTM D698") && !x.includes("D1557"));
      expect(rows.length, `${name}: تكرّر ⇒ ${rows.length}`).toBeLessThanOrEqual(2);
      expect(html.includes("ASTM D698 (A)"), `${name}: طُبعت المواصفة بلاحقة الطريقة سطرًا مستقلًّا`).toBe(false);
    }
  });
});

describe("التقرير المطبوع — الختم في التذييل الجاري", () => {
  it("‏تقرير معتمد + ختمٌ مرفوع ⇒ يُطبع الختم", () => {
    const html = renderToStaticMarkup(createElement(ReportDocument, { model: docModel("approved", STAMP) }));
    expect(hasStamp(html)).toBe(true);
    expect(html).toContain(STAMP);
    expect(html).not.toContain("مسودة — غير معتمد بعد");
  });

  it("‏مسوّدة ⇒ لا ختم ولو كان مرفوعًا، ولافتة «مسودة» ظاهرة", () => {
    const html = renderToStaticMarkup(createElement(ReportDocument, { model: docModel("draft", STAMP) }));
    expect(hasStamp(html)).toBe(false);
    expect(html).toContain("مسودة — غير معتمد بعد");
  });

  it("‏قيد المراجعة ⇒ لا ختم — الاعتماد هو `approved` وحده لا «ليست مسوّدة»", () => {
    const html = renderToStaticMarkup(createElement(ReportDocument, { model: docModel("in_review", STAMP) }));
    expect(hasStamp(html)).toBe(false);
  });

  it("‏لا ختم مرفوع ⇒ يُطبع التقرير كاملًا بلا أثرٍ لمكانه", () => {
    const html = renderToStaticMarkup(createElement(ReportDocument, { model: docModel("approved", null) }));
    expect(hasStamp(html)).toBe(false);
    expect(html).toContain("JPR-R-2026-00007");
  });
});

describe("ترويسة التقرير — الهاتف معزول اتجاهيًّا", () => {
  it("‏يُطبع الرقم بترتيبه الصحيح لا مقلوبًا", () => {
    const html = renderToStaticMarkup(createElement(ReportDocument, { model: docModel("approved", null) }));
    // ‏«00966 0511451505» بلا عزل يُطبع «0511451505 00966» — رأيتُه على الإنتاج.
    expect(html).toContain(`<bdi dir="ltr">${COMPANY.phone}</bdi>`);
  });
});

describe("تصدير DOCX/HTML — الختم في `footer` لا في المتن", () => {
  it("‏معتمد + ختم ⇒ الصورة في التذييل وحده", () => {
    const { body, footer, header } = reportToHtml(exportModel("approved", STAMP));
    expect(hasStamp(footer)).toBe(true);
    // ‏الموضع هو الميزة: التذييل وحده يتكرّر على كل صفحة في DOCX. لو انزلق إلى المتن لظهر مرّة.
    expect(hasStamp(body)).toBe(false);
    expect(hasStamp(header)).toBe(false);
  });

  it("‏مسوّدة ⇒ لا ختم في أي جزء من الوثيقة", () => {
    const { body, footer, header } = reportToHtml(exportModel("draft", STAMP));
    expect(hasStamp(footer) || hasStamp(body) || hasStamp(header)).toBe(false);
    expect(body).toContain("مسودة — غير معتمد بعد");
  });

  it("‏لا ختم مرفوع ⇒ تذييلٌ سليم بالشعار بلا صورة", () => {
    const { footer } = reportToHtml(exportModel("approved", null));
    expect(hasStamp(footer)).toBe(false);
    expect(footer).toContain("جودة نختبرها");
  });
});

/**
 * ‏**كتلة الرسم البياني في التصدير — السطح الذي لم يقده اختبارٌ قطّ.**
 *
 * ‏ولذلك بقي عيبان مستورَين: وحدةٌ بلا مخطّطٍ تُنتج نصًّا فارغًا (كتلةُ «رسم بياني» تُطبع
 * ‏**بلا شيءٍ ولا كلمة**)، وعربيةُ المخطّطات المرسومة على الخادم كانت مربّعاتٍ سوداء.
 */
describe("تصدير DOCX — كتلة الرسم البياني لا تُفرِّغ الوثيقة بصمت", () => {
  const FD_RAW = {
    method: "sand_cone", standard: "ASTM D1556", mdd_ref: 1.8, required_rc_percent: 95,
    points: [
      { point_no: "1", wet_soil_g: 2105, jar_cone_before_g: 6519, jar_cone_after_g: 3040, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.67, wet_soil_can_g: 129.6, dry_soil_can_g: 125.8, can_g: 30.2 },
      { point_no: "2", wet_soil_g: 2131, jar_cone_before_g: 6455, jar_cone_after_g: 3070, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.64, wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 },
    ],
  };

  function withChart(testKey: string, raw: unknown): string {
    const run = runTestCalc(testKey, raw);
    if (!run.ok) throw new Error(run.error);
    const m = exportModel("approved", null);
    const TID = "00000000-0000-4000-8000-0000000000aa";
    return reportToHtml({
      ...m,
      content: { blocks: [{ id: "c1", type: "test_chart" as const, test_id: TID }] },
      testMeta: new Map([[TID, { test_key: testKey, standard: null }]]),
      resolveTest: () => ({ ok: true, result: run.result }),
    } as ExportModel).body;
  }

  it("‏الكثافة الحقلية ⇒ صورةُ مخطّطٍ فعليّة بعنوانها (كانت تُطبع فراغًا)", () => {
    const body = withChart("field_density", FD_RAW);
    expect(body, "لا صورة مخطّط في تصدير الكثافة الحقلية").toContain("<img src=\"data:image/png;base64,");
    expect(body).toContain("نسبة الدك لكل نقطة مقابل الحد المطلوب");
    expect(body).not.toContain("تعذّر");
  });

  it("‏وحدةٌ بلا مخطّطٍ بقصد ⇒ سببٌ مكتوبٌ لا مساحةٌ بيضاء", () => {
    const body = // ‏نفسُ بيانات شاهد إكسل — مصدرٌ واحدٌ للحالات لا نسخةٌ مخمَّنة تنكسر بصمت.
    withChart("moisture", FORMULA_CASES.find((c) => c.testKey === "moisture")!.raw);
    expect(body).toContain("لا يتضمّن هذا الفحص مخطّطًا علميًّا");
    expect(body).not.toContain("<img src=\"data:image/png;base64,");
  });
});
