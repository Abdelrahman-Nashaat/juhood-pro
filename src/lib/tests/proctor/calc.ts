import { pct, roundTo } from "../num";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { ProctorRaw } from "./schema";

// Primary-source citations (see _spec_source/benchmark/verified-formulas.md + workflow-verification-raw.json).
const CITE_DENSITY = "ρd = ρt/(1+w/100); ρt = M/V — WSDOT/WAQTC FOP for AASHTO T99/T180 (worked example 2038→1831 kg/m³ reproduced).";
const CITE_PEAK = "MDD/OMC = peak of the moisture–dry-density curve (quadratic least-squares vertex, OMC=−b/2a). ASTM D698/D1557, AASHTO T99/T180 (smooth-curve peak); LSQ is the computational implementation.";
const CITE_ZAV = "Zero-air-voids ρ_zav = Gs·ρw/(1+w·Gs/100); saturation lines ρd = Gs·ρw/(1+w·Gs/(100·S)) — Das, Principles of Geotechnical Engineering; CE340 lab manual.";
const CITE_ENERGY = "E = N_layers·N_blows·W_hammer·h_drop / V_mold — WAQTC IPD-02 FOP (T99=592, T180=2693 kN·m/m³).";
const CITE_D4718 = "Oversize: MDD_corr = 100/(Pf/ρf + Pc/k), k=ρw·Gsb; OMC_corr = (wf·Pf + wc·Pc)/100 — AASHTO T224 / ASTM D4718; WAQTC FOP Annex A (worked example 2048 kg/m³, 10.2%).";
const CITE_RC = "RC = 100·ρd,field/MDD — USDA-NRCS ETN-4 / standard QC practice.";

const G = 9.80665;

/** Quadratic least-squares fit y=a x²+b x+c via the normal equations (3×3 Gaussian elimination). */
function quadraticFit(pts: { x: number; y: number }[]): { a: number; b: number; c: number } | null {
  const n = pts.length;
  if (n < 3) return null;
  let Sx = 0, Sx2 = 0, Sx3 = 0, Sx4 = 0, Sy = 0, Sxy = 0, Sx2y = 0;
  for (const { x, y } of pts) {
    Sx += x; Sx2 += x * x; Sx3 += x ** 3; Sx4 += x ** 4;
    Sy += y; Sxy += x * y; Sx2y += x * x * y;
  }
  const M = [
    [Sx4, Sx3, Sx2, Sx2y],
    [Sx3, Sx2, Sx, Sxy],
    [Sx2, Sx, n, Sy],
  ];
  for (let c = 0; c < 3; c++) {
    let mx = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[mx][c])) mx = r;
    [M[c], M[mx]] = [M[mx], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) return null;
    for (let r = c + 1; r < 3; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= 3; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    let s = M[i][3];
    for (let k = i + 1; k < 3; k++) s -= M[i][k] * x[k];
    x[i] = s / M[i][i];
  }
  return { a: x[0], b: x[1], c: x[2] };
}

const zav = (w: number, gs: number, s = 1) => gs / (1 + (w * gs) / (100 * s));

