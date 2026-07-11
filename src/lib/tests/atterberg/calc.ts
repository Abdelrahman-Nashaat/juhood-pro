import { mean, pct, roundTo } from "../num";
import { aLine, classifySoil } from "../classification";
import type { CalcResult, ComputedField, ValidityGate } from "../types";
import type { AtterbergRaw } from "./schema";

const CITE_LL = "ASTM D4318 §12 (multipoint flow line, LL at 25 blows) / §14 (one-point LL=w·(N/25)^0.121, Table 1). Verified vs D4318 full text.";
const CITE_PI = "PI = LL − PL (whole numbers); NP if PL ≥ LL — ASTM D4318 §18.";
const CITE_FI = "Flow index I_f = slope of w vs log10(N) — Das, Principles of Geotechnical Engineering (textbook; not in D4318).";
const CITE_CLASS = "USCS — ASTM D2487 Table 1; AASHTO — M145 (GI). See classification engine.";

const waterContent = (m_c: number, m_cws: number, m_cs: number) => (m_cs - m_c > 0 ? pct(m_cws - m_cs, m_cs - m_c) : NaN);

/** Least-squares line y = m·x + b. */
function linfit(pts: { x: number; y: number }[]): { m: number; b: number } | null {
  const n = pts.length;
  if (n < 2) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (const { x, y } of pts) { sx += x; sy += y; sxx += x * x; sxy += x * y; }
  const d = n * sxx - sx * sx;
  if (Math.abs(d) < 1e-12) return null;
  const m = (n * sxy - sx * sy) / d;
  return { m, b: (sy - m * sx) / n };
}

