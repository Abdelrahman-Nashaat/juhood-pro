# Phase 4 — Verification Status (honest calibration)
**سجل التحقق من معادلات وحدات الاختبار — مرحلة 4**

_Last updated: 2026-06-26 · branch `phase-4-test-modules` (completion commit `ec5415c`)._

This document states **precisely what "verified" means** for each Phase-4 calculation, so no
claim is stronger than the evidence behind it. It is governed by the Formula Trust Model:
a value may be **certified (Tier A)** only if its formula cites a **primary engineering
standard / named authoritative reference** AND is covered by a **known-answer (golden) test**.

## What "verified" means here — and what it does NOT
- **It means:** each certified output's formula is cited to primary text, and a Vitest
  golden test pins the numeric result to a worked example. **64/64 golden tests pass.**
- **It does NOT mean:** an independent third party re-derived every result. In particular,
  the planned **adversarial multi-agent verification pass never completed** (it failed
  repeatedly under session limits). **The golden tests + primary-source citations are the
  verification gate — not an independent agent re-derivation.**
- **Strength of a golden test depends on its known-answer source.** Two classes exist:
  - **(I) Independently anchored** — the expected numbers come from a *third-party published
    worked example* (a university course problem, a standard's own example, a textbook). A
    pass here is strong evidence the implementation matches an external reference.
  - **(II) Standard-formula, self-constructed known-answer** — the *formula* is cited to
    primary text, but the expected numbers were *computed from the standard's own constants
    or a constructed dataset*, not taken from an independent worked example. A pass here
    proves the code matches the cited formula and is internally consistent, but is **not** an
    independent cross-check of the result. These deserve an engineer's eye before high-stakes use.

## Per-module status

| Module | Standard(s) | Known-answer source | Class | Notes |
|---|---|---|---|---|
| **Moisture** | ASTM D2216 | hand-computed `w=Mw/Ms·100` | trivial-exact | self-evident; not a risk. |
| **Sieve / gradation** | D6913, C136, D2487 | **Univ. of Memphis CIVL-1101** worked example (617 g) | **(I) independent** | %passing, D10/D30/D60, fractions match the published problem. Cu=2.94/**Cc=1.21 is method-computed**, deliberately NOT the source's *graphical* Cc=1.04 (documented divergence). |
| **Atterberg** | ASTM D4318, D2487 | D4318 one-point factor + constructed multipoint flow line | mixed (I/II) | one-point LL uses D4318's N-correction (anchored); multipoint LL=35 / flow≈16.3 from a constructed flow line (II). PL/PI/NP rules per standard. |
| **Classification (USCS/AASHTO)** | D2487, AASHTO M145 | D2487 + M145 worked examples (A-7-6(20), GI, GW) | **(I) independent** | group symbol/name + Group Index match standard examples. |
| **Field density** | ASTM D1556 (sand-cone) | hand-worked sand-cone example (ρt/ρd/RC) | (II) standard-formula | standard formulas, hand-computed check (RC=98.1%). MDD reference **snapshotted** from Proctor (immutability proven). |
| **Proctor** | D698/D1557, D4718 | constructed parabola for the MDD/OMC peak-fit | (II) standard-formula | quadratic least-squares peak `-a1/2a2` is standard practice; D4718 oversize correction uses the weighted form. Known-answer is a synthetic dataset (II). |
| **CBR** | ASTM D1883, AASHTO T193 | **derived from D1883 constants** (1000/1500 psi, piston 1935 mm²) | (II) standard-formula | 45.0%/40.0% computed from the standard's reference stresses, not an independent published CBR worked example. Formula cited; cross-check advised. |
| **Plate Load** | D1194/D1196, IS 1888 | Ks@1.25 mm (definitional) + Terzaghi-Peck scale form (Testbook general form) | (II) standard-formula | Ks=32000 (definitional), q_safe=q_ult/FS, Sf scale-correction general form. **q_ult graphical methods (double-tangent / log-log) are operator-assisted (manual q_ult entry) → Tier-B for the auto path.** |
| **Chemical** | ASTM C1580, ACI 318-19 | C1580 §9.1 formula + illustrative M=24,A=10,W=30→0.20% | (II) standard-formula | sulfate `P=2.5·M/(A·W)` cited to C1580; the known-answer is illustrative. Exposure class S0–S3 from **ACI 318-19 Table 19.3.1.1** (reproduced via NRMCA). Soil Cl% correctly distinguished from the ACI *concrete* chloride limit. |

## Tier-B / deferred (NOT certified — visibly labelled «تقديري — غير مُتحقَّق منه مستقلًّا»)
- **Hydrometer (ASTM D7928)** — no authoritative worked example sourced → deferred (not shipped as certified).
- **PLT graphical failure (double-tangent / log-log)** — operator-assisted; auto path uses the settlement criterion only.
- **SBC 304 / 303 (Saudi) sabkha + chloride limits** — **NOT confirmed from the official Saudi code text.** Flagged Tier-B; must be confirmed against the official SBC PDF before being relied on in Dammam/Gulf sabkha environments. (Hamza — please provide the official SBC pages.)

## Integrity controls proven (independent of formula correctness)
- Server **always recomputes** `computed` from `raw_inputs` (tampered client blob cannot persist).
- Every official surface (save / review / approve / report / certificate / XLSX) recomputes from `raw_inputs`.
- **DB review guard** (migration 0007): a `tests.enter`-only technician cannot PATCH `status=approved` via REST.
- **Cross-test snapshot immutability**: editing a source Proctor does not move a Field-Density's frozen MDD.
- **Calibration gate (ENFORCED)**: a test certificate cannot issue unless every required instrument
  category has a linked, in-date calibrated instrument (E2E-proven: expired oven → issuance blocked).
- Certificates include **only Tier-A** fields; Tier-B excluded.

## The required-equipment matrix is engineering inference (not standard-cited)
The calibration gate is now a **hard block** on certificate issuance, driven by
`REQUIRED_EQUIPMENT` in `src/lib/tests/equipment-requirements.ts` (e.g. moisture → balance +
oven; field-density → balance + (sand-cone **or** nuclear gauge); plate-load → proving-ring /
load-frame). **This matrix is my own conservative engineering judgement — it is NOT cited to a
standard and has not been signed off by Hamza.** It is deliberately fail-safe (it blocks rather
than silently certifies), but the *specific* required categories — especially the `anyOf` groups
for **field-density, CBR, and plate-load** — should be confirmed by the lab. If a category is
wrong or too strict for how this lab actually works, a legitimate certificate could be blocked.
Treat the matrix with the same scrutiny as a Tier-B formula: useful default, pending engineer
confirmation. (One-line change per test to adjust.)

## Recommendation to the reviewing engineer (Eng. Hamza)
Before relying on certified outputs for high-stakes foundation decisions, give a focused
cross-check to the **Class (II)** modules — **CBR, Plate Load, Proctor, Chemical** — against
your own reference example or a sample report, since their golden tests are self-constructed
rather than independently anchored. Sieve, Classification, Atterberg (one-point), and Field
Density are anchored to external worked examples and are the strongest. Provide the **SBC
304/303** pages to lift the sabkha/chloride limits out of Tier-B.