export function calcProctor(raw: ProctorRaw): CalcResult {
  const gs = raw.gs ?? 2.70;
  const V = raw.mold_volume_cm3;
  const gates: ValidityGate[] = [];

  const pts = raw.points.map((p, i) => {
    const rt = (p.mold_soil_mass_g - raw.mold_mass_g) / V;          // wet density g/cm³
    const ms = p.m_cs - p.m_c;                                       // dry solids
    let w = ms > 0 ? pct(p.m_cws - p.m_cs, ms) : NaN;               // water content %
    if (!(ms > 0)) gates.push({ id: `pt_${i}_w`, labelAr: `النقطة ${i + 1}: كتلة المادة الجافة غير موجبة (M_cs > M_c)`, severity: "error", passed: false });
    else if (p.m_cws < p.m_cs) {
      gates.push({ id: `pt_${i}_negw`, labelAr: `النقطة ${i + 1}: كتلة الماء سالبة (M_cws أقل من M_cs) — مستحيل فيزيائيًا، استُبعدت النقطة`, severity: "error", passed: false });
      w = NaN;
    }
    if (!(rt > 0)) gates.push({ id: `pt_${i}_rt`, labelAr: `النقطة ${i + 1}: كتلة القالب+التربة لا تتجاوز كتلة القالب — كثافة رطبة غير موجبة، استُبعدت النقطة`, severity: "error", passed: false });
    const rd = Number.isFinite(w) && rt > 0 ? rt / (1 + w / 100) : NaN; // dry density g/cm³
    if (Number.isFinite(rd) && rd > zav(w, gs) + 1e-6) {
      gates.push({ id: `pt_${i}_zav`, labelAr: `النقطة ${i + 1}: الكثافة الجافة تتجاوز خط انعدام الهواء (مستحيل فيزيائيًا) — راجع القراءات أو Gs`, severity: "error", passed: false });
    }
    return { rt, w, rd };
  });

  const valid = pts.filter((p) => Number.isFinite(p.w) && Number.isFinite(p.rd)) as { rt: number; w: number; rd: number }[];
  if (valid.length < 4) gates.push({ id: "points", labelAr: `يتطلب ASTM D698/D1557 أربع نقاط صالحة على الأقل حول الأمثل؛ المتوفر ${valid.length}` + (valid.length === 3 ? " — النتائج تقديرية (Tier B) وغير قابلة للاعتماد" : ""), severity: valid.length < 3 ? "error" : "warning", passed: false });

  // MDD / OMC via quadratic peak
  const fit = quadraticFit(valid.map((p) => ({ x: p.w, y: p.rd })));
  const ws = valid.map((p) => p.w);
  const wMin = Math.min(...ws), wMax = Math.max(...ws);
  let mdd: number | null = null, omc: number | null = null, curveValid = false;
  if (fit && fit.a < 0) {
    const vx = -fit.b / (2 * fit.a);
    if (vx >= wMin && vx <= wMax) {
      omc = vx; mdd = fit.c - (fit.b * fit.b) / (4 * fit.a); curveValid = true;
    }
  }
  if (!curveValid && valid.length) {
    // fallback: best measured point (Tier B — flagged)
    const best = valid.reduce((a, b) => (b.rd > a.rd ? b : a));
    mdd = best.rd; omc = best.w;
    // When RC is the deliverable (compaction QC), an estimated MDD must block finalize — not just warn.
    const rcRequested = raw.field_dry_density != null && raw.required_rc_percent != null;
    gates.push({ id: "curve", labelAr: "تعذّر إيجاد قمة منحنى صالحة (الأمثل خارج نطاق القراءات أو المنحنى غير مقعّر) — القيم المعروضة تقديرية من أعلى نقطة مقيسة" + (rcRequested ? "، ولا يمكن اعتماد نسبة الدك النسبية (RC) عليها" : ""), severity: rcRequested ? "error" : "warning", passed: false });
  }
  // D698/D1557 minimum dataset: a 3-point exact parabola has zero redundancy — the peak is
  // geometrically valid but below the standard's minimum, so it stays Tier B (uncertifiable).
  const certifiable = curveValid && valid.length >= 4;

  // Compactive energy (kN·m/m³)
  const Wkn = (raw.hammer_mass_kg * G) / 1000;
  const Vm3 = V * 1e-6;
  const energy = (raw.layers * raw.blows * Wkn * raw.drop_m) / Vm3;

  // Oversize (D4718) — pc=0 means "no oversize fraction": the uncorrected MDD/OMC stay authoritative.
  const hasOversize = raw.oversize != null && raw.oversize.pc_percent > 0 && raw.oversize.pc_percent < 100;
  let mddCorr: number | null = null, omcCorr: number | null = null;
  if (hasOversize && raw.oversize && mdd != null && omc != null) {
    const { pc_percent: pc, gsb_coarse, wc_percent: wc } = raw.oversize;
    const pf = 100 - pc, k = gsb_coarse; // g/cm³ (ρw=1)
    mddCorr = 100 / (pf / mdd + pc / k);
    omcCorr = (omc * pf + wc * pc) / 100;
    if (pc > 30) gates.push({ id: "oversize", labelAr: `نسبة الحبيبات الخشنة ${pc}% تتجاوز حدود تطبيق تصحيح D4718/T224 (~30%) — قد يبالغ التصحيح`, severity: "warning", passed: false });
  } else if (raw.oversize && !hasOversize) {
    gates.push({ id: "oversize_zero", labelAr: "تصحيح D4718 مفعّل لكن نسبة الحبيبات الخشنة 0% — اعتُمدت القيم غير المصحّحة", severity: "warning", passed: true });
  }

  // Relative compaction — never certified against a Tier-B (invalid-curve) MDD.
  const refMdd = mddCorr ?? mdd;
  let rc: number | null = null, passed: boolean | null = null;
  if (raw.field_dry_density && refMdd) {
    rc = pct(raw.field_dry_density, refMdd);
    // Pass/fail on the REPORTED (rounded) RC so the verdict matches the certified number.
    // A verdict from an estimated MDD would leak into the certificate snapshot — withhold it.
    if (raw.required_rc_percent && certifiable) passed = roundTo(rc, 1) >= raw.required_rc_percent;
  }

  // chart data
  const curve: { w: number; d: number }[] = [];
  if (fit) for (let w = wMin - 2; w <= wMax + 2; w += 0.2) curve.push({ w: roundTo(w, 2), d: roundTo(fit.a * w * w + fit.b * w + fit.c, 4) });
  const satLines = (raw.saturation_lines ?? [1.0]).map((s) => ({
    s, line: curve.length ? curve.map((c) => ({ w: c.w, d: roundTo(zav(c.w, gs, s), 4) })) : [],
  }));

  const dd3 = (v: number | null) => (v == null ? null : roundTo(v, 3));
  const estNote = curveValid ? "تقديري — أقل من 4 نقاط صالحة (يتطلب D698/D1557 أربعًا)" : "تقديري — قمة منحنى غير صالحة";
  const fields: ComputedField[] = [
    { key: "mdd", labelAr: "أقصى كثافة جافة (MDD)", labelEn: "Max Dry Density", value: dd3(mdd), unit: "g/cm³", trust: certifiable ? "A" : "B", citation: CITE_PEAK, certified: !hasOversize && certifiable, note: certifiable ? undefined : estNote },
    { key: "omc", labelAr: "المحتوى الرطوبي الأمثل (OMC)", labelEn: "Optimum Moisture", value: omc == null ? null : roundTo(omc, 1), unit: "%", trust: certifiable ? "A" : "B", citation: CITE_PEAK, certified: !hasOversize && certifiable, note: certifiable ? undefined : estNote },
    { key: "energy", labelAr: "طاقة الدك", labelEn: "Compactive energy", value: roundTo(energy, 0), unit: "kN·m/m³", trust: "A", citation: CITE_ENERGY },
  ];
  if (mddCorr != null) fields.push({ key: "mdd_corr", labelAr: "MDD مصحّحة للحبيبات الخشنة (D4718)", value: dd3(mddCorr), unit: "g/cm³", trust: certifiable ? "A" : "B", citation: CITE_D4718, certified: certifiable, note: certifiable ? undefined : "تقديري — محسوبة من MDD تقديرية" });
  if (omcCorr != null) fields.push({ key: "omc_corr", labelAr: "OMC مصحّحة (D4718)", value: roundTo(omcCorr, 1), unit: "%", trust: certifiable ? "A" : "B", citation: CITE_D4718, certified: certifiable, note: certifiable ? undefined : "تقديري — محسوبة من OMC تقديرية" });
  if (rc != null) fields.push({ key: "rc", labelAr: "نسبة الدك النسبية (RC)", value: roundTo(rc, 1), unit: "%", trust: certifiable ? "A" : "B", citation: CITE_RC, certified: certifiable, note: !certifiable ? "تقديري — محسوبة من MDD تقديرية" : passed == null ? undefined : passed ? "مطابق" : "غير مطابق للحد المطلوب" });

  const summary = {
    // curveValid here means "referenceable as Tier A": geometric peak + the D698 minimum
    // dataset. The MDD provenance guard (actions/tests.ts) and proctorRefs filter read it.
    gs, method: raw.method, energy: roundTo(energy, 0), curveValid: certifiable,
    mdd: dd3(mdd), omc: omc == null ? null : roundTo(omc, 1),
    mdd_corrected: dd3(mddCorr), omc_corrected: omcCorr == null ? null : roundTo(omcCorr, 1),
    rc: rc == null ? null : roundTo(rc, 1),
    points: valid.map((p) => ({ w: roundTo(p.w, 1), rt: roundTo(p.rt, 3), rd: roundTo(p.rd, 3), zav: roundTo(zav(p.w, gs), 3) })),
    fit: fit ? { a: fit.a, b: fit.b, c: fit.c } : null,
    curve, saturation_lines: satLines,
    citations: { density: CITE_DENSITY, peak: CITE_PEAK, zav: CITE_ZAV, energy: CITE_ENERGY, d4718: CITE_D4718, rc: CITE_RC },
  };

  return { fields, summary, gates, passed };
}

export { quadraticFit };
