import { pct, roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import { allSpecs } from "./schema";
import type { SieveRaw } from "./schema";

const CITE_GRAD = "Rp=M_i/M_total×100; %passing P=100−Σ%retained — ASTM C136 / D6913; UTA & Univ. of Memphis CIVL-1101 lab manuals (worked example reproduced).";
const CITE_D = "D10/D30/D60 by log-linear interpolation Dx=d1·(d2/d1)^((Px−P1)/(P2−P1)); Cu=D60/D10; Cc=D30²/(D10·D60) — ASTM D2487; Memphis CIVL-1101 (Cu=2.94, Cc=1.21).";
const CITE_FRAC = "Fractions per ASTM D2487: gravel 75–4.75 mm, sand 4.75–0.075 mm, fines <0.075 mm.";
const CITE_FM = "Fineness modulus FM = Σ(cumulative %retained on standard sieves)/100 — ASTM C136.";

// Standard sieve openings (mm) used by the fineness-modulus sum.
const FM_SIEVES = [0.15, 0.30, 0.60, 1.18, 2.36, 4.75, 9.5, 19.0, 37.5, 75.0, 150.0];
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Diameter (mm) at a target percent-finer Px, by log-linear interpolation. null if not bracketed. */
function diameterAt(asc: { d: number; p: number }[], px: number): number | null {
  for (let i = 0; i < asc.length - 1; i++) {
    const lo = asc[i], hi = asc[i + 1];
    if (px >= lo.p && px <= hi.p && hi.p > lo.p && lo.d > 0) {
      const f = (px - lo.p) / (hi.p - lo.p);
      return lo.d * Math.pow(hi.d / lo.d, f);
    }
  }
  return null;
}

/** Percent finer at a target opening (mm): exact if a sieve matches, else log-linear interpolation. */
function passingAt(asc: { d: number; p: number }[], dTarget: number): number | null {
  const exact = asc.find((x) => near(x.d, dTarget));
  if (exact) return exact.p;
  for (let i = 0; i < asc.length - 1; i++) {
    const lo = asc[i], hi = asc[i + 1];
    if (dTarget >= lo.d && dTarget <= hi.d && hi.d > lo.d && lo.d > 0) {
      const f = (Math.log10(dTarget) - Math.log10(lo.d)) / (Math.log10(hi.d) - Math.log10(lo.d));
      return lo.p + f * (hi.p - lo.p);
    }
  }
  return null;
}

export function calcSieve(raw: SieveRaw): CalcResult {
  const gates: ValidityGate[] = [];
  const sumRetained = raw.sieves.reduce((s, r) => s + r.mass_retained_g, 0);
  const total = raw.total_mass_g ?? sumRetained;

  // coarse→fine table with cumulative retained + percent passing
  const sorted = [...raw.sieves].sort((a, b) => b.opening_mm - a.opening_mm);
  let cum = 0;
  const table = sorted.map((s) => {
    const rp = total > 0 ? pct(s.mass_retained_g, total) : 0;
    cum += rp;
    return { label: s.label || "", opening_mm: s.opening_mm, retained_g: s.mass_retained_g, pct_retained: rp, cum_retained: cum, pct_passing: 100 - cum };
  });

  // ascending (opening>0, percent finer) for interpolation
  const asc = table.filter((t) => t.opening_mm > 0).map((t) => ({ d: t.opening_mm, p: t.pct_passing })).sort((a, b) => a.d - b.d);

  const d10 = diameterAt(asc, 10), d30 = diameterAt(asc, 30), d60 = diameterAt(asc, 60);
  const cu = d10 && d60 ? d60 / d10 : null;
  const cc = d10 && d30 && d60 ? (d30 * d30) / (d10 * d60) : null;

  const pFines = passingAt(asc, 0.075);
  const pNo4 = passingAt(asc, 4.75);
  const fines = pFines;
  const sand = pFines != null && pNo4 != null ? pNo4 - pFines : null;
  const gravel = pNo4 != null ? 100 - pNo4 : null;

  // D2487 defines gravel as 75–4.75 mm on the minus-75 mm basis: cobbles in the nest would
  // silently inflate the certified gravel % and distort classification.
  const p75 = passingAt(asc, 75);
  if (p75 != null && p75 < 100 - 0.05) {
    gates.push({ id: "cobbles", labelAr: `توجد حبيبات أكبر من 75 مم (المار عند 75 مم ≈ ${roundTo(p75, 1)}%) — تُعرَّف نسب الحصى/الرمل والتصنيف على أساس الجزء الأصغر من 75 مم (D2487)، فاستبعد الحصى الكبير قبل الاعتماد على النسب في التصنيف`, severity: "warning", passed: false });
  }

  // Fineness modulus (aggregate). ASTM C136 defines FM over the FULL standard series —
  // a missing intermediate sieve silently understates FM, so absent terms are estimated by
  // log-linear interpolation and the result downgraded to a flagged Tier-B estimate.
  let fm: number | null = null;
  let fmComplete = true;
  if (raw.mode === "aggregate") {
    const withOpen = table.filter((t) => t.opening_mm > 0);
    const anyFmSieve = table.some((t) => FM_SIEVES.some((d) => near(d, t.opening_mm)));
    if (withOpen.length && anyFmSieve) {
      const maxOpen = withOpen[0].opening_mm; // table is sorted coarse→fine
      const topPassing = withOpen[0].pct_passing;
      let s = 0;
      const missing: string[] = [];
      for (const d of FM_SIEVES) {
        if (d <= maxOpen + 1e-6) {
          const row = table.find((t) => near(t.opening_mm, d));
          if (row) {
            s += row.cum_retained;
          } else {
            missing.push(`${d}`);
            const p = passingAt(asc, d);
            if (p != null) s += 100 - p; // estimated term
          }
        } else if (topPassing < 100 - 1e-9) {
          // material is retained on the top sieve — the standard FM sieves above it are unknowable
          missing.push(`> ${maxOpen}`);
          break;
        }
      }
      fm = s / 100;
      fmComplete = missing.length === 0;
      if (!fmComplete) {
        gates.push({ id: "fm_series", labelAr: `عقدة المناخل لا تشمل كامل سلسلة معامل النعومة القياسية (ASTM C136) — المفقود (mm): ${missing.join("، ")} — قيمة FM تقديرية`, severity: "warning", passed: false });
      }
    }
  }

  /*
   * ‏**مغلَّفات المواصفة** — واحدٌ أو أكثر. كلُّ نقطةٍ معلنة يجب أن تحقّق min ≤ ٪المار ≤ max،
   * ‏وهو معيارُ قبولٍ للمشروع ⇒ يقود `passed`. والعيّنةُ لا تُعدّ مطابقة إلّا إذا طابقت
   * ‏**كلَّ** المغلَّفات المعلنة: مطابقةٌ لواحدٍ ومخالفةٌ لآخر ليست مطابقة.
   */
  let specOk: boolean | null = null;
  type SpecPointResult = { opening_mm: number; passing: number | null; min: number | null; max: number | null; ok: boolean | null };
  const specSets: { name: string | null; ok: boolean | null; points: SpecPointResult[] }[] = [];
  const declaredSpecs = allSpecs(raw);

  for (const [si, spec] of declaredSpecs.entries()) {
    const points: SpecPointResult[] = [];
    let anyEvaluated = false, allOk = true, anyUnevaluated = false;
    const tag = spec.name ? ` «${spec.name}»` : declaredSpecs.length > 1 ? ` (${si + 1})` : "";
    /*
     * ‏معرّف البوابة يبقى `spec_…` حين يكون المغلَّف واحدًا — وهو حالُ كلّ فحصٍ محفوظ اليوم.
     * ‏تغييرُه إلى `spec0_…` كان سيُيتِّم مقارناتٍ قائمةً على المعرّف بلا خطأ — فتصمت بوابةٌ كانت تتكلّم.
     */
    const gid = declaredSpecs.length > 1 ? `spec${si}` : "spec";

    for (const pt of spec.envelope) {
      const min = pt.min_passing ?? null, max = pt.max_passing ?? null;
      if (min == null && max == null) continue;
      if (min != null && max != null && min > max) {
        // ‏عمودان معكوسان يُرسِبان كلَّ نقطة — يُرفض التقييم بدل إصدار حكمٍ كاذب.
        gates.push({ id: `${gid}_inv_${pt.opening_mm}`, labelAr: `حدود المواصفة${tag} عند منخل ${pt.opening_mm} مم معكوسة (الأدنى ${min}% أكبر من الأقصى ${max}%) — صحّح الإدخال`, severity: "error", passed: false });
        points.push({ opening_mm: pt.opening_mm, passing: null, min, max, ok: null });
        continue;
      }
      const p = passingAt(asc, pt.opening_mm);
      if (p == null) {
        anyUnevaluated = true;
        points.push({ opening_mm: pt.opening_mm, passing: null, min, max, ok: null });
        continue;
      }
      // ‏الحكم على المار **المُبلَّغ** (خانة عشرية واحدة) ليطابق الجدولَ المعتمد نفسه.
      const pr = roundTo(p, 1);
      const ok = (min == null || pr >= min - 1e-9) && (max == null || pr <= max + 1e-9);
      anyEvaluated = true;
      if (!ok) allOk = false;
      points.push({ opening_mm: pt.opening_mm, passing: pr, min, max, ok });
    }

    const setOk = anyEvaluated ? allOk : null;
    specSets.push({ name: spec.name, ok: setOk, points });

    if (anyUnevaluated) {
      gates.push({ id: `${gid}_range`, labelAr: `بعض نقاط المواصفة${tag} خارج نطاق عقدة المناخل — لم تُقيَّم (أضف المناخل المناسبة)`, severity: "warning", passed: false });
    }
    if (setOk === false) {
      const bad = points.filter((x) => x.ok === false).map((x) => `${x.opening_mm} مم (المار ${x.passing}%)`);
      gates.push({ id: `${gid}_envelope`, labelAr: `التدرّج خارج حدود المواصفة${tag} عند: ${bad.join("، ")}`, severity: "warning", passed: false });
    }
  }

  const evaluated = specSets.filter((s) => s.ok != null);
  if (evaluated.length) specOk = evaluated.every((s) => s.ok === true);

  // ‏الشكل القديم يبقى في الملخّص كما هو — التقارير والمخطّطات المحفوظة تقرؤه.
  const specResults = specSets[0]?.points ?? [];

  // gates
  if (raw.total_mass_g != null) {
    const loss = Math.abs(pct(raw.total_mass_g - sumRetained, raw.total_mass_g));
    if (loss > 0.3) gates.push({ id: "mass_balance", labelAr: `فقد الكتلة ${roundTo(loss, 2)}% يتجاوز حد 0.3% (ASTM C136) — لا تُعتمد النتائج`, severity: "error", passed: false });
  }
  if (!d10 || !d60) gates.push({ id: "d_values", labelAr: "تعذّر استيفاء D10/D60 ضمن نطاق المناخل (قد يلزم التحليل بالهيدروميتر للجزء الناعم)", severity: "warning", passed: false });
  if (cc != null && d10 && d60) {
    // sanity: Cc should be within a physical band for graded soils
    if (cc < 0 || cc > 50) gates.push({ id: "cc_sanity", labelAr: "قيمة Cc خارج النطاق الفيزيائي — راجع البيانات", severity: "warning", passed: false });
  }

  const mm3 = (v: number | null) => (v == null ? null : roundTo(v, 3));
  const fields: ComputedField[] = [
    { key: "d10", labelAr: "المقاس الفعّال D10", value: mm3(d10), unit: "mm", trust: "A", citation: CITE_D, certified: true },
    { key: "d30", labelAr: "D30", value: mm3(d30), unit: "mm", trust: "A", citation: CITE_D, certified: true },
    { key: "d60", labelAr: "D60", value: mm3(d60), unit: "mm", trust: "A", citation: CITE_D, certified: true },
    { key: "cu", labelAr: "معامل الانتظام Cu", value: cu == null ? null : roundTo(cu, 2), trust: "A", citation: CITE_D, certified: true },
    { key: "cc", labelAr: "معامل التدرّج Cc", value: cc == null ? null : roundTo(cc, 2), trust: "A", citation: CITE_D, certified: true },
    { key: "gravel", labelAr: "% الحصى (Gravel)", value: gravel == null ? null : roundTo(gravel, 1), unit: "%", trust: "A", citation: CITE_FRAC, certified: true },
    { key: "sand", labelAr: "% الرمل (Sand)", value: sand == null ? null : roundTo(sand, 1), unit: "%", trust: "A", citation: CITE_FRAC, certified: true },
    { key: "fines", labelAr: "% الناعم (<0.075mm)", value: fines == null ? null : roundTo(fines, 1), unit: "%", trust: "A", citation: CITE_FRAC, certified: true },
  ];
  if (fm != null) fields.push({ key: "fm", labelAr: "معامل النعومة FM", value: roundTo(fm, 2), trust: fmComplete ? "A" : "B", citation: CITE_FM, certified: fmComplete, note: fmComplete ? undefined : "تقديري — سلسلة مناخل FM غير مكتملة" });
  if (specOk != null) fields.push({
    key: "spec_compliance",
    labelAr: declaredSpecs.length > 1
      ? `مطابقة التدرّج للمواصفات (${declaredSpecs.length})`
      : `مطابقة التدرّج للمواصفة${declaredSpecs[0]?.name ? ` «${declaredSpecs[0].name}»` : ""}`,
    value: specOk ? "مطابق" : "غير مطابق",
    trust: "A",
    citation: "مقارنة حسابية مباشرة: حدود المواصفة (min/max % مار) مقابل منحنى التدرّج المقاس — حدود المشروع حسب إدخال المختبر.",
    certified: true,
  });

  const summary = {
    mode: raw.mode, standard: raw.standard, total_mass_g: total,
    table: table.map((t) => ({ ...t, pct_retained: roundTo(t.pct_retained, 2), cum_retained: roundTo(t.cum_retained, 2), pct_passing: roundTo(t.pct_passing, 2) })),
    d10: mm3(d10), d30: mm3(d30), d60: mm3(d60),
    cu: cu == null ? null : roundTo(cu, 2), cc: cc == null ? null : roundTo(cc, 2),
    gravel: gravel == null ? null : roundTo(gravel, 1), sand: sand == null ? null : roundTo(sand, 1), fines: fines == null ? null : roundTo(fines, 1),
    fineness_modulus: fm == null ? null : roundTo(fm, 2),
    spec_name: declaredSpecs[0]?.name ?? null,
    spec_envelope: declaredSpecs[0]?.envelope ?? null,
    /** ‏كلُّ المغلَّفات بنتائجها — يقرؤها المخطّط والتقرير لعرضها معًا. */
    spec_sets: specSets.length ? specSets : null,
    spec_envelopes: declaredSpecs.length ? declaredSpecs : null,
    spec_results: specResults.length ? specResults : null,
    spec_ok: specOk,
    citations: { gradation: CITE_GRAD, d: CITE_D, fractions: CITE_FRAC, fm: CITE_FM },
  };

  return { fields, summary, gates, passed: specOk };
}
