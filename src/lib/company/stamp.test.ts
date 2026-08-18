import { describe, it, expect } from "vitest";
import { printedStamp, stampUploadError, STAMP_MAX_BYTES } from "./stamp";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";

describe("printedStamp — لا يُطبع ختم إلا على وثيقة معتمدة بختمٍ مرفوع", () => {
  it("‏يُطبع حين اجتمع الختم المرفوع والاعتماد", () => {
    expect(printedStamp({ stampUrl: PNG, endorsed: true })).toBe(PNG);
  });

  it("‏لا يُطبع على مسوّدة ولو كان الختم مرفوعًا — وهذا اتجاه الخطأ المهمّ", () => {
    expect(printedStamp({ stampUrl: PNG, endorsed: false })).toBeNull();
  });

  it("‏لا يُطبع حين لا ختم مرفوع، ولو كانت الوثيقة معتمدة — لا بديل يُصطنع", () => {
    expect(printedStamp({ stampUrl: null, endorsed: true })).toBeNull();
  });

  it("‏قيمة فارغة أو فراغات = لا ختم (صفٌّ قديم بسلسلة فارغة لا يطبع مربّعًا مكسورًا)", () => {
    expect(printedStamp({ stampUrl: "", endorsed: true })).toBeNull();
    expect(printedStamp({ stampUrl: "   ", endorsed: true })).toBeNull();
  });

  it("‏يُقلَّم البياض حول القيمة", () => {
    expect(printedStamp({ stampUrl: `  ${PNG}  `, endorsed: true })).toBe(PNG);
  });
});

describe("stampUploadError", () => {
  it("‏يقبل PNG وWebP وJPG ضمن الحدّ", () => {
    for (const type of ["image/png", "image/webp", "image/jpeg"]) {
      expect(stampUploadError({ type, size: 1024 })).toBeNull();
    }
  });

  it("‏يرفض صيغة غير مدعومة", () => {
    expect(stampUploadError({ type: "image/svg+xml", size: 1024 })).toMatch(/PNG/);
    expect(stampUploadError({ type: "application/pdf", size: 1024 })).toMatch(/PNG/);
  });

  it("‏يرفض الملفّ الفارغ أو الغائب", () => {
    expect(stampUploadError(null)).toMatch(/اختر/);
    expect(stampUploadError({ type: "image/png", size: 0 })).toMatch(/اختر/);
  });

  it("‏الحدّ الأعلى شامل: 300KB تمرّ، وبايتٌ فوقها يُرفض", () => {
    expect(stampUploadError({ type: "image/png", size: STAMP_MAX_BYTES })).toBeNull();
    expect(stampUploadError({ type: "image/png", size: STAMP_MAX_BYTES + 1 })).toMatch(/300KB/);
  });
});
