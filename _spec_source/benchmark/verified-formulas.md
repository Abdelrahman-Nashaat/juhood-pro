# Verified Formulas — Phase 4 (primary-source confirmed, Tier-A gate)

> **Trust rule:** nothing here is trusted because the benchmark/prototypes/prior-chat said so.
> Each entry below is verified against **primary standard text or a named authoritative reference**
> AND backed by a **known-answer example** (golden test). See `feedback-formula-trust-model` memory
> and the plan `ethereal-soaring-sunbeam.md`. Anything not yet at Tier A is marked and **excluded
> from certified outputs** until verified.

Source of this file: the `phase4-formula-verification` workflow (run `wf_767be53d-be7`), one
research agent + one adversarial-verify agent per domain. **The run hit a session usage limit**
(resets 4:30am Africa/Cairo) after only the **moisture** research agent completed. Resume with
`Workflow({scriptPath: ".../phase4-formula-verification-wf_767be53d-be7.js", resumeFromRunId: "wf_767be53d-be7"})`
to verify the remaining domains (completed agents return cached).

## Status

| Domain | Standard | Tier | Known-answer | Notes |
|---|---|---|---|---|
| **moisture** | ASTM D2216 | **A** (formula) | w(50,250,200)=33.3% ✓ | Formula primary-source verified (D2216-98 full text) + 3 cross-checks. Exact **-19 clause numbers** need the paywalled -19 PDF (formula unchanged). |
| proctor | ASTM D698/D1557, D4718 | ⏳ pending | — | workflow cut off — resume after reset |
| sieve | ASTM D6913/C136/D7928 | ⏳ pending | — | resume |
| atterberg | ASTM D4318 | ⏳ pending | — | resume |
| classification | ASTM D2487 / AASHTO M145 | ⏳ pending | — | resume |
| field_density | ASTM D1556/D6938 | ⏳ pending | — | resume |
| cbr | ASTM D1883 | ⏳ pending | — | resume |
| plate_load | ASTM D1194/D1196, BS1377-9, IS1888 | ⏳ pending | — | resume |
| chemical | C1580/D4327/D4972/D2974, ACI318/SBC | ⏳ pending | — | resume |

---

## 1. Moisture (Water) Content — ASTM D2216 — **Tier A** (formula)

**Standards:** ASTM D2216-19 (current); equation/table/clauses verified from the **full primary text of ASTM D2216-98** and cross-checked against D2216-19 summaries.

### Formula (certified)
```
w = ((M_cws − M_cs) / (M_cs − M_c)) × 100
  = (M_w / M_s) × 100          where  M_w = M_cws − M_cs,  M_s = M_cs − M_c
```
- `w` = water content (%) — pore-water mass as % of oven-dry solids mass
- `M_cws` = mass of container + moist specimen (g)
- `M_cs`  = mass of container + oven-dry specimen (g) — oven-dry = 110 ± 5 °C to constant mass
- `M_c`   = mass of empty container (+ lid) (g)
- `M_w`   = mass of water (g);  `M_s` = mass of dry solids (g)

### Rounding (per standard)
- **Method A** → report `w` to the nearest **1%** (smaller minimum specimen mass).
- **Method B** → report `w` to the nearest **0.1%** (larger minimum specimen mass, more sig-figs).

### Validity / specimen-mass gates (ASTM D2216 §8.2, §6.2)
Minimum moist-specimen mass vs. max particle size (100% passing):

| Max particle size | Method A (→1%) | Method B (→0.1%) |
|---|---|---|
| 2.00 mm (No.10) | 20 g | 20 g |
| 4.75 mm (No.4) | 20 g* | 100 g |
| 9.5 mm (3/8″) | 50 g | 500 g |
| 19.0 mm (3/4″) | 250 g | 2.5 kg |
| 37.5 mm (1½″) | 1 kg | 10 kg |
| 75.0 mm (3″) | 5 kg | 50 kg |

`*` not less than 20 g. Intact rock: ≥ 500 g (§8.5).
Balance readability: **0.01 g** for specimen ≤ 200 g (GP1); **0.1 g** for > 200 g (GP2) (§6.2).
Oven temperature: 110 ± 5 °C; dry to constant mass (successive masses agree). Sub-minimum specimen mass is allowed but **must be flagged** (§12.1.3).

### Known-answer (golden test)
```
M_c = 50.00 g, M_cws = 250.00 g, M_cs = 200.00 g
→ M_w = 50.00 g, M_s = 150.00 g, w = 33.333…%
→ Method A: 33%   Method B: 33.3%
```

### Citations
- **ASTM D2216-98 full text (primary)** — Eq.(1) §11.1; specimen table §8.2; oven §4.1/§10.4; balance §6.2; reporting §12.1.2 — university-hosted PDF: https://fenix.ciencias.ulisboa.pt/downloadFile/844562369085584/D2216%20Laboratory%20Determination%20of%20Water%20Content.pdf
- GeoEngineer.org — Water Content (w), ASTM D2216: `w=(W2−W3)/(W3−W1)×100` — https://www.geoengineer.org/education/laboratory-testing/water-content-w
- IIIT-Hyderabad Virtual Labs — Water Content theory — https://smfe-iiith.vlabs.ac.in/exp/water-content/theory.html
- GlobalSpec/ANSI summary of D2216-19 (mass values match -98, e.g. 19 mm → A 250 g / B 2.5 kg) — https://standards.globalspec.com/std/13265433/astm-d2216-19

### Tier rationale
Formula = **Tier A**: identical across the primary -98 text and three independent reputable references, and the known-answer is self-verifying arithmetic. **Caveat (does not affect certification of `w`):** the *current edition is -19* and exact **clause numbers** above are from -98 (may be renumbered); the equation, mass table, temperature, and rounding rules are unchanged across editions per the cross-checks. If a future audit needs -19 clause numbers verbatim, obtain the -19 PDF.
