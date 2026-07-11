# R1 findings triage — 2026-07-10

Sources: my live tour (96 visits, 4 roles, desktop+mobile) + my spot checks + workflow wf_49bbf5fe-48c
(validation + formulas done; security/arabic/ux/silent/coverage/perf_a11y re-running after limit reset).
Status legend: [ ] todo · [x] fixed · [~] in progress · [d] deferred w/ reason.

## P0
- [ ] FD-1 field-density-calculator.tsx:60 `w_percent: num(...) ?? 0` → false-PASS RC. Send undefined;
      calc error gate when w missing for density determination; warning gate w>50%.

## P1 (calc/standards)
- [ ] PR-1 proctor/calc.ts: per-point error gates m_cws<m_cs (neg water) & mold_soil<=mold (neg wet density); exclude pts.
- [ ] PR-2 proctor 3-valid-points certify: downgrade mdd/omc→Tier B + curveValid=false when valid<4 (D698 needs ≥4);
      keep gate. (formulas P3 escalated by policy)
- [ ] AT-1 atterberg/calc.ts: per-trial error gate w<0 (m_cws<m_cs); exclude from LL/PL.
- [ ] AT-2 atterberg-calculator.tsx gradation `gravel/sand ?? 0` → wrong USCS. Send undefined; require when classify;
      schema refine |fines+sand+gravel−100|≤1; calc error gate.
- [ ] AT-3 Method B: N outside 20–30 → ERROR (not warn); <2 one-point trials → ERROR. Method A: <3 trials → ERROR
      (D4318 multipoint min 3; keep warning at 3 w/ recommend 4-5? no—3 is compliant → ok at 3).
- [ ] AT-4 Method A per-trial blows outside 15–35 → warning gate. (P3)
- [ ] CH-1 chemical organic: ash>oven-dry → error gate + skip field (neg OM certified today).
- [ ] CB-1 cbr governing: add rerun_confirmed input; cbr02>cbr01 & !confirmed → ERROR gate; confirmed → governing=cbr02
      labeled 0.2″ (D1883 §9). Golden cases.
- [ ] ZD-1 zod Arabic: global z.config(z.locales.ar()) [x done — src/lib/zod-ar.ts imported in tests/types.ts,
      supabase/server.ts, reports/blocks.ts] + per-field Arabic msgs on hot paths (vat_rate, discount…).
- [ ] DB-1 raw supabase error.message (English) returned to users across actions → Arabic dbError() wrapper + sweep.

## P2
- [ ] SV-1 sieve spec: schema refine min<=max per point + calc error gate on inversion (false غير مطابق today).
- [ ] SV-2 sieve spec ok evaluated on roundTo(p,1) (verdict = displayed number).
- [ ] SV-3 cobbles: sieves >75mm with retained mass → warning gate (fractions basis minus-75mm).
- [ ] PL-1 plate_load: manual ultimate method w/o q_ult_manual → ERROR gate.
- [ ] PL-2 plate_load verdicts on rounded qAllow/sfFoundation (match proctor policy).
- [ ] PL-3 interp: prepend (0,0) origin to qVsS/sVsQ + golden test (first stage past target).
- [ ] PL-4 ks_foundation golden known-answer (0.36 factor case + cohesive).
- [ ] PL-5 citations CITE_Q/CITE_QULT: drop blogs, cite IS 1888/DIN 18134/Terzaghi&Peck primary only.
- [ ] CH-2 chemical schema: sulfate_pct/chloride_pct .max(100) + warn gate >5% (mg/kg slip hint /10000).
- [ ] CH-3 so4_mgkg from unrounded so4.
- [ ] FD-2 field_density warning gates: w>50%, RC>110% («راجع MDD أو الكثافة»), manual MDD band 1.0–2.5 warn.
- [ ] UI-1 calculators: render run.error (Arabic) in results card + near disabled buttons; neutral hint when inputs empty.
- [ ] UI-2 partial rows silently dropped (6 calculators) → row-level invalid highlight + Arabic row error + block save.
- [ ] CL-1 classification tie gravel==sand → SAND (D2487) + golden case.
- [ ] AT-5 flow_index trust "A"→"B" (textbook citation; stays certified:false).

## P3
- [ ] UI-3 numeric inputs min/step/inputMode across calculators (signed exceptions: CBR swell).
- [ ] SM-1 samples.ts zod schema (nonneg depths, to>=from, Arabic msgs).
- [ ] FN-1 invoice quantity `|| 1` → keep 0 → schema Arabic error.
- [ ] RQ-1 requests refine due_date>=received_date.
- [x] CH-4 echarts fontFamily:"inherit" broken measurement → wrapper computed-font + fonts.ready resize;
      stripped inherit from dashboard-charts.
- [x] AU-1 audit page Hijri dates (ar-SA default) → formatDateTime.

## Visual/UX from my tour (pending deeper review of shots + 6 dimensions)
- [ ] VT-1 review mobile dashboard/invoice/certificate shots + remaining pages.
- Verified good: role gating exact (engineer/technician blocked from finance; accountant from admin);
  bad/foreign UUIDs → 404; zero console errors/pageerrors on 96 visits; verify page (valid+revoked+invalid) renders.

## Formulas confirmed PASSED by auditor (no action)
proctor density/peak/ZAV/energy/D4718; D4318 one-point factor + flow line + PI/NP rounding; C136/D6913
passing/D-values/Cu/Cc/mass-balance/FM; D1556; D1883 constants; Terzaghi-Peck scale; M145 GI; D2216;
SBC303 §11.5 sabkha numbers re-verified vs extract; SBC304 confirms no soil-chloride class (in-concrete only);
S0–S3 = ACI 318-19; Tier-B leakage: none found (certifiedFields + certificates.ts recompute + golden invariants).