export function calcAtterberg(raw: AtterbergRaw): CalcResult {
  const gates: ValidityGate[] = [];
  const method = raw.ll_method ?? "A";

  // Non-physical mass relations are blocking errors (same policy as the moisture module):
  // the trial is excluded from the computation and finalize is blocked until corrected.
  const trialW = (t: { m_c: number; m_cws: number; m_cs: number }, kind: "ll" | "pl", i: number) => {
    const nameAr = kind === "ll" ? "حد السيولة" : "حد اللدونة";
    const ms = t.m_cs - t.m_c;
    if (!(ms > 0)) {
      gates.push({ id: `${kind}_${i}_ms`, labelAr: `تجربة ${nameAr} ${i + 1}: كتلة المادة الجافة غير موجبة (M_cs ≤ M_c) — استُبعدت`, severity: "error", passed: false });
      return NaN;
    }
    if (t.m_cws < t.m_cs) {
      gates.push({ id: `${kind}_${i}_negw`, labelAr: `تجربة ${nameAr} ${i + 1}: كتلة الماء سالبة (M_cws أقل من M_cs) — مستحيل فيزيائيًا، استُبعدت`, severity: "error", passed: false });
      return NaN;
    }
    return waterContent(t.m_c, t.m_cws, t.m_cs);
  };

  const llTrials = raw.ll_trials.map((t, i) => ({ blows: t.blows, w: trialW(t, "ll", i) })).filter((t) => Number.isFinite(t.w));
  const plW = raw.pl_trials.map((t, i) => trialW(t, "pl", i)).filter((w) => Number.isFinite(w));

  // Liquid limit
  let llRaw: number | null = null, flowIndex: number | null = null, flowFit: { m: number; b: number } | null = null;
  if (method === "A") {
    if (llTrials.length < 3) gates.push({ id: "ll_trials", labelAr: `تتطلب الطريقة المتعددة النقاط (D4318 §11) ثلاث تجارب صالحة على الأقل ضمن نطاقات الضربات 15–25 و20–30 و25–35؛ المتوفر ${llTrials.length}`, severity: "error", passed: false });
    for (const t of llTrials) {
      if (t.blows < 15 || t.blows > 35) gates.push({ id: `ll_n_${t.blows}`, labelAr: `عدد الضربات ${t.blows} خارج نطاق D4318 (‏15–35) للطريقة المتعددة النقاط — يُنصح بإعادة التجربة`, severity: "warning", passed: false });
    }
    flowFit = linfit(llTrials.map((t) => ({ x: Math.log10(t.blows), y: t.w })));
    if (flowFit) { llRaw = flowFit.m * Math.log10(25) + flowFit.b; flowIndex = -flowFit.m; }
  } else {
    // one-point
    const lls = llTrials.map((t) => {
      if (t.blows < 20 || t.blows > 30) gates.push({ id: `ll_n_${t.blows}`, labelAr: `طريقة النقطة الواحدة (D4318 §14) صالحة فقط للضربات 20–30 (المُدخل ${t.blows}) — لا يمكن اعتماد النتيجة`, severity: "error", passed: false });
      return t.w * Math.pow(t.blows / 25, 0.121);
    });
    if (lls.length < 2) gates.push({ id: "ll_onepoint_trials", labelAr: `تتطلب طريقة النقطة الواحدة (D4318 §14) تجربتين متفقتين خلال 1%؛ المتوفر ${lls.length}`, severity: "error", passed: false });
    if (lls.length >= 2 && Math.max(...lls) - Math.min(...lls) > 1) gates.push({ id: "ll_agree", labelAr: "تجربتا حد السيولة تختلفان بأكثر من 1% — يتطلب D4318 §14 إعادة الاختبار", severity: "error", passed: false });
    if (lls.length) llRaw = mean(lls);
  }
  const LL = llRaw == null ? null : Math.round(llRaw);

  // Plastic limit
  if (plW.length >= 2 && Math.max(...plW) - Math.min(...plW) > 1.4) gates.push({ id: "pl_agree", labelAr: "تجربتا حد اللدونة تختلفان بأكثر من 1.4% — يُعاد الاختبار", severity: "warning", passed: false });
  const PL = plW.length ? Math.round(mean(plW)) : null;

  // Plasticity index / NP
  const np = LL == null || PL == null || PL >= LL;
  const PI = np ? null : LL! - PL!;

  // Classification (optional, when gradation present).
  // NP soils classify too (D2487 silty fines / M145 A-3 require PI=0) — ll/pi fall back to 0 for that path.
  // Guard: an NP verdict must rest on at least one valid trial (all-NaN garbage input must not classify as NP).
  const npEvidence = np && (llTrials.length > 0 || plW.length > 0);
  let uscs: { symbol: string; nameAr: string } | null = null;
  let aashto: { group: string; groupIndex: number; ratingAr: string } | null = null;
  // Classification was requested but there is nothing to classify with — say so instead of
  // silently omitting the USCS/AASHTO fields.
  if (raw.classify && !raw.gradation) {
    gates.push({ id: "cls_gradation", labelAr: "طُلب التصنيف (USCS/AASHTO) دون إدخال التدرّج — أدخل نسب النعومات والرمل والحصى أو ألغِ خيار التصنيف", severity: "error", passed: false });
  }
  if (raw.classify && raw.gradation && ((LL != null && PI != null) || npEvidence)) {
    const c = classifySoil({ ...raw.gradation, ll: LL ?? 0, pi: PI ?? 0, organic: raw.organic });
    uscs = c.uscs; aashto = c.aashto;
    const g = raw.gradation;
    if (!uscs && g.fines <= 12 && (g.cu == null || g.cc == null)) {
      gates.push({ id: "uscs_cucc", labelAr: "Cu وCc مطلوبان لتحديد جيّد/رديء التدرّج (W/P) في تصنيف USCS عندما تكون النعومات ≤ 12% — أدخلهما من تحليل المناخل", severity: "warning", passed: false });
    }
  }

  const onAbove = LL != null && PI != null ? PI >= aLine(LL) : null;

  const fields: ComputedField[] = [
    { key: "ll", labelAr: "حد السيولة LL", value: LL, unit: "%", trust: "A", citation: CITE_LL, certified: true },
    { key: "pl", labelAr: "حد اللدونة PL", value: PL, unit: "%", trust: "A", citation: CITE_PI, certified: true },
    { key: "pi", labelAr: "معامل اللدونة PI", value: np ? "NP (غير لدن)" : PI, unit: np ? undefined : "%", trust: "A", citation: CITE_PI, certified: true },
  ];
  // Textbook-sourced (Das), not defined in D4318 → Tier B by the trust model's own definition.
  if (flowIndex != null) fields.push({ key: "flow_index", labelAr: "معامل السيولة (Flow Index)", value: roundTo(flowIndex, 1), trust: "B", citation: CITE_FI, certified: false, note: "من مرجع ثانوي — خارج نطاق D4318" });
  if (uscs) fields.push({ key: "uscs", labelAr: `تصنيف USCS — ${uscs.nameAr}`, value: uscs.symbol, trust: "A", citation: CITE_CLASS, certified: true });
  if (aashto) fields.push({ key: "aashto", labelAr: `تصنيف AASHTO (${aashto.ratingAr})`, value: aashto.group, trust: "A", citation: CITE_CLASS, certified: true });

  const summary = {
    ll_method: method, ll: LL, pl: PL, pi: np ? "NP" : PI, flow_index: flowIndex == null ? null : roundTo(flowIndex, 1),
    on_above_aline: onAbove, a_line_at_ll: LL == null ? null : roundTo(aLine(LL), 1),
    ll_trials: llTrials.map((t) => ({ blows: t.blows, w: roundTo(t.w, 1) })),
    pl_trials: plW.map((w) => roundTo(w, 1)),
    flow_fit: flowFit, uscs, aashto,
    citations: { ll: CITE_LL, pi: CITE_PI, flow: CITE_FI, classification: CITE_CLASS },
  };

  return { fields, summary, gates, passed: null };
}
