# Saudi Codes — Phase 4 Closeout Research Findings
**نتائج بحث الأكواد السعودية (SBC 303 / 304، SAES، الاعتماد) — إغلاق المرحلة 4**

_Compiled 2026-06-27. Method: official SBC 304-2007 Chapter 4 read directly by the main agent; a
multi-agent research workflow additionally recovered SBC 303-2007 and Saudi Aramco SAES-Q-001
primary text before hitting a session limit._

> **TRUST WARNING — read first.** Except for the SBC 304-2007 sulfate thresholds (which I read
> directly AND which match ACI 318-19, the current primary standard already cited in code),
> **everything here is an UNVERIFIED LEAD**, for three reasons: (1) the workflow's adversarial
> **verify stage never ran** (session limit); (2) the PDFs are **2007 first editions** hosted on a
> **third-party server (gda.com.sa)**, not the official `sbc.gov.sa` portal; (3) the current
> editions are **SBC 303-18 / SBC 304-18 (and 2024)**, which may differ. Per the Formula Trust
> Model, **none of the SBC 303 values below may appear in a certified output** until Eng. Hamza
> confirms them against the official current-edition PDFs. They are recorded as defaults/leads only.

---
## A. SBC 304 (Concrete Structures) — durability — PARTLY CONFIRMED
Read directly from official SBC 304-2007 Ch.4 (extract: `SBC304-2007_Chapter4_durability_extract.txt`).

- **§4.3 Table 4.3.1 — Sulfate in soil → CONFIRMED & IMPLEMENTED (Tier A).** S0 <0.10 / S1 0.10–<0.20 /
  S2 0.20–≤2.00 / S3 >2.00 (% by wt). Cement II / V / V+pozzolan; w/cm 0.50 / 0.45 / 0.45; min
  cementitious 330 / 350 kg/m³; min f′c 28 / 30 MPa. **Thresholds identical to ACI 318-19** and to
  SBC 304-18's restructured §19.3 Table 19.3.1.1 (S0–S3 breakpoints unchanged per research). → the
  certified sulfate exposure class is now dual-anchored (ACI 318-19 + SBC 304 §4.3).
- **§4.4.1 Table 4.4.1 — chloride IN CONCRETE** (ASTM C1218, % wt cement): prestressed 0.06; RC
  chloride-exposed 0.15; RC dry 1.00; other 0.30. (This is the concrete limit; the app correctly
  does NOT apply it to soil Cl%.)
- **§4.4.2 Table 4.4.2 — chloride IN SOIL → DEFERRED (NOT shipped).** The 2007 table (≤0.05 / 0.05–0.1
  / 0.1–0.5 / >0.5 with cement/w-cm/min-cementitious) was, per research, **restructured in SBC
  304-2018** to ACI 318-14's Category C — an **in-concrete** classification, NOT a soil-Cl aggressivity
  table. Emitting a computed soil-Cl class with prescriptive mix numbers would put likely-superseded,
  actionable content on a report. So the app shows only the **measured Cl%** (Tier A) + a number-free
  corrosion note; the durability-class question is on the Hamza checklist.
- **§4.6 Sabkha:** 2007 text says very-severe + w/cm ≤ 0.35 + surface protection (tanking/epoxy).
  **§4.7 Salt weathering:** barrier coating. **§4.2 Freeze/thaw:** "Not applicable in the Kingdom."
  → the app surfaces an **advisory sabkha caution gate** at severe sulfate, **without** the specific
  edition-dependent w/cm number (it points to SBC 304-18 / SBC 303 for exact values).

## B. SBC 303 (Soils & Foundations) — UNVERIFIED LEADS (2007; confirm vs SBC 303-18)
Recovered from the official SBC 303-2007 PDF (138 pp) by a research agent — **not certified, not yet
in code**; these are candidate **editable acceptance defaults** for Phase 5 + the Hamza confirm-list.
- **Sabkha identification:** suspect if SPT N = 0–8 + high soluble-salt + high lateral/vertical variability.
- **Sabkha lab procedure (IMPORTANT):** oven-dry at **60 °C** (not 110 °C) + wet-sieve with non-polar
  solvent + full soil & groundwater chemical analysis. → would change moisture/Proctor/gradation SOP
  for sabkha samples; currently the app defaults to 110 °C (ASTM D2216). **Flag, do not auto-change.**
