import { describe, it, expect } from "vitest";
import { calcFieldDensity } from "./calc";
import { FieldDensityRawSchema } from "./schema";
import { certifiedFields, trustViolations } from "../trust";
import type { FieldDensityRaw } from "./schema";
import type { FieldDensityPointResult } from "./calc";

const parse = (v: unknown) => FieldDensityRawSchema.parse(v) as FieldDensityRaw;
const pts = (r: ReturnType<typeof calcFieldDensity>) => r.summary.points as FieldDensityPointResult[];

describe("Field density — legacy single-point shape upgrades transparently (ASTM D1556 worked example)", () => {
  // The pre-2026-07 flat shape (one point, w entered directly). V=1000 cm³, ρt=2.118 → ρd=1.941, RC=98.1%.
  const r = calcFieldDensity(parse({
    method: "sand_cone",
    sand_density_g_cm3: 1.5,
    cone_sand_mass_g: 500,
    sand_before_g: 2500,
    sand_after_g: 500, // used = 2000; in-hole = 1500 g → V = 1000 cm³
    wet_soil_mass_g: 2118,
    w_percent: 9.1,
    mdd_ref: 1.978,
    required_rc_percent: 95,
  }));

  it("upgrades to one point with the same certified numbers", () => {
    const p = pts(r);
    expect(p).toHaveLength(1);
    expect(p[0].volume_cm3).toBe(1000);
    expect(p[0].wet_density).toBe(2.118);
    expect(p[0].dry_density).toBe(1.941);
    expect(p[0].rc).toBe(98.1);
    expect(r.passed).toBe(true);
    expect(trustViolations(r)).toEqual([]);
  });

  it("flags an invalid sand-cone reading (negative sand in hole)", () => {
    const bad = calcFieldDensity(parse({
      method: "sand_cone", sand_density_g_cm3: 1.5, cone_sand_mass_g: 500,
      sand_before_g: 700, sand_after_g: 500, wet_soil_mass_g: 2118, w_percent: 9.1, // in-hole = -300
    }));
    expect(bad.gates.some((g) => g.id === "p1_sand_used" && g.severity === "error")).toBe(true);
  });

  it("missing excavated wet-soil mass → blocking error; a null density is never certified", () => {
    const r2 = calcFieldDensity(parse({
      method: "sand_cone", sand_density_g_cm3: 1.5, cone_sand_mass_g: 500,
      sand_before_g: 2500, sand_after_g: 500, w_percent: 9.1,
    }));
    expect(r2.gates.some((g) => g.id === "p1_wet_mass" && g.severity === "error")).toBe(true);
    expect(pts(r2)[0].dry_density).toBeNull();
    expect(certifiedFields(r2).some((f) => f.key === "p1_dry_density")).toBe(false);
  });

  it("missing moisture (no w and no can weights) is rejected by the schema with an Arabic message", () => {
    const p = FieldDensityRawSchema.safeParse({ method: "nuclear", wet_density_g_cm3: 2.1 });
    expect(p.success).toBe(false);
    if (!p.success) expect(p.error.issues[0].message).toContain("نسبة الرطوبة");
  });

  it("w=0 fires the false-PASS guard; decimal-slip moisture (91) warns", () => {
    const r0 = calcFieldDensity(parse({
      method: "nuclear", wet_density_g_cm3: 2.1, w_percent: 0, mdd_ref: 1.95, required_rc_percent: 95,
    }));
    expect(r0.gates.some((g) => g.id === "p1_w_zero" && g.severity === "warning")).toBe(true);
    const r91 = calcFieldDensity(parse({ method: "nuclear", wet_density_g_cm3: 2.1, w_percent: 91 }));
    expect(r91.gates.some((g) => g.id === "p1_w_high")).toBe(true);
  });

  it("RC above the ~110% ceiling and an implausible manual MDD both warn", () => {
    const rHigh = calcFieldDensity(parse({
      method: "nuclear", wet_density_g_cm3: 2.5, w_percent: 5, mdd_ref: 2.0, // RC = 119%
    }));
    expect(rHigh.gates.some((g) => g.id === "p1_rc_high")).toBe(true);
    const rUnit = calcFieldDensity(parse({
      method: "nuclear", wet_density_g_cm3: 2.1, w_percent: 9.1, mdd_ref: 19.78, // kg-unit slip
    }));
    expect(rUnit.gates.some((g) => g.id === "mdd_range")).toBe(true);
  });
});

