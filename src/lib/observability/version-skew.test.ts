import { describe, it, expect } from "vitest";
import { isVersionSkewError } from "./version-skew";

/*
 * ‏الرسالةُ الأولى منقولةٌ حرفيًّا من صفٍّ حقيقيّ في `app_errors` على الإنتاج
 * (ref `JA5L-VW2M`، النشرة `bd3ca96`، المسار `/login`) — لا من التوثيق.
 */
describe("خطأ فارق النسخة", () => {
  it("‏يُميَّز من نصّ Next الحرفيّ كما وصل الصندوق", () => {
    expect(isVersionSkewError({ message: "An unexpected response was received from the server." })).toBe(true);
    expect(isVersionSkewError({ message: "Failed to find Server Action \"7f3a\"." })).toBe(true);
    expect(isVersionSkewError({ digest: "Connection closed." })).toBe(true);
  });

  it("‏ولا يبتلع خطأً عاديًّا — تحميلٌ تلقائيّ على كل خطأ حلقةٌ لا علاج", () => {
    expect(isVersionSkewError({ message: "تعذّر البحث عن السجلّ — أعد المحاولة." })).toBe(false);
    expect(isVersionSkewError({ message: "TypeError: x is not a function" })).toBe(false);
    expect(isVersionSkewError({ message: "" })).toBe(false);
    expect(isVersionSkewError(null)).toBe(false);
    expect(isVersionSkewError(undefined)).toBe(false);
  });
});
