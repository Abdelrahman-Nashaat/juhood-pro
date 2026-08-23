import { describe, expect, it } from "vitest";
import { calcFieldDensity } from "./calc";
import { FieldDensityRawSchema, type FieldDensityRaw } from "./schema";

/**
 * ‏معيار رطوبة الدك حول الرطوبة المثلى — `SAES-A-114 §6.3.2.7`.
 *
 * ‏والأرقام أدناه ليست مخترعة: هي **أرقام ورقة م. حمزة الحقيقية**
 * (`2026-07-13_field-density_3rd-layer_alkuhaili.pdf`) — الرطوبة المثلى 6.5% ورطوبات
 * ‏النقاط الثلاث 4.0 و4.1 و4.1. وهو اختبارُ جوابٍ معروف بالمعنى الحرفيّ: الجواب
 * ‏مطبوعٌ على ورقةٍ سُلِّمت لعميل.
 *
 * ‏**وما تقوله هذه الأرقام مهمّ:** نقاطُه الثلاث **داخل** المدى المسموح (3.5–9.5%).
 * ‏فالعيب لم يكن في ورقته بل في نظامنا — `omc_ref` كان يُطبع على الكشف ولا يدخل أيّ
 * ‏حكم. معيارٌ يُعرض ولا يُقاس.
 */

/** ‏أوزان علبة الرطوبة من الورقة نفسها، تُنتج w المطبوعة عبر `ASTM D2216`. */
const CANS = [
  { can_no: "B-1", wet_soil_can_g: 129.6, dry_soil_can_g: 125.8, can_g: 30.2 }, // 3.97 ≈ 4.0
  { can_no: "B-2", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 }, // 4.05 ≈ 4.1
  { can_no: "B-3", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 },
];

function realSheet(over: Partial<FieldDensityRaw> = {}): FieldDensityRaw {
  return FieldDensityRawSchema.parse({
    method: "sand_cone",
    standard: "ASTM D1556",
    // ‏MDD المستعملة في حساب نسبة الدك على الورقة (1.80)، لا الرقم المتناقض في خانة بروكتور.
    mdd_ref: 1.8,
    omc_ref: 6.5,
    required_rc_percent: 95,
    points: [
      { point_no: "1", layer_no: "3rd", material: "BASECOURSE", jar_cone_before_g: 6519, jar_cone_after_g: 3040, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.67, wet_soil_g: 2105, ...CANS[0] },
      { point_no: "2", layer_no: "3rd", material: "BASECOURSE", jar_cone_before_g: 6455, jar_cone_after_g: 3070, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.64, wet_soil_g: 2131, ...CANS[1] },
      { point_no: "3", layer_no: "3rd", material: "BASECOURSE", jar_cone_before_g: 6474, jar_cone_after_g: 3050, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.64, wet_soil_g: 2180, ...CANS[2] },
    ],
    ...over,
  }) as FieldDensityRaw;
}