describe("Field density — Juhood Pro real report (سعود الكحيلي، دمك دفان القواعد طبقة ثالثة، 13/7/2026)", () => {
  // Known-answer anchor = the lab's own issued worksheet (FIELD DENSITY BY SAND CONE METHOD,
  // ASTM D1556-07): three BASECOURSE points, can-based moisture, MDD 1.80, required 95%.
  const point = (over: Record<string, unknown>) => ({ layer_no: "3rd", material: "BASECOURSE", ...over });
  const raw = {
    method: "sand_cone",
    description: "دمك دفان القواعد - طبقة ثالثة",
    points: [
      point({ point_no: "1", wet_soil_g: 2105, jar_cone_before_g: 6519, jar_cone_after_g: 3040, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.670, can_no: "B-1", wet_soil_can_g: 129.6, dry_soil_can_g: 125.8, can_g: 30.2 }),
      point({ point_no: "2", wet_soil_g: 2131, jar_cone_before_g: 6455, jar_cone_after_g: 3070, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.640, can_no: "B-2", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 }),
      point({ point_no: "3", wet_soil_g: 2180, jar_cone_before_g: 6474, jar_cone_after_g: 3050, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.640, can_no: "B-3", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 }),
    ],
    mdd_ref: 1.80,
    omc_ref: 6.5,
    proctor_method: "MODIFIED PROCTOR (ASTM D1557, METHOD D)",
    required_rc_percent: 95,
    layer_thickness_cm: 15,
  };
  const r = calcFieldDensity(parse(raw));
  const [p1, p2, p3] = pts(r);

  it("point 2 matches the issued report line-for-line (sand 3385/1928 g, V=1175.6, ρt=1.813, w=4.1, ρd=1.742, RC=96.8)", () => {
    expect(p2.sand_cone_hole_g).toBe(3385);
    expect(p2.sand_in_hole_g).toBe(1928);
    expect(p2.volume_cm3).toBe(1175.6);
    expect(p2.wet_density).toBe(1.813);
    expect(p2.w_percent).toBe(4.1);
    expect(p2.w_source).toBe("cans");
    expect(p2.dry_density).toBe(1.742);
    expect(p2.rc).toBe(96.8);
    expect(p2.passed).toBe(true);
  });

  it("point 3 matches the issued report (V=1199.4, ρt=1.818, ρd=1.747, RC=97.0)", () => {
    expect(p3.sand_in_hole_g).toBe(1967);
    expect(p3.volume_cm3).toBe(1199.4);
    expect(p3.wet_density).toBe(1.818);
    expect(p3.dry_density).toBe(1.747);
    expect(p3.rc).toBe(97);
    expect(p3.passed).toBe(true);
  });

  it("point 1: intermediate values match (V=1210.8, ρt=1.739, w=4.0) and ρd is computed CORRECTLY (1.672)", () => {
    // The lab's Excel printed ρd = ρt = 1.739 for this column (dry-density cell not dividing by
    // 1+w) → RC 96.6 «مطابق». The correct arithmetic is 1.739/1.0397 = 1.672 → RC 92.9 (غير مطابق).
    // We pin the CORRECT value: the app must never reproduce the spreadsheet slip.
    expect(p1.sand_cone_hole_g).toBe(3479);
    expect(p1.sand_in_hole_g).toBe(2022);
    expect(p1.volume_cm3).toBe(1210.8);
    expect(p1.wet_density).toBe(1.739);
    expect(p1.w_percent).toBe(4);
    expect(p1.dry_density).toBe(1.672);
    expect(p1.rc).toBe(92.9);
    expect(p1.passed).toBe(false);
  });

  it("overall verdict fails when any point fails; min RC is certified across points", () => {
    expect(r.passed).toBe(false);
    const min = r.fields.find((f) => f.key === "min_rc");
    expect(min?.value).toBe(92.9);
    expect(min?.certified).toBe(true);
    expect(trustViolations(r)).toEqual([]);
  });

  it("all three points pass when every dry density clears 95% (points 2+3 only)", () => {
    const ok = calcFieldDensity(parse({ ...raw, points: [raw.points[1], raw.points[2]] }));
    expect(ok.passed).toBe(true);
    expect(ok.summary.min_rc).toBe(96.8);
  });

  it("can-weight physics: dry+can below can weight is a blocking error", () => {
    const bad = calcFieldDensity(parse({
      ...raw,
      points: [point({ point_no: "1", wet_soil_g: 2105, jar_cone_before_g: 6519, jar_cone_after_g: 3040, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.67, wet_soil_can_g: 20, dry_soil_can_g: 10, can_g: 30 })],
    }));
    expect(bad.gates.some((g) => g.id === "p1_can_dry" && g.severity === "error")).toBe(true);
  });

  it("header echoes reach the summary for the printed worksheet", () => {
    expect(r.summary.proctor_method).toBe("MODIFIED PROCTOR (ASTM D1557, METHOD D)");
    expect(r.summary.omc_ref).toBe(6.5);
    expect(r.summary.layer_thickness_cm).toBe(15);
    expect(p2.layer_no).toBe("3rd");
    expect(p2.material).toBe("BASECOURSE");
    expect(p2.can_no).toBe("B-2");
  });
});

