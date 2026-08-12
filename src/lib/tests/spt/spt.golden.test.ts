import { describe, it, expect } from "vitest";
import { calcSpt } from "./calc";
import { SptRawSchema } from "./schema";
import { certifiedFields, trustViolations } from "../trust";
import type { SptIntervalResult } from "./calc";

const parse = (o: unknown) => SptRawSchema.parse(o);
const rows = (r: ReturnType<typeof calcSpt>) => r.summary.intervals as SptIntervalResult[];

/** فترة اختراق كاملة: ٣ زيادات × ١٥٠ مم. */
function full(depth: number, b1: number, b2: number, b3: number, extra: Record<string, unknown> = {}) {
  return {
    depth_from_m: depth,
    inc1: { blows: b1, pen_mm: 150 },
    inc2: { blows: b2, pen_mm: 150 },
    inc3: { blows: b3, pen_mm: 150 },
    ...extra,
  };
}

describe("SPT — ASTM D1586 (Tier A: تعريف N والرفض)", () => {
  it("N = الزيادة٢ + الزيادة٣ فقط — دقّة الاستقرار لا تُحتسب", () => {
    // 4 / 7 / 9 → N = 16 وليس 20. الخطأ الكلاسيكي هو جمع الثلاث زيادات.
    const r = calcSpt(parse({ intervals: [full(1.5, 4, 7, 9)] }));
    const iv = rows(r)[0];
    expect(iv.n_value).toBe(16);
    expect(iv.n_display).toBe("16");
    expect(iv.refusal).toBe(false);
    expect(iv.total_blows).toBe(20); // مجموع الضربات مسجَّل، لكنه ليس N
    expect(iv.driven_mm).toBe(300);
    expect(trustViolations(r)).toEqual([]);
  });

  it("الرفض عند ٥٠ ضربة في زيادة واحدة → يُبلَّغ «50/75mm» ولا تُعرَّف N", () => {
    const r = calcSpt(
      parse({
        intervals: [
          {
            depth_from_m: 6.0,
            inc1: { blows: 22, pen_mm: 150 },
            inc2: { blows: 38, pen_mm: 150 },
            inc3: { blows: 50, pen_mm: 75 }, // توقّف عند ٧٥ مم
          },
        ],
      }),
    );
    const iv = rows(r)[0];
    expect(iv.refusal).toBe(true);
    expect(iv.n_display).toBe("50/75mm");
    expect(iv.n_value).toBeNull(); // اختراق غير مكتمل ⇒ N غير معرّفة، لا رقم مُختلق
    expect(iv.refusal_reason_ar).toContain("٥٠ ضربة");
    expect(trustViolations(r)).toEqual([]);
  });

  it("الرفض عند ١٠٠ ضربة إجمالًا، وعند ١٠ ضربات بلا تقدّم", () => {
    const hundred = calcSpt(parse({ intervals: [full(9.0, 30, 35, 40)] })); // 105 إجمالًا
    expect(rows(hundred)[0].refusal).toBe(true);
    expect(rows(hundred)[0].refusal_reason_ar).toContain("١٠٠ ضربة");

    const noAdvance = calcSpt(
      parse({
        intervals: [
          {
            depth_from_m: 12.0,
            inc1: { blows: 25, pen_mm: 150 },
            inc2: { blows: 12, pen_mm: 0 }, // لا تقدّم إطلاقًا
            inc3: { blows: 0, pen_mm: 0 },
          },
        ],
      }),
    );
    expect(rows(noAdvance)[0].refusal).toBe(true);
    expect(rows(noAdvance)[0].refusal_reason_ar).toContain("بلا تقدّم");
  });

  it("فترة الرفض لا تُطالَب بالزيادة التي أوقفتها المواصفة نفسها", () => {
    // رُصد حيًّا على الإنتاج: جسّة بلغت الرفض عند ١٠٫٥ م ⇒ لا زيادة ثالثة أصلًا، ومع ذلك كانت
    // البوّابة تطلبها كخطأ فيتعطّل «إكمال الإدخال» — أي أن أي جسّة تصل صخرًا تصير غير قابلة للإنهاء.
    const r = calcSpt(
      parse({
        intervals: [
          full(9.0, 20, 28, 32),
          { depth_from_m: 10.5, inc1: { blows: 12, pen_mm: 150 }, inc2: { blows: 50, pen_mm: 75 } },
        ],
      }),
    );
    expect(rows(r)[1].refusal).toBe(true);
    expect(rows(r)[1].n_display).toBe("50/75mm");
    expect(r.gates.filter((g) => g.severity === "error")).toEqual([]);

    // وتبقى البوّابة تعمل حين تكون الفترة ناقصة **بلا** رفض — نقص إدخال حقيقي.
    const missing = calcSpt(parse({ intervals: [{ depth_from_m: 1.5, inc1: { blows: 4, pen_mm: 150 } }] }));
    expect(missing.gates.some((g) => g.id === "iv0_blows" && g.severity === "error")).toBe(true);
  });

  it("٥٠ ضربة في زيادة واحدة = رفض ولو اكتمل اختراقها — نصّ D1586 لا يشترط نقصًا", () => {
    const r = calcSpt(parse({ intervals: [full(7.5, 30, 50, 15)] }));
    expect(rows(r)[0].refusal).toBe(true);
    expect(rows(r)[0].refusal_reason_ar).toContain("٥٠ ضربة");
    // ومع ذلك تُبلَّغ N المقيسة فعلًا — الرفض توقيفٌ للتجربة لا محوٌ لقراءة تمّت.
    expect(rows(r)[0].n_value).toBe(65);
    expect(rows(r)[0].n_display).toBe("65");
  });

  it("مخالفة أبعاد الآخذة/المطرقة تُفتح بوّابة خطأ (D1586)", () => {
    const r = calcSpt(
      parse({ sampler_od_mm: 63, sampler_id_mm: 35, hammer_mass_kg: 50, hammer_drop_mm: 762, intervals: [full(1.5, 3, 5, 6)] }),
    );
    const ids = r.gates.filter((g) => g.severity === "error").map((g) => g.id);
    expect(ids).toContain("sampler_od");
    expect(ids).toContain("hammer_mass");
    expect(ids).not.toContain("sampler_id"); // ٣٥ مم مطابق
  });
});