describe("رطوبة الدك حول المثلى — SAES-A-114 §6.3.2.7", () => {
  it("بلا سماحٍ مذكور: لا يُقيَّم الشرط ولا ينقلب حكمٌ محفوظ", () => {
    // ‏هذا هو التخلّف. سجلّاتٌ حُفظت قبل هذه الميزة يجب أن تُقرأ اليوم كما قُرئت أمس.
    const r = calcFieldDensity(realSheet());
    expect(r.summary).toMatchObject({ moisture_tolerance: null, moisture_window: null });
    const pts = (r.summary as { points: { w_dev: number | null; w_passed: boolean | null }[] }).points;
    expect(pts.every((p) => p.w_dev === null && p.w_passed === null)).toBe(true);
  });

  it("ورقة م. حمزة عند ±3%: النقاط الثلاث داخل المدى", () => {
    const r = calcFieldDensity(realSheet({ moisture_tolerance_percent: 3 }));
    const pts = (r.summary as { points: { w_percent: number | null; w_dev: number | null; w_passed: boolean | null }[] }).points;
    expect(pts.map((p) => p.w_percent)).toEqual([4, 4.1, 4.1]);
    // OMC 6.5 ⇒ ‏المدى 3.5–9.5، والانحرافات −2.5 و−2.4 و−2.4.
    expect(pts.map((p) => p.w_dev)).toEqual([-2.5, -2.4, -2.4]);
    expect(pts.every((p) => p.w_passed === true)).toBe(true);
    expect((r.summary as { moisture_window: number[] }).moisture_window).toEqual([3.5, 9.5]);
    // ‏ولا بوّابة خطأ تُضاف — الشرط مُقيَّم وناجح.
    expect(r.gates.some((g) => g.id.endsWith("_w_tol"))).toBe(false);
  });

  it("رطوبةٌ خارج المدى تُسقط الحكم كلّه ولو نجحت الكثافة", () => {
    // ‏نقطةٌ واحدة عند 3.0% ⇒ انحراف −3.5 خارج ±3. وكثافتها لم تتغيّر.
    const sheet = realSheet({ moisture_tolerance_percent: 3 });
    sheet.points[1] = { ...sheet.points[1], wet_soil_can_g: null, dry_soil_can_g: null, can_g: null, w_percent: 3.0 };
    const r = calcFieldDensity(sheet);
    const pts = (r.summary as { points: { rc: number | null; w_passed: boolean | null; passed: boolean | null }[] }).points;
    expect(pts[1].w_passed).toBe(false);
    // ‏الكثافة عند تلك النقطة ما تزال فوق الحدّ — وهذا بالضبط ما يجعل المعيار الثاني لازمًا.
    expect(pts[1].rc).not.toBeNull();
    expect(r.passed).toBe(false);
    const gate = r.gates.find((g) => g.id === "p2_w_tol");
    expect(gate?.severity).toBe("error");
    expect(gate?.labelAr).toContain("3.5");
    expect(gate?.labelAr).toContain("9.5");
  });

  it("الحدّ نفسه مطابق — قبولٌ بسيط بلا نطاق حراسة", () => {
    // ‏قاعدة القرار المعلنة على الوثيقة: القيمة المساوية للحدّ مطابِقة.
    const sheet = realSheet({ moisture_tolerance_percent: 3 });
    sheet.points[0] = { ...sheet.points[0], wet_soil_can_g: null, dry_soil_can_g: null, can_g: null, w_percent: 9.5 };
    const r = calcFieldDensity(sheet);
    const pts = (r.summary as { points: { w_dev: number | null; w_passed: boolean | null }[] }).points;
    expect(pts[0].w_dev).toBe(3);
    expect(pts[0].w_passed).toBe(true);
  });

  it("سماحٌ بلا رطوبةٍ مثلى: يُقال إنه غير مُقيَّم، ولا يُبتلع", () => {
    // ‏الابتلاع هنا أخطر من الخطأ: الورقة تعرض شرطًا يظنّه القارئ مطبَّقًا وهو معطَّل.
    const r = calcFieldDensity(realSheet({ moisture_tolerance_percent: 3, omc_ref: null }));
    expect(r.gates.some((g) => g.id === "w_tol_no_omc")).toBe(true);
    const pts = (r.summary as { points: { w_passed: boolean | null }[] }).points;
    expect(pts.every((p) => p.w_passed === null)).toBe(true);
  });

  it("الإحداثيّات والمنسوب يعبران إلى النتيجة كما أُدخلت — SAES-A-114 §5.2.1", () => {
    const sheet = realSheet();
    sheet.points[0] = { ...sheet.points[0], easting: 512340.25, northing: 2765110.5, elevation_m: 12.75 };
    const r = calcFieldDensity(sheet);
    const p0 = (r.summary as { points: { easting: number | null; northing: number | null; elevation_m: number | null }[] }).points[0];
    expect(p0).toMatchObject({ easting: 512340.25, northing: 2765110.5, elevation_m: 12.75 });
  });
});