/**
 * التقرير الحقيقي الذي أرسله المالك مع «هذا الإختبارات مش كويسه»:
 * `_spec_source/real_reports/2026-07-13_field-density_3rd-layer_alkuhaili.pdf`
 * (طبقة ثالثة — دمك دفان القواعد، BASECOURSE، ٣ نقاط، ASTM D1556-07).
 *
 * الورقة الصادرة تحمل عيبين مستقلّين، أُثبت كلاهما بإحداثيات النصّ داخل الـPDF لا بقراءة عابرة.
 * هذه الاختبارات تُثبّت أن حسابنا لا يقع في أيٍّ منهما.
 */
describe("Field density — the lab's own issued sheet (alkuhaili, 13/7/2026) reproduced", () => {
  const point = (wet: number, before: number, after: number, sand: number, cws: number, cs: number, can: number) => ({
    wet_soil_g: wet, jar_cone_before_g: before, jar_cone_after_g: after,
    cone_plate_sand_g: 1457, sand_density_g_cm3: sand,
    wet_soil_can_g: cws, dry_soil_can_g: cs, can_g: can,
  });

  // القراءات الخام الثلاث حرفيًا كما في الورقة.
  const base = {
    method: "sand_cone" as const,
    points: [
      { point_no: "1", layer_no: "3rd", material: "BASECOURSE", ...point(2105, 6519, 3040, 1.67, 129.6, 125.8, 30.2) },
      { point_no: "2", layer_no: "3rd", material: "BASECOURSE", ...point(2131, 6455, 3070, 1.64, 114.7, 111.5, 32.5) },
      { point_no: "3", layer_no: "3rd", material: "BASECOURSE", ...point(2180, 6474, 3050, 1.64, 114.7, 111.5, 32.5) },
    ],
    required_rc_percent: 95,
    layer_thickness_cm: 15,
  };

  it("reproduces every raw-derived number the sheet prints", () => {
    const p = pts(calcFieldDensity(parse({ ...base, mdd_ref: 1.8 })));
    // حجم الحفرة والكثافة الرطبة والرطوبة تطابق الورقة رقمًا رقمًا.
    expect(p.map((x) => x.sand_in_hole_g)).toEqual([2022, 1928, 1967]);
    expect(p.map((x) => x.volume_cm3)).toEqual([1210.8, 1175.6, 1199.4]);
    expect(p.map((x) => x.wet_density)).toEqual([1.739, 1.813, 1.818]);
    expect(p.map((x) => x.w_percent)).toEqual([4, 4.1, 4.1]);
  });

  it("العيب ١: النقطة الأولى — الورقة طبعت ρd = ρt فقلبت الرسوب نجاحًا", () => {
    const p = pts(calcFieldDensity(parse({ ...base, mdd_ref: 1.8 })));
    // الورقة: ρd₁ = 1.739 (= الكثافة الرطبة نفسها، بلا القسمة على 1+w) ⇒ RC 96.6 «مطابق».
    // الصحيح: 1.739 / 1.04 = 1.672 ⇒ RC 92.9 وهو **دون** الحد 95% المنصوص عليه في الورقة ذاتها.
    expect(p[0].dry_density).toBe(1.672);
    expect(p[0].rc).toBe(92.9);
    expect(p[0].passed).toBe(false);
    // النقطتان ٢ و٣ حُسبتا في الورقة حسابًا سليمًا، فنطابقهما تمامًا.
    expect(p[1].dry_density).toBe(1.742);
    expect(p[2].dry_density).toBe(1.747);
    expect(p.slice(1).map((x) => x.rc)).toEqual([96.8, 97]);
  });

  it("العيب ٢: كتلة بروكتور أعلنت MDD = 2.2 بينما حُسبت نسبة الدك على 1.80", () => {
    // الورقة تطبع الرقمين معًا: صفّ «MAX. DRY DENSITY» = 1.80 وكتلة «MODIFIED PROCTOR
    // (ASTM D1557, METHOD D) MAXIMUM DRY DENSITY = 2.2». أيّهما صحّ يقلب حكم الورقة كلها.
    const onSheet = calcFieldDensity(parse({ ...base, mdd_ref: 1.8 }));
    const onDeclared = calcFieldDensity(parse({ ...base, mdd_ref: 2.2 }));

    expect(onSheet.passed).toBe(false);       // بسبب العيب ١ وحده
    expect(pts(onSheet).map((x) => x.rc)).toEqual([92.9, 96.8, 97]);

    // وبالقيمة المعلَنة في كتلة بروكتور نفسها ترسب النقاط الثلاث رسوبًا تامًّا:
    expect(pts(onDeclared).map((x) => x.rc)).toEqual([76, 79.2, 79.4]);
    expect(pts(onDeclared).every((x) => x.passed === false)).toBe(true);
    expect(onDeclared.passed).toBe(false);

    // النظام يقرأ MDD من مصدر واحد، فيستحيل أن يطبع 2.2 ويحسب على 1.80 كما فعلت الورقة.
    expect(onSheet.summary.mdd_ref).toBe(1.8);
    expect(onDeclared.summary.mdd_ref).toBe(2.2);
  });

  it("MDD مكتوبة يدويًا تُعلَن على الكشف وتُنبَّه — وهي المدخل الذي مرّ منه العيب ٢", () => {
    const manual = calcFieldDensity(parse({ ...base, mdd_ref: 1.8 }));
    expect(manual.summary.mdd_manual).toBe(true);
    expect(manual.gates.some((g) => g.id === "mdd_manual" && g.severity === "warning")).toBe(true);

    const linked = calcFieldDensity(parse({ ...base, mdd_ref: 1.8, mdd_source_test_id: "11111111-1111-1111-1111-111111111111" }));
    expect(linked.summary.mdd_manual).toBe(false);
    expect(linked.gates.some((g) => g.id === "mdd_manual")).toBe(false);
    expect(trustViolations(linked)).toEqual([]);
  });
});
