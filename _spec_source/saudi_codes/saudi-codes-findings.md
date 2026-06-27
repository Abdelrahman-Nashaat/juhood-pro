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

## B. SBC 303 (Soils & Foundations) — READ DIRECTLY from official 2007 text (confirm vs SBC 303-18)
**Verified by reading the SBC 303-2007 PDF page-by-page** (extract:
`SBC303-2007_soils_foundations_extract.txt`). These are design/acceptance values — **NOT certified
test outputs** (they're project/agency-specific defaults), and the current edition is **SBC 303-18**,
so they still need Hamza's confirmation. They are NOT in code; candidate editable defaults for Phase 5.

> **⚠️ Two earlier sub-agent claims were WRONG and are CORRECTED here** (caught by reading the actual
> code — the reason direct verification matters):
> - Expansive soil is classified by **Expansion Index (EI) per ASTM D4829** (Table 9.1), **NOT** a
>   "four-criteria PI≥15 / %<5µm" rule (that was conflated from a non-SBC source).
> - Collapsible soil is classified by **collapse index Iₑ per ASTM D5333** / soaked-SPLT / BREA,
>   **NOT** a "wadi + dry-density<17 + clay 10–30%" rule.

**Confirmed verbatim from SBC 303-2007:**
- **Table 4.1 — Allowable foundation pressure:** crystalline bedrock 600 / sedimentary-foliated rock
  200 / sandy gravel GW-GP 150 / sand-silty-clayey sand & gravel (SW SP SM SC GM GC) 100 / clay-silt
  (CL ML MH CH) 75 kPa. +⅓ with wind/earthquake. Footnote d: in-place soils < 70 kPa → site
  investigation (Ch 2) required.
- **Table 5.1 — Max allowable total settlement:** spread footings 60 mm (clay) / 40 mm (sand); mat
  80 mm (clay) / 60 mm (sand).
- **Table 5.2 — Max angular distortion:** RC mat 0.0015; steel side-sway 0.008; cladding 0.002–0.003; etc.
- **§5.4.1.6 Factor of safety** ≥ 3 (permanent) / 2 (temporary). **§5.4.2.1** footing concrete f′c ≥ 20 MPa.
- **§3.10 Compaction:** fill < 300 mm → ≥ **95% Modified Proctor (ASTM D1557)**; ≥ 300 mm → per approved
  report. **§9.4.1** (expansive-area foundation footprint/fill) → ≥ **95% Standard Proctor**. No universal
  subgrade %.
- **§4.4 Computed bearing:** ultimate bearing from SPT (ASTM D1586) + plate load test (**ASTM D1194**);
  PLT at footing level (homogeneous) or each layer to ≥ 2B; multiple plate sizes when footing≫plate.
- **Table 9.1 — Expansion potential by EI (ASTM D4829):** 0–20 very-low / 21–50 low / 51–90 medium /
  91–130 high / ≥130 very-high.
- **Collapsible (Ch 10):** ASTM **D5333** collapse index Iₑ (Table 10.1) OR soaked/unsoaked SPLT (D1194)
  OR BREA infiltration+PLT; design Eqs 10-1/10-2.
- **Sabkha (Ch 11):** surface crust not a founding layer; high Cl/SO₄ → highly corrosive to concrete &
  steel; water-table design strategies (>5 m, 2.5–5 m, <2.5 m) with polythene sheeting + **≥150 mm rolled
  gravel capillary cut-off** + pipe corrosion coatings. Heavy structures → mat/deep foundations.
- **Sabkha 60 °C drying — RESOLVED & IMPLEMENTED.** The "dry sabkha samples at 60 °C" claim is **not**
  in SBC 303's text, but it IS a primary-source provision of **ASTM D2216** itself (the standard the
  moisture module already uses): *"to reduce the degree of dehydration of gypsum… it may be desirable
  to dry these materials at 60 °C."* Gypsum dehydrates above ~60 °C, so for Dammam gypseous/sabkha
  soils 60 °C is correct. **Implemented:** the moisture module now treats 60 °C as a VALID reduced
  temperature (was previously mis-flagged "out of range") and, at 110 °C, advises the 60 °C option —
  both cited to ASTM D2216 (Tier A, not edition-fragile). Still OPEN for Hamza: the specific sabkha
  "Type V ≥370 kg/m³" concrete figure (SBC-edition-dependent).
- Expansive/collapsible classification are **separate tests (ASTM D4829 / D5333) not in Phase 4's 8
  modules** → candidates for a future module, not a Phase-4 gap.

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

## E. SASO / test-method acceptance (main-loop search)
- **ASTM / AASHTO are the de-facto accepted methods in KSA.** SBC 303 §2 itself mandates SPT (ASTM
  D1586), grain-size (ASTM D422), Atterberg (ASTM D4318); chemical soil/groundwater per AASHTO
  T26/T290/T291 (when SAES-Q-001 applies). SASO has technical regulations for building materials
  (e.g. SASO GSO ASTM C94 for ready-mix, SASO 1452 for concrete) but does not replace ASTM/AASHTO
  for the soil/aggregate test methods the app implements → **low risk; the app's ASTM/AASHTO basis is
  appropriate.** Aggregate tests reference ASTM C131/C136.
- Context (concrete, not soil): some Saudi/Gulf specs cap acid-soluble Cl⁻ ≤ 0.25% and SO₃ ≤ 4% by
  weight of cement (ASTM C1152 / BS 1881-124) — a concrete-mix limit, not a soil-test output.

## F. Still open / deferred
- **Current editions (SBC 303-18 / SBC 304-18 / 2024)** — login-gated at `sbc.gov.sa`; the values above
  are the **2007** first editions. Hamza must confirm the current-edition tables (see go-live checklist).
- **MOMRA / municipality report-acceptance rules** and **Arabic-mandatory** specifics — not researched (defer).
- The workflow's adversarial **verify/synthesis** stages never ran; the SBC 303 values here are instead
  validated by **my own direct page-by-page reading of the 2007 official text** (stronger than the
  sub-agent extraction, which contained the two errors corrected in §B).
