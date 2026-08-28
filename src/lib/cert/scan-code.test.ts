import { describe, it, expect } from "vitest";
import { classifyScanCode, SCAN_KIND_AR, type ScanKind } from "./scan-code";

/**
 * ‏كل حالةٍ هنا مأخوذة من مولِّد أرقامٍ حقيقيّ في الهجرات، لا من صيغةٍ ألّفتُها:
 * `gen_serial_year('JPR'|'JPR-S'|'JPR-RPT'|'JPR-CERT'|'JPR-P', …)` و`gen_serial_flat('JPR-C')`.
 */
const REAL: [string, ScanKind][] = [
  ["JPR-2026-00001", "request"],
  ["JPR-S-2026-00018", "sample"],
  ["JPR-RPT-2026-00016", "report"],
  ["JPR-CERT-2026-00009", "certificate"],
  ["JPR-P-2026-00003", "project"],
  ["JPR-C-00001", "client"],
  // ‏والفاتورة ببادئةٍ أخرى تمامًا (`assign_invoice_number` ⇐ `gen_serial_year('INV','invoice')`)
  ["INV-2026-00001", "invoice"],
];

describe("classifyScanCode", () => {
  it.each(REAL)("‏%s ⇒ %s", (code, kind) => {
    expect(classifyScanCode(code).kind).toBe(kind);
  });

  it("‏نمط الطلب لا يبتلع بقيّة الأنواع — وهو الابتلاع الذي يفتح الصفحة الخطأ بثقة", () => {
    // ‏لو كُتب نمط الطلب `JPR-.*-\d+` لصار كلّ ما تحته «طلبًا».
    for (const [code, kind] of REAL) {
      if (kind === "request") continue;
      expect(classifyScanCode(code).kind, `${code} صُنّف طلبًا`).not.toBe("request");
    }
  });

  it("‏لكل نوعٍ تصنيفٌ واحد لا يشاركه غيره", () => {
    const kinds = REAL.map(([c]) => classifyScanCode(c).kind);
    expect(new Set(kinds).size).toBe(REAL.length);
  });

  it("‏الرمز المبهم للتحقّق ليس رقمًا تسلسليًّا ولا يُصنَّف", () => {
    expect(classifyScanCode("e1b11d8be4ce4515be0ba9b564cb76c67af4bcd5").kind).toBe("unknown");
  });

  it("‏يُطبَّع: مسافات وحالة أحرف وترميز URL", () => {
    expect(classifyScanCode("  jpr-s-2026-00018  ")).toEqual({ kind: "sample", code: "JPR-S-2026-00018" });
    expect(classifyScanCode("JPR%2D2026%2D00001").kind).toBe("request");
  });

  it("‏الفراغ والغياب لا يرميان ولا يُخمَّنان", () => {
    for (const v of [null, undefined, "", "   "]) {
      expect(classifyScanCode(v)).toEqual({ kind: "unknown", code: "" });
    }
  });

  it("‏أشكالٌ مشوّهة تبقى مجهولة ولا تُقرَّب إلى أقرب نوع", () => {
    for (const bad of ["JPR-2026", "JPR-X-2026-1", "2026-00001", "JPR--2026-1", "JPR-CERT-26-1", "INV-2026", "INV-26-1", "INVOICE-2026-1"]) {
      expect(classifyScanCode(bad).kind, bad).toBe("unknown");
    }
  });

  it("‏لكل نوعٍ اسمٌ عربيّ معروض", () => {
    for (const [, kind] of REAL) expect(SCAN_KIND_AR[kind]).toBeTruthy();
    expect(SCAN_KIND_AR.unknown).toBeTruthy();
  });
});
