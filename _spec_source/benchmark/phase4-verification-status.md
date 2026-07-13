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
| **Moisture** | ASTM D2216 | hand-computed `w=Mw/Ms·100` | trivial-exact | self-evident. Plus a verified Saudi-relevant addition: recognizes **60 °C** drying for gypseous/**sabkha** soils per ASTM D2216 (Dammam context), instead of mis-flagging it. |
| **Sieve / gradation** | D6913, C136, D2487 | **Univ. of Memphis CIVL-1101** worked example (617 g) | **(I) independent** | %passing, D10/D30/D60, fractions match the published problem. Cu=2.94/**Cc=1.21 is method-computed**, deliberately NOT the source's *graphical* Cc=1.04 (documented divergence). |
| **Atterberg** | ASTM D4318, D2487 | D4318 one-point factor + constructed multipoint flow line | mixed (I/II) | one-point LL uses D4318's N-correction (anchored); multipoint LL=35 / flow≈16.3 from a constructed flow line (II). PL/PI/NP rules per standard. |
| **Classification (USCS/AASHTO)** | D2487, AASHTO M145 | D2487 + M145 worked examples (A-7-6(20), GI, GW) | **(I) independent** | group symbol/name + Group Index match standard examples. |
| **Field density** | ASTM D1556 (sand-cone) | hand-worked sand-cone example (ρt/ρd/RC) | (II) standard-formula | standard formulas, hand-computed check (RC=98.1%). MDD reference **snapshotted** from Proctor (immutability proven). |
| **Proctor** | D698/D1557, D4718 | constructed parabola for the MDD/OMC peak-fit | (II) standard-formula | quadratic least-squares peak `-a1/2a2` is standard practice; D4718 oversize correction uses the weighted form. Known-answer is a synthetic dataset (II). |
| **CBR** | ASTM D1883, AASHTO T193 | **derived from D1883 constants** (1000/1500 psi, piston 1935 mm²) | (II) standard-formula | 45.0%/40.0% computed from the standard's reference stresses, not an independent published CBR worked example. Formula cited; cross-check advised. |
| **Plate Load** | D1194/D1196, IS 1888 | Ks@1.25 mm (definitional) + Terzaghi-Peck scale form (Testbook general form) | (II) standard-formula | Ks=32000 (definitional), q_safe=q_ult/FS, Sf scale-correction general form. **q_ult graphical methods (double-tangent / log-log) are operator-assisted (manual q_ult entry) → Tier-B for the auto path.** |
| **Chemical** | ASTM C1580, ACI 318-19 | C1580 §9.1 formula + illustrative M=24,A=10,W=30→0.20% | (II) standard-formula | sulfate `P=2.5·M/(A·W)` cited to C1580; the known-answer is illustrative. Exposure class S0–S3 from **ACI 318-19 Table 19.3.1.1** (reproduced via NRMCA). Soil Cl% correctly distinguished from the ACI *concrete* chloride limit. |

## Saudi code (SBC) status — updated 2026-06-27 after retrieving official SBC 304 text
The official **SBC 304-2007 Chapter 4 (Durability)** was retrieved and its durability tables read
directly (extract saved at `_spec_source/saudi_codes/SBC304-2007_Chapter4_durability_extract.txt`).
Findings now grounded in official text:
- **Sulfate exposure CLASS (SBC 304 §4.3, Table 4.3.1)** — thresholds **0.10 / 0.20 / 2.00 %** SO₄ in
  soil are **identical** across ACI 318-19, SBC 304-2007 and SBC 304-2018 §19.3 → the certified
  **exposure class S0–S3 is dual-anchored (ACI 318-19 + SBC 304 §4.3)** and stays **Tier A**. The
  `cement` field shows only the **stable** cement-type + w/cm; the **prescriptive mix numbers (min
  cementitious 330/350 kg/m³, exact f′c MPa) are NOT displayed** — they are edition-dependent
  (SBC-2007 30 MPa vs ACI-SI 31 MPa) and deferred to the current-edition confirmation.
- **Soil chloride aggressivity (SBC 304 §4.4.2) — DEFERRED, not shipped.** The 2007 soil-Cl table was
  restructured in SBC 304-2018 to ACI's **in-concrete** Category C, so a computed soil-Cl durability
  class with prescriptive mix numbers would be **likely-superseded content an engineer could act on
  off a Tier-B report** — so it is *not* emitted. Only the **measured Cl%** (Tier A) + a number-free
  corrosion note are shown; the class question lives in the Hamza checklist.
- **Sabkha (SBC 304 §4.6) / salt weathering (§4.7)** — an **advisory caution gate** at severe sulfate
  (no edition-fragile mix numbers in the text); not a certified value.

**Still NOT verified (Tier-B / deferred — exclude from certified outputs):**
- **SBC 2018 edition** of SBC 304 — only the 2007 edition was machine-readable; the official 2018/2024
  PDFs at `sbc.gov.sa` refused automated download (need Hamza to confirm the soil-chloride table /
  section numbers are unchanged before the chloride class can be lifted to Tier A).
- **SBC 303 (Soil & Foundations)** — official **2007** text now **read directly** (extract +
  findings in `_spec_source/saudi_codes/`): bearing 600/200/150/100/75 kPa, settlement 60/40/80/60 mm,
  distortion 0.0015–0.008, 95% Modified Proctor (<300 mm fill), expansive by EI/ASTM D4829, collapsible
  by Iₑ/ASTM D5333. Direct reading **corrected two erroneous sub-agent claims** (expansive & collapsible
  criteria). These are design/acceptance defaults (editable, project-specific) — **not certified test
  outputs** — and still need confirmation against the current **SBC 303-18** edition. Nothing from SBC
  303 is hardcoded as a certified result.
- **Hydrometer (ASTM D7928)** — no authoritative worked example → deferred (not certified).
- **PLT graphical failure (double-tangent / log-log)** — operator-assisted; auto path = settlement criterion only.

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

---

## UPDATE 2026-07-13 — Class-(II) closure pass (Opus 4.8, autonomous verification round)

Triggered by the owner: *"معادلات الفئة II … الأرقام ليست موثّقة من جهة مستقلة بعد … نريد كل شيء
متحقق."* This round closed the Class-(II) gap the 2026-06-26 table flagged, now that the **official
SBC 303-AR-2024 and SBC 304-AR-2024 full texts are on hand** (`_spec_source/saudi_codes/`,
291 KB + 514 KB) — the 2026-06 status predated them.

**What changed (code):**
- **Chemical / sulfate — c1580 auto-calc downgraded to Tier B (uncertified).** The C1580 `%SO₄ =
  2.5·M/(A·W)` **constant `2.5` could not be independently confirmed** against the primary ASTM
  C1580-20 calculation clause (variable definitions retrievable; the clause itself is paywalled and
  the free PDF hosts 403/return non-PDF). Per the Formula Trust Model, an unconfirmed formula cannot
  back a **certified** value → in `sulfate_mode:"c1580"` the `so4`% **and** the exposure class derived
  from it are now Tier B + a caution gate (`c1580_constant`). **`sulfate_mode:"direct"` (the lab's own
  measured %) stays Tier A / certified** — it does not depend on our formula. **One-line flip** (drop
  the mode check in `chemical/calc.ts`) once Hamza confirms the constant. → **Go-live item.**
- **CBR — independent published anchor added (Class II → I).** New golden reproduces a third-party
  worked example (Testbook: 64.6 kg @2.5 mm ÷ 1370 kg = 4.71%); the engine returns **4.7%** (it uses
  ASTM's exact 1000 psi = 1360.8 kgf, not the rounded 1370 kg — a <1% standard-load-rounding gap).
  The metric IS standard loads (1370/2055 kg) were also confirmed to equal the code's stress reference
  (1000/1500 psi × 3-in² piston), an independent cross-check of the reference stresses.

**What was re-verified (no code change needed — already correct):**
- **Sulfate exposure thresholds 0.10 / 0.20 / 2.00 %** — re-confirmed identical to **ACI 318-19
  Table 19.3.1.1** and the on-hand **SBC 304-AR-2024** text. The **class boundaries are Tier A**; only
  the auto-calc *input* is the Tier-B concern above (direct-entry class is certified).
- **Sabkha prescriptions now grounded in official SBC 303-2024 §11.5 text** (was Tier-B/deferred in
  the 2007-only era): min cement **370 kg/m³**, **w/c ≤ 0.40** (corrosion) / **0.45** (sulfate),
  epoxy-coated rebar, **cover ≥ 75 mm** — all four verified verbatim in
  `SBC303-AR-2024_full-text-extract.txt` (lines ~3068-3070 for 370/0.40/0.45; ~1807 for 75 mm; note
  Arabic-PDF digit-reversal artifacts, e.g. "073"→370, "57"→75). Shipped as an **advisory gate**, not
  a certified value — correct (sabkha needs geotechnical confirmation).
- **Proctor** — density (ρt=2.038 / ρd=1.831) and D4718 oversize (MDD_corr≈2.048 / OMC 10.2%) remain
  externally anchored to **WAQTC FOP** worked examples (Class I). The quadratic-peak MDD/OMC was
  re-run against a 5-point dataset and the vertex correctly lands on the data maximum.
- **Plate Load** — `q=P/A`, `Ks=q/s`, `q_safe=q_ult/FS`, and the Terzaghi-Peck scale corrections
  re-run and confirmed; the engine correctly areas the *declared* plate size. Ks/q_ult stay
  definitional (that *is* the standard's definition); graphical q_ult remains operator-assisted.
- **Acceptance thresholds are NOT hardcoded verdicts.** Confirmed every `passed` verdict compares a
  computed value to a **user-entered project requirement**: proctor/field-density `required_rc_percent`,
  plate-load `design_pressure_kpa` / `design_settlement_mm` / `fs`, sieve project envelope. The
  SBC-303 bearing/settlement figures (600/200/150/100/75 kPa; 60/40/80/60 mm) appear **nowhere** as a
  baked-in pass/fail — they are editable, project-specific design defaults, exactly as intended.

**Still open for Hamza (go-live):** (1) confirm the **ASTM C1580** calc constant → flip sulfate
auto-calc back to Tier A; (2) sign off the **required-equipment matrix** (still engineering judgement,
esp. the `anyOf` groups); (3) confirm current-edition **SBC 304** min-cementitious / f′c table numbers
before any prescriptive mix figure is surfaced (still deferred — only stable cement-type + w/cm shown).
