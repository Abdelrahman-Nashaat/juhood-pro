import { describe, it, expect } from "vitest";
import { calcProctor } from "./calc";
import { ProctorRawSchema } from "./schema";
import { trustViolations } from "../trust";

type Pt = { w: number; rt: number; rd: number; zav: number };
// Build a compaction point that yields a target (w, ρd): with mold V=1 and mold_mass=0,
// ρt = mold_soil_mass; moisture cans m_c=0, m_cs=100, m_cws=100+w give exactly w%.
/*
 * ‏كتلةُ القالب كانت صفرًا في هذه القوالب حتى تصير ρt = mold_soil مباشرة. وصفرٌ هنا
 * ‏مستحيلٌ فيزيائيًّا، وقد صار المخطَّط يرفضه. فتُزاح الكتلة: `mold_soil = MOLD + ρt·V`
 * ‏و`ρt = (mold_soil − MOLD)/V` — الفرقُ نفسه، فكلُّ جوابٍ معروفٍ أدناه بلا تغيير.
 */
const MOLD = 4250; // ‏جم — كتلة قالبٍ 4″ نموذجية
const pt = (w: number, rd: number) => ({ mold_soil_mass_g: MOLD + rd * (1 + w / 100), m_c: 0, m_cs: 100, m_cws: 100 + w });

const base = {
  method: "ASTM D698 (A)", mold_volume_cm3: 1, mold_mass_g: MOLD, gs: 2.7,
  layers: 3, blows: 25, hammer_mass_kg: 2.495, drop_m: 0.3048, saturation_lines: [1.0],
};

// Parabola with vertex (OMC=13.2, MDD=1.880), a=-0.005
const para = (w: number) => 1.88 - 0.005 * (w - 13.2) ** 2;
const curvePoints = [9, 11, 13.2, 15, 17].map((w) => pt(w, para(w)));

/**
 * ‏الحارس الذي لم يكن. `mold_mass_g` كان `nonnegative().default(0)`، والواجهة تكتب
 * ‏`num(moldMass) ?? 0` — فخانةٌ يتركها الفنيّ فارغة تصير صفرًا **بلا كلمة**، ثم يُحسب
 * ‏وزنُ القالب تربةً: ρt أعلى، ρd أعلى، MDD أعلى، وكلُّ نسبة دكٍّ تشير إلى هذا
 * ‏البروكتور أعلى. قِيس يوم الاكتشاف: سجلّا بروكتور في الإنتاج، كلاهما بلا وزنٍ صحيح.
 * ‏وهذه الاختبارات تُثبت أن الرفض يقع، وأن الرسالة تصل، وأن السليم لا يُدان.
 */
describe("Proctor — ‏كتلة القالب لا تُفترض صفرًا", () => {
  const one = { ...base, points: [pt(11, 1.8)] };
  it("‏الحقل الغائب يُرَدّ لا يُملأ", () => {
    const noMold: Record<string, unknown> = { ...one };
    delete noMold.mold_mass_g;
    const r = ProctorRawSchema.safeParse(noMold);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain("وزن القالب الفارغ مطلوب");
  });
  it("‏الصفر الصريح يُرَدّ كذلك — قالبٌ فارغٌ لا يزن صفرًا", () => {
    const r = ProctorRawSchema.safeParse({ ...one, mold_mass_g: 0 });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain("أكبر من صفر");
  });
  it("‏والسالب أيضًا", () => {
    expect(ProctorRawSchema.safeParse({ ...one, mold_mass_g: -1 }).success).toBe(false);
  });
  it("‏والقيمة الصحيحة تمرّ — الحارس لا يُدين السليم", () => {
    expect(ProctorRawSchema.safeParse(one).success).toBe(true);
  });
  it("‏أثرُ الصفر مقيسٌ لا موصوف: القالب يُحسب تربةً فترتفع الكثافة", () => {
    // ‏نقطةٌ حقيقية: قالب 4250جم، قالب+تربة 6178جم، حجم 946 ⇒ ρt = 1928/946 = 2.038
    const good = calcProctor(ProctorRawSchema.parse({
      ...base, mold_volume_cm3: 946, mold_mass_g: 4250,
      points: [{ mold_soil_mass_g: 6178, m_c: 0, m_cs: 100, m_cws: 111.3 }],
    }));
    expect((good.summary.points as { rt: number }[])[0].rt).toBe(2.038);
    // ‏ولو مرّ الصفر لكانت 6178/946 = 6.531 — ثلاثةُ أضعافٍ ونصف، وتمرّ بلا إنذار.
    expect(Math.round((6178 / 946) * 1000) / 1000).toBe(6.531);
  });
});

