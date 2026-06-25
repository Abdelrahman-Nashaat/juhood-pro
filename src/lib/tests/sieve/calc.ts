import { pct, roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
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

  // fineness modulus (aggregate)
  let fm: number | null = null;
  if (raw.mode === "aggregate") {
    let s = 0, found = 0;
    for (const t of table) {
      if (FM_SIEVES.some((d) => near(d, t.opening_mm))) { s += t.cum_retained; found++; }
    }
    if (found > 0) fm = s / 100;
  }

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
  if (fm != null) fields.push({ key: "fm", labelAr: "معامل النعومة FM", value: roundTo(fm, 2), trust: "A", citation: CITE_FM, certified: true });

  const summary = {
    mode: raw.mode, standard: raw.standard, total_mass_g: total,
    table: table.map((t) => ({ ...t, pct_retained: roundTo(t.pct_retained, 2), cum_retained: roundTo(t.cum_retained, 2), pct_passing: roundTo(t.pct_passing, 2) })),
    d10: mm3(d10), d30: mm3(d30), d60: mm3(d60),
    cu: cu == null ? null : roundTo(cu, 2), cc: cc == null ? null : roundTo(cc, 2),
    gravel: gravel == null ? null : roundTo(gravel, 1), sand: sand == null ? null : roundTo(sand, 1), fines: fines == null ? null : roundTo(fines, 1),
    fineness_modulus: fm == null ? null : roundTo(fm, 2),
    citations: { gradation: CITE_GRAD, d: CITE_D, fractions: CITE_FRAC, fm: CITE_FM },
  };

  return { fields, summary, gates, passed: null };
}