- **Sabkha bearing:** no presumptive value — mat/deep foundations; gravel cut-off ≥150 mm; Type V
  cement ≥370 kg/m³, w/c 0.4.
- **Expansive soil (all four):** PI ≥ 15 AND >10% pass #200 AND >10% < 5 µm AND Expansion Index > 20.
- **Collapsible soil (all four):** wadi origin AND dry density < 17 kN/m³ AND clay 10–30% AND Collapse Index > 1%.
- **Collapse potential bands (Ie):** 0 none / 0.1–2 slight / 2.1–6 moderate / 6.1–10 mod-severe / >10 severe.
- **Presumptive allowable bearing:** 600 / 200 / 150 / 100 / 75 kPa by material class; +⅓ for wind/seismic;
  < 70 kPa triggers a site investigation.
- **Plate load test (ASTM D1194):** test each layer to depth ≥ 2B; multiple plate sizes for extrapolation;
  soaked-curve bearing for collapsible soils (Eq 10-3).
- **Subgrade modulus:** ks = kp·(Bp/Bm)^n; presumptive ks 15 000–175 000 (cohesionless) / 25 000–100 000
  (cohesive) kN/m³.
- **Allowable total settlement:** spread 60 mm clay / 40 mm sand; mat 80 mm clay / 60 mm sand.
- **Angular distortion:** 0.0015 (RC mat) → 0.008 (steel/side-sway); cladding 0.002–0.003.
- **Compaction acceptance:** structural fill < 300 mm → ≥ 95% Modified Proctor (ASTM D1557); ≥ 300 mm →
  report-driven; expansive-area basement backfill → ≥ 95% **Standard** Proctor (D698). No universal
  subgrade %.

## C. Saudi Aramco SAES (Eastern Province / Dammam context) — LEAD
Many Dammam/Eastern-Province projects are governed by **Saudi Aramco** standards, not just SBC.
- **SAES-Q-001** (2005 primary text obtained; 2018 issue restructures to S0–S4 / C0–C3): sulfate
  negligible < 0.1% soil & < 150 ppm water; **Type V trigger SO₄ ≥ 0.1% soil**. Methods: soil
  water-soluble SO₄ by **AASHTO T290** (Aramco) / ASTM C1580; Cl by AASHTO T291 / ASTM C1218.
- **SAES-A-113** (geotechnical) and **SAES-A-114** (excavation/backfill; TDS ≥ 10 000 ppm → Q-001
  Tables 1&2) — relevant if the lab serves Aramco projects.
→ If Juhood serves Aramco work, the chemical module should optionally cite/branch to SAES-Q-001
  methods (AASHTO T290/T291). Deferred pending Hamza's confirmation of which projects need it.

## D. Lab accreditation (KSA) — confirmed via main-loop search
- Accreditation body: **Saudi Accreditation Center (SAC)** (a.k.a. GCC Accreditation Center / GAC,
  `gac.org.sa`), standard **ISO/IEC 17025:2017**. Core requirements: competent/qualified staff,
  **calibrated equipment**, **validated test methods**, impartiality, consistent operation.
- **Alignment:** the system already supports the traceability side of this — equipment + calibration
  register, the certificate-issuance **calibration gate**, audit log on every write, immutable
  certificate snapshots + public verification, and primary-source method citations per test. Formal
  accreditation is an operational/business process Hamza pursues with SAC; the software is a help, not
  a substitute.

## E. Not completed (session limit hit during the workflow)
- SASO mandated test methods vs ASTM/AASHTO acceptance — **not researched** (defer; ASTM/AASHTO are
  the de-facto methods the app cites, and SBC/SAES reference them, so low risk).
- Arabic-mandatory / MOMRA report-acceptance / ZATCA scope — **not researched** (defer; ZATCA already Phase 6).
- The adversarial **verify** + **synthesis** stages did not run → all SBC 303 values above are unverified leads.
