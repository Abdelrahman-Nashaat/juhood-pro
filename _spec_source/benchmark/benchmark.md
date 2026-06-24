# Juhood Pro — Engineering & Product Benchmark (master reference)

> Synthesis of: GEOSYSTEM (the reference Hamza named) + market geotech/CMT software + Saudi codes (SBC) + ZATCA e-invoicing + ISO 17025. Drives the 8 test modules, the report/cert engines, and the "build beyond what was asked" roadmap. Raw per-test field/formula tables live in `geosystem-research.json` (6 tests) and `benchmark-supplement.md` (density, chemical).

## Sources
- GEOSYSTEM product pages: grain-size (gs5), CLSuite (sieve+hydrometer+Atterberg+classification), LabSuite (+Proctor), CBR (cbr4), QC-Density (qcdensity4), QC-Concrete (qcconcrete2), CONS (cons4), SHEAR (shearv4), LOGDRAFT boring logs (ld5) — geosystemsoftware.com.
- Market: Bentley **gINT** / **OpenGround** (cloud geotech data mgmt) — bentley.com, datgel.com; **Datgel Lab Tool** (LIMS inside gINT, ASTM/BS/ISO) — datgel.com.
- **SBC 303** Saudi Building Code — Soils & Foundations (2018) — geotechnical investigation, compacted-fill testing, expansive/collapsible/**sabkha** soils.
- **ZATCA** E-Invoicing Phase 2 (Fatoora) — zatca.gov.sa (UBL 2.1 XML, cryptographic stamp, UUID, QR, API clearance/reporting).
- **ISO/IEC 17025** testing-lab competence — equipment calibration, measurement uncertainty, traceability, method version control.

---

## 1. Reference software landscape — what to adopt
**GEOSYSTEM** = desktop, per-test specialized data entry → automatic calcs → submittal-quality charts + reports; site-licensed; English-only; not web. It is our depth benchmark for the *calculations and report quality* per test.

**gINT / OpenGround (Bentley)** = the market leaders for **boring logs** + geotechnical **data management**; OpenGround is cloud, integrates with Civil3D/Leapfrog/PLAXIS/Power BI. Takeaway for us: a clean **project → borehole → sample → test** data hierarchy, and exportable/aggregatable data (we already chose cloud + Postgres).

**Datgel Lab Tool** = a **LIMS** covering aggregate/classification/chemical/compaction tests to **ASTM, BS, ISO** simultaneously. Takeaway: **multi-standard** support per test + LIMS sample lifecycle.

**Our edge (none of them have all of this):** Arabic-first RTL, web/cloud, integrated admin (requests/clients/invoices/employees), QR-certified reports + **public verification**, ZATCA e-invoicing, and the in-app Excel + report builder Hamza asked for.

### GEOSYSTEM features worth adopting (per module)
- **Grain size:** composite sieve+hydrometer curve; **#200 wash** (D1140); D10/D30/D60, Cu, Cc, fineness modulus; multiple chart scales (semilog / phi / 0.45-power / probability); **spec envelope overlay** for pass/fail; fraction % (gravel/sand/silt/clay) by ASTM/AASHTO/Wentworth/Burmister; Folk&Ward stats; weight-balance check.
- **Atterberg/classification:** multipoint LL **flow-curve regression at 25 blows** + **one-point LL**; PI, liquidity index; **auto USCS (D2487) via Casagrande chart** + **AASHTO (M145)**; USDA triangle; up to 3 spec checks.
- **Proctor:** method auto-fills (D698/D1557, T99/T180, **Calif. 216**, user-defined); **MDD/OMC from fitted curve**; **ZAV line**; **D4718 oversize correction**; selectively **omit points**; one-point Proctor synthesis.
- **CBR:** **user-adjustable zero/linearity correction** on load-penetration; CBR @2.54 & 5.08 mm; **swell %** + swell-time graph; **CBR-at-95%-MDD interpolation**; up to 3 specimens; auto load-frame import.
- **Field density:** sand-cone & nuclear; hole volume, wet/dry density, **RC% vs Proctor MDD**; **AASHTO T224 rock correction**; auto-attach spec; **project rollups/statistics**; pulls Proctor reference automatically.
- **Concrete (QC-Concrete):** cylinders/cubes/beams/grout/masonry; **break-list scheduling** (daily specimens due); machine import (Forney/TestMark/ELE); compressive & flexural strength, % of design; **ACI 214/301/308 statistics** (QC-Statistics).
- **Boring logs (LOGDRAFT):** borehole logs + cross-sections — pulls lab results onto the log. (Future, but design the data hierarchy to support it.)
- **Consolidation & Shear:** future modules; note formulas (Cc/Cr/Cv/Pc/OCR; c/φ, Mohr circles) captured in research for later.

---

## 2. The 8 required tests — concise spec (full detail in JSON + supplement)
1. **Proctor/Compaction** — D698/D1557, T99/T180, D4718. ρt→w→ρd per point; **MDD/OMC via quadratic curve fit**; ZAV; oversize corr.; RC% check. Curve: compaction + ZAV.
2. **CBR** — D1883/T193. Zero-corrected load-penetration; **CBR@2.54 & 5.08mm**, swell%; optional CBR@95%MDD. Curve: load-penetration (+ swell-time).
3. **Sieve/Grain-size** — D6913/C136/D1140 (+ D7928 hydrometer). %passing, D10/D30/D60, Cu, Cc, fractions. Curve: gradation (log) + spec envelope.
4. **Atterberg** — D4318 → LL/PL/PI + **USCS (D2487)** + AASHTO. Curves: flow curve + Casagrande chart.
5. **Moisture content** — D2216. w% = (Mw−Md)/(Md−Mc)×100.
6. **Field density** — D1556/D6938 → ρd + **RC%** vs Proctor; T224 rock corr.
7. **Plate Load** — D1194/BS1377-9/IS1888 → q_ult/q_allow+FS, Ks, Terzaghi scale corr., unload cycle. Curves: q–s, Ks, load/unload, s–t. (Approved prototype `proto_65_11`.)
8. **Chemical** — sulfate (C1580/BS1377-3), chloride (D4327), pH (D4972/G51), organic (D2974). Output: concentrations + **exposure class (ACI318/SBC304)**.

**Cross-cutting that EVERY soil report should carry:** the reference standard(s) cited, the equations used, the auto curve, a pass/fail-colored results table, auto conclusion + recommendations, **triple signatures**, QR + serial. (Matches the approved prototypes + Hamza's "أكواد مرجعية" requirement.)

---

## 3. Auto-classification (build as a shared module)
- **USCS (ASTM D2487):** from %fines, %sand, %gravel, LL, PI, Cu, Cc + Casagrande A-line (PI = 0.73(LL−20)) and U-line. Output group symbol (e.g. SC, CL, GP-GM) + group name.
- **AASHTO (M145):** from gradation + LL/PI → A-1..A-7 + Group Index. Used for road/subgrade rating.
- Feeds Atterberg, sieve, Proctor reports and the consolidated study. High value, none of Hamza's spec mentioned it → **add it**.

---

## 4. Saudi-specific requirements (critical — KSA production)
### SBC 303 (Soils & Foundations)
- Geotechnical investigation + lab program defined by a **registered design professional**; qualified rep on site during boring/sampling.
- **Compacted fill (>300 mm under shallow foundations):** must determine **MDD & OMC** (Proctor), **in-place dry density** (field density), and a **minimum acceptable in-place density as % of MDD** → exactly our Proctor + Field-Density + RC% chain. Surface this RC% acceptance prominently.
- **Special KSA soils — add dedicated handling/flags:** **expansive** soils, **collapsible** soils, **sabkha** soils, vibratory loads. These drive chemical (sulfate/sabkha) + swell/collapse tests and foundation recommendations. The consolidated study should reference SBC 303 chapters.
- Reports should cite **SBC** alongside ASTM/BS/AASHTO (Hamza values reference codes).

### ZATCA Phase 2 e-invoicing (Fatoora) — for the invoicing module
- Invoices = **UBL 2.1 XML** with **cryptographic stamp + UUID + QR**, integrated to ZATCA via **API** for **clearance** (B2B standard) / **reporting** (B2C simplified), near real-time.
- **QR** must carry seller VAT, timestamp, totals (incl. VAT). **5-year** retention. Heavy penalties for non-compliance.
- Compliance waves landing **Jan–Mar 2026**. Design the invoice model now (VAT no., CR, UUID, hash chain, XML, QR); implement the ZATCA integration as **Phase 6** (needs ZATCA onboarding creds — a manual/commercial step from Hamza).

### Localization
- **Arabic-first RTL** (done) + **bilingual AR/EN** test terms on reports; **Hijri + Gregorian** dates; SAR currency; KSA address/CR/VAT fields.

---

## 5. ISO 17025 / QMS features (accreditation-ready → add)
- **Equipment & calibration register:** each instrument (balance, proving ring, sieves, oven, load frame) with calibration date/due, certificate, status; **link equipment to each test result** (traceability).
- **Measurement uncertainty:** optional per-result uncertainty field + method validation data.
- **Metrological traceability:** results traceable to standards; method (standard+version) **version-controlled and linked to each result** so historical reports stay tied to the method in effect.
- **Competency/authorization:** who may perform/review/approve each test (ties into our RBAC + permissions).
- **Controlled documents + audit trail:** we already have the append-only audit log.

---

## 6. Feature roadmap — beyond the owner's request (prioritized)
**Adopt (high value):** USCS/AASHTO auto-classification · multi-standard per test (ASTM/BS/AASHTO/SBC) · spec-envelope overlays + pass/fail coloring · **consolidated geotechnical study (دراسة تربة)** combining tests + bearing capacity + foundation recs (Hamza said «الدراسة») · equipment/calibration register · sample chain-of-custody + lab register · project → borehole → sample → test hierarchy · instrument/load-frame data import · break-list scheduling (concrete) · QC statistics/control charts (ACI) · client portal (login to own certified reports; public scan-verify already) · dashboards/KPIs (money accountant-gated) · notifications/deadlines · bilingual reports · ISO 17025 fields.
**Future modules (same framework):** consolidation, shear/triaxial, R-value, LBR, asphalt (Marshall/extraction/gradation), boring logs/cross-sections.

## 7. Data-model & architecture implications (fold into design)
- Add hierarchy: **project → (borehole/location) → sample → test → result/report**; current `service_requests + samples + tests` extends to this.
- Add: `equipment` + `calibrations`; `methods` (standard+version) referenced by results; `test_specs`/acceptance criteria per project; consolidated-study report type; concrete `mix` + `break_schedule`.
- Test framework stays data-driven: `testKey → {schema, calc(pure, unit-tested), chart, report, standards[], classification?}`. Each test stores raw inputs (JSONB) + computed results (JSONB) + pass/fail + equipment refs + method version.
- Invoice model: ZATCA fields (UUID, hash, XML, QR, VAT/CR) from the start; integration later.
- Certification/verify (Phase 3) unchanged, now also surfaces method/standard + signatories.