describe("SPT — حدّ الثقة (Tier B لا يُحسب بلا مُدخله)", () => {
  it("بلا إعلان ER% لا يُحسب N60 ولا (N1)60 — ولا يُختلق ٦٠ ضمنيًّا", () => {
    const r = calcSpt(parse({ intervals: [full(1.5, 4, 7, 9)] }));
    expect(rows(r)[0].n60).toBeNull();
    expect(rows(r)[0].n1_60).toBeNull();
    expect(r.fields.find((f) => f.key === "n60_mean")).toBeUndefined();
    expect(r.gates.find((g) => g.id === "energy_ratio")?.passed).toBe(false);
    expect(trustViolations(r)).toEqual([]);
  });

  it("N60 = N·(ER/60)·C_B·C_S·C_R — Tier B ولا يظهر معتمدًا أبدًا", () => {
    // N=16، ER=45% ⇒ C_E=0.75؛ قضبان 1.95م ⇒ C_R=0.75؛ قطر 100مم ⇒ C_B=1.0؛ ببطانة ⇒ C_S=1.0
    // N60 = 16 × 0.75 × 0.75 = 9.0
    const r = calcSpt(
      parse({ energy_ratio_pct: 45, borehole_diameter_mm: 100, sampler_liner: "with_liner", intervals: [full(1.5, 4, 7, 9)] }),
    );
    expect(rows(r)[0].n60).toBeCloseTo(9.0, 5);
    const f = r.fields.find((x) => x.key === "n60_mean");
    expect(f?.trust).toBe("B");
    expect(f?.certified).toBeFalsy(); // بند Tier B لا يدخل شهادة أبدًا
    expect(trustViolations(r)).toEqual([]);
  });

  it("C_N = √(Pa/σ'v0) مسقوفة عند 1.7 — والسقف يعمل قرب السطح", () => {
    // عمق منتصف 1.725م، γ=18 ⇒ σ'v0 = 31.05 kPa ⇒ √(100/31.05)=1.795 > 1.7 ⇒ تُسقَّف
    const r = calcSpt(
      parse({ energy_ratio_pct: 60, unit_weight_kn_m3: 18, intervals: [full(1.5, 4, 7, 9)] }),
    );
    const iv = rows(r)[0];
    expect(iv.sigma_v0_eff_kpa).toBeCloseTo(31.1, 1);
    expect(iv.cn).toBe(1.7);
    // N60 = 16 × 1.0 × 0.75(C_R، قضبان 1.95م) = 12.0 ⇒ (N1)60 = 12.0 × 1.7 = 20.4
    expect(iv.n60).toBeCloseTo(12.0, 5);
    expect(iv.n1_60).toBeCloseTo(20.4, 5);
  });

  it("منسوب المياه يقلّل الإجهاد الفعّال (الوزن المغمور)", () => {
    // عمق منتصف 5.225م، منسوب مياه 2م، γ=18، γsat=20
    // σ' = 18×2 + (20−9.81)×3.225 = 36 + 32.86 = 68.86 kPa
    const r = calcSpt(
      parse({
        energy_ratio_pct: 60, unit_weight_kn_m3: 18, sat_unit_weight_kn_m3: 20, water_table_m: 2,
        intervals: [full(5.0, 6, 10, 12)],
      }),
    );
    expect(rows(r)[0].sigma_v0_eff_kpa).toBeCloseTo(68.9, 1);
  });
});

