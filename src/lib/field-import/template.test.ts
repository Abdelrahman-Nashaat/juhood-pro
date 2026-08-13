import { describe, it, expect } from "vitest";
import { TEMPLATE_SHEETS, FIELD_DENSITY_SHEET, MOISTURE_SHEET } from "./template";
import { toRawInputs, toNumber, examplePayload } from "./to-raw";
import { getTestDefinition } from "@/lib/tests/registry";
import { calcFieldDensity } from "@/lib/tests/field_density/calc";
import { FieldDensityRawSchema } from "@/lib/tests/field_density/schema";
import type { FieldDensityRaw } from "@/lib/tests/field_density/schema";
import type { FieldDensityPointResult } from "@/lib/tests/field_density/calc";

/**
 * القالب عقدٌ بين المختبر والنظام. لو انزاح مفتاح واحد عن مخطط الوحدة — بإعادة تسمية حقل
 * مثلًا — لخرج ملفٌ يبدو سليمًا ويفشل استيراده لاحقًا برسالة غامضة. هذه الاختبارات تُبقي
 * الطرفين مربوطين: الأمثلة المطبوعة في القالب تمرّ على المخطط الحقيقي وتصل إلى النتيجة
 * الصحيحة المعروفة سلفًا.
 */

describe("قالب بيانات الحقل — كل ورقة مربوطة بوحدة فحص مبنيّة", () => {
  it("كل ورقة تشير إلى فحص موجود في السجلّ", () => {
    for (const sheet of TEMPLATE_SHEETS) {
      expect(getTestDefinition(sheet.testKey), `الورقة «${sheet.titleAr}» تشير إلى فحص غير مبنيّ`).toBeDefined();
    }
  });

  it("عدد أمثلة الترويسة يطابق عدد حقولها في كل ورقة", () => {
    // انزياح عنصر واحد هنا يضع قيمة تحت مفتاح آخر، فيخرج قالبٌ يعلّم المختبر خطأً.
    for (const sheet of TEMPLATE_SHEETS) {
      expect(sheet.headerExample, sheet.titleAr).toHaveLength(sheet.header.length);
      for (const row of sheet.exampleRows) {
        expect(row, `${sheet.titleAr}: صفّ مثال بطول مختلف`).toHaveLength(sheet.columns.length);
      }
    }
  });

  it("لا مفتاح مكرَّر داخل ورقة", () => {
    for (const sheet of TEMPLATE_SHEETS) {
      const keys = [...sheet.header, ...sheet.columns].map((c) => c.key);
      expect(new Set(keys).size, `${sheet.titleAr}: مفتاح مكرَّر`).toBe(keys.length);
    }
  });
});

describe("التحويل إلى raw_inputs — كشف الكحيلي يمرّ كاملًا", () => {
  const raw = toRawInputs(FIELD_DENSITY_SHEET, examplePayload(FIELD_DENSITY_SHEET));

  it("ينتج مدخلات يقبلها مخطط الوحدة بلا تعديل", () => {
    const parsed = FieldDensityRawSchema.safeParse(raw);
    expect(parsed.success ? null : parsed.error.issues, "القالب ينتج مدخلات يرفضها المخطط").toBeNull();
  });

  it("يعيد إنتاج نتيجة الكشف الحقيقي — 1.672 و92.9٪ راسبة", () => {
    // هذه هي النقطة كلّها: القالب ليس زينة، بل مسارٌ يصل من ورقة الفنّي إلى الرقم الصحيح.
    // ورقة المختبر المُصدَرة طبعت 1.739 و96.6٪ «مطابق» لأن الكثافة الجافة لم تُقسَم على (1+w).
    const r = calcFieldDensity(FieldDensityRawSchema.parse(raw) as FieldDensityRaw);
    const points = r.summary.points as FieldDensityPointResult[];
    expect(points).toHaveLength(3);
    expect(points[0].wet_density).toBe(1.739);
    expect(points[0].dry_density).toBe(1.672);
    expect(points[0].rc).toBe(92.9);
    expect(r.passed).toBe(false);
  });

  it("يُسقط الصفوف الفارغة المتروكة أسفل الجدول", () => {
    const payload = examplePayload(FIELD_DENSITY_SHEET);
    payload.rows.push({}, { point_no: "   " });
    const withBlanks = toRawInputs(FIELD_DENSITY_SHEET, payload);
    expect((withBlanks.points as unknown[]).length).toBe(3);
  });

  it("يحذف الحقل غير المعبَّأ بدل تصفيره", () => {
    // `layer_thickness_cm: null` صريحًا قد يتجاوز قيمة افتراضية في المخطط؛ الغياب أسلم.
    const payload = examplePayload(FIELD_DENSITY_SHEET);
    payload.header.layer_thickness_cm = null;
    const out = toRawInputs(FIELD_DENSITY_SHEET, payload);
    expect("layer_thickness_cm" in out).toBe(false);
  });

  it("ورقة الرطوبة تمرّ هي الأخرى على مخططها", () => {
    const def = getTestDefinition(MOISTURE_SHEET.testKey)!;
    const out = toRawInputs(MOISTURE_SHEET, examplePayload(MOISTURE_SHEET));
    const parsed = def.schema.safeParse(out);
    expect(parsed.success ? null : parsed.error.issues, "قالب الرطوبة يُرفض").toBeNull();
  });
});

describe("قراءة الأرقام — ما يصل فعلًا من إكسل ومن اللصق اليدوي", () => {
  it("يقرأ الأرقام العربية-الهندية وفاصلة الآلاف والفاصلة العشرية العربية", () => {
    expect(toNumber("١٤٥٧")).toBe(1457);
    expect(toNumber("1,457")).toBe(1457);
    expect(toNumber("1٫67")).toBe(1.67);
    expect(toNumber(" 2105 ")).toBe(2105);
  });

  it("يعيد null لما ليس رقمًا بدل NaN صامت", () => {
    // NaN يمرّ عبر الحساب فيخرج «—» بلا سبب مفهوم؛ null يوقفه عند المخطط برسالة.
    expect(toNumber("BASECOURSE")).toBeNull();
    expect(toNumber("")).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(toNumber(undefined)).toBeNull();
  });
});