describe("Proctor (AASHTO T99/T180, ASTM D698/D1557) — known answers", () => {
  it("wet & dry density match WAQTC worked example (ρt=2.038, ρd=1.831 g/cm³ at w=11.3%)", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...base, mold_volume_cm3: 946,
      points: [{ mold_soil_mass_g: MOLD + 1928, m_c: 0, m_cs: 100, m_cws: 111.3 }],
    }));
    const p = (r.summary.points as Pt[])[0];
    expect(p.w).toBe(11.3);
    expect(p.rt).toBe(2.038); // 1928/946
    expect(p.rd).toBe(1.831); // 2.038/(1+11.3/100)
  });

  it("recovers MDD/OMC from the quadratic peak exactly (vertex 13.2%, 1.880 g/cm³)", () => {
    const r = calcProctor(ProctorRawSchema.parse({ ...base, points: curvePoints }));
    expect(r.summary.curveValid).toBe(true);
    expect(r.summary.mdd).toBe(1.88);
    expect(r.summary.omc).toBe(13.2);
  });

  it("D4718 oversize correction matches WAQTC Annex A (MDD_corr≈2.047 g/cm³, OMC_corr=10.2%)", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...base, points: curvePoints,
      oversize: { pc_percent: 27, gsb_coarse: 2.697, wc_percent: 2.1 },
    }));
    // 100/(73/1.880 + 27/2.697) = 2.0475 g/cm³ (≈2047.5 kg/m³ ≈ source's 2048)
    expect(r.summary.mdd_corrected).toBe(2.047);
    // (13.2*73 + 2.1*27)/100 = 10.203 → 10.2
    expect(r.summary.omc_corrected).toBe(10.2);
  });

  it("compactive energy ≈ 592 kN·m/m³ for Standard effort (T99: 3×25, 2.495 kg, 0.3048 m, 946 cm³)", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...base, mold_volume_cm3: 946,
      points: [{ mold_soil_mass_g: MOLD + 1928, m_c: 0, m_cs: 100, m_cws: 111.3 }],
    }));
    expect(r.summary.energy).toBe(591); // direct formula = 591.3; standardized target 592
  });

  it("relative compaction RC = field/MDD ×100", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...base, points: curvePoints, field_dry_density: 1.786, required_rc_percent: 95,
    }));
    // 1.786 / 1.880 × 100 = 95.0% → pass
    expect(r.summary.rc).toBe(95);
    expect(r.passed).toBe(true);
  });

  it("flags a point that plots above the ZAV line (physically impossible)", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...base, points: [{ mold_soil_mass_g: MOLD + 2.53, m_c: 0, m_cs: 100, m_cws: 110 }], // ρd=2.3 > ZAV(w=10,Gs=2.7)=2.126
    }));
    expect(r.gates.some((g) => g.id.includes("zav") && g.severity === "error")).toBe(true);
  });

  it("certified outputs satisfy the trust invariant (Tier A + citation)", () => {
    const r = calcProctor(ProctorRawSchema.parse({ ...base, points: curvePoints }));
    expect(trustViolations(r)).toEqual([]);
    const mdd = r.fields.find((f) => f.key === "mdd");
    expect(mdd?.trust).toBe("A");
    expect(mdd?.certified).toBe(true);
    expect(mdd?.citation).toBeTruthy();
  });

  it("falls back to Tier-B estimate when the curve peak is invalid (no bracketing)", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...base, points: [pt(8, 1.70), pt(10, 1.75), pt(12, 1.80)], // monotonic rising, vertex outside range
    }));
    expect(r.summary.curveValid).toBe(false);
    const mdd = r.fields.find((f) => f.key === "mdd");
    expect(mdd?.trust).toBe("B");
    expect(mdd?.certified).toBeFalsy();
    // without an RC request the fallback is a warning, not a blocker
    expect(r.gates.find((g) => g.id === "curve")?.severity).toBe("warning");
  });

  it("RC from an invalid-curve MDD: Tier-B, uncertified, verdict withheld, and the gate escalates to error", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...base, points: [pt(8, 1.70), pt(10, 1.75), pt(12, 1.80)],
      field_dry_density: 1.70, required_rc_percent: 95,
    }));
    expect(r.summary.curveValid).toBe(false);
    const rc = r.fields.find((f) => f.key === "rc");
    expect(rc?.trust).toBe("B");
    expect(rc?.certified).toBeFalsy();
    expect(rc?.note).toContain("تقديري");
    expect(r.passed).toBeNull(); // no مطابق/غير مطابق verdict may leak into a certificate
    expect(r.gates.find((g) => g.id === "curve")?.severity).toBe("error"); // blocks finalize
    expect(trustViolations(r)).toEqual([]);
  });

  it("oversize correction with Pc=0 is a no-op: uncorrected MDD/OMC stay certified, with an explanatory gate", () => {
    const r = calcProctor(ProctorRawSchema.parse({
      ...base, points: curvePoints,
      oversize: { pc_percent: 0, gsb_coarse: 2.697, wc_percent: 2.1 },
    }));
    expect(r.summary.mdd_corrected).toBeNull();
    const mdd = r.fields.find((f) => f.key === "mdd");
    expect(mdd?.trust).toBe("A");
    expect(mdd?.certified).toBe(true);
    expect(r.gates.some((g) => g.id === "oversize_zero")).toBe(true);
    expect(trustViolations(r)).toEqual([]);
  });
});
