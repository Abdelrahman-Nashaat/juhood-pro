import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReportDocument, type ReportModel } from "@/app/(app)/reports/[id]/report-document";
import { reportToHtml, type ExportModel } from "./report-html";
import { STAMP_ALT_AR } from "@/lib/company/stamp";
import type { Report, ReportStatus } from "@/lib/types";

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