describe("SPT — الوصف والتحذيرات", () => {
  it("أوصاف الكثافة/القوام تتبع سلوك التربة المُعلن", () => {
    const r = calcSpt(
      parse({
        intervals: [
          full(1.5, 2, 3, 4, { soil_behavior: "granular" }),   // N=7 → سائبة
          full(3.0, 3, 5, 6, { soil_behavior: "cohesive" }),   // N=11 → قاسية
          full(4.5, 3, 5, 6),                                   // بلا إعلان → بلا وصف
        ],
      }),
    );
    const rr = rows(r);
    expect(rr[0].consistency_ar).toBe("سائبة");
    expect(rr[1].consistency_ar).toBe("قاسية");
    expect(rr[2].consistency_ar).toBeNull();
  });

  it("N ≤ ٨ يفتح تحذير اشتباه السبخة (SBC 303-AR-2024 §2) دون ادعاء تصنيف", () => {
    const r = calcSpt(parse({ intervals: [full(1.5, 1, 2, 3)] })); // N=5
    const g = r.gates.find((x) => x.id === "sbc_sabkha_watch");
    expect(g).toBeDefined();
    expect(g?.severity).toBe("info"); // استرشادي — لا يمنع ولا يعتمد
    // لكنه لا بدّ أن **يُعرَض**: ValidityGates يُخفي `info + passed:true` بوصفه فحصًا مرّ صامتًا.
    expect(g?.passed).toBe(false);
    expect(g?.labelAr).toContain("SBC 303-AR-2024");
    // ولا يُصدر حقلًا معتمدًا يدّعي «سبخة»
    expect(r.fields.some((f) => f.key.includes("sabkha"))).toBe(false);
  });

  it("SPT فحص توصيفي: passed = null، والقيم المعتمدة خام فقط", () => {
    const r = calcSpt(parse({ energy_ratio_pct: 60, intervals: [full(1.5, 4, 7, 9), full(3.0, 5, 9, 11)] }));
    expect(r.passed).toBeNull();
    const certified = r.fields.filter((f) => f.certified).map((f) => f.key);
    expect(certified).toEqual(["n_min", "n_max", "max_depth_m", "refusal_depth_m"]);
    expect(certified).not.toContain("n60_mean");
    // ولا يبلغ الشهادة إلا ما له قيمة: هذه الجسّة لم ترفض ⇒ يسقط عمق الرفض تلقائيًّا.
    expect(certifiedFields(r).map((f) => f.key)).toEqual(["n_min", "n_max", "max_depth_m"]);
    expect(r.fields.find((f) => f.key === "n_min")?.value).toBe(16);
    expect(r.fields.find((f) => f.key === "n_max")?.value).toBe(20);
    expect(trustViolations(r)).toEqual([]);
  });

  it("جسّة كلها رفض: لا N إطلاقًا — ومع ذلك تبقى لها نتيجة معتمدة صادقة", () => {
    // الحال الشائع في الدمام: صخر كلسي تحت الردم مباشرة. قبل الإصلاح كانت بوّابة الخطأ
    // تمنع «إكمال الإدخال»؛ وبعده يلزم ألّا تُصدَر شهادة خاوية من كل قيمة معتمدة.
    const r = calcSpt(
      parse({
        intervals: [
          { depth_from_m: 1.5, inc1: { blows: 35, pen_mm: 150 }, inc2: { blows: 50, pen_mm: 40 } },
          { depth_from_m: 3.0, inc1: { blows: 50, pen_mm: 60 } },
        ],
      }),
    );
    expect(r.fields.find((f) => f.key === "n_min")?.value).toBeNull();
    expect(r.fields.find((f) => f.key === "n_max")?.value).toBeNull();
    expect(r.gates.filter((g) => g.severity === "error")).toEqual([]); // قابلة للإكمال

    // ما يبقى معتمدًا: أقصى عمق مختبَر وعمق الرفض — وكلاهما Tier A بنصّ D1586.
    const keys = certifiedFields(r).map((f) => f.key);
    expect(keys).toEqual(["max_depth_m", "refusal_depth_m"]);
    expect(r.fields.find((f) => f.key === "refusal_depth_m")?.value).toBe(1.5);
    expect(trustViolations(r)).toEqual([]);
  });

  it("الاسترجاع يُحسب من طول الآخذة ٤٥٠ مم", () => {
    const r = calcSpt(parse({ intervals: [full(1.5, 4, 7, 9, { recovery_mm: 315 })] }));
    expect(rows(r)[0].recovery_pct).toBe(70);
  });
});
