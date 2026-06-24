# Juhood Pro — Benchmark Supplement (Density, Chemical, Lab Workflow, Features)

> Companion to `geosystem-research.json` (full structured research for **6 tests**: proctor, cbr, sieve, atterberg, moisture, plate_load).
> This file covers the **2 remaining tests** (density, chemical) authored from standards + domain expertise, plus the lab workflow, report checklist, and high-value features to add. Verify exact field labels/limits against Hamza's sample report when available.

---

## 7) Field Density — Sand Cone (ASTM D1556) / Nuclear (ASTM D6938)
Purpose: in-place dry density of compacted fill, then **Relative Compaction RC%** vs the Proctor MDD.

**Inputs — Sand Cone (D1556):**
| field | unit | notes |
|---|---|---|
| method | enum | Sand Cone (D1556) / Nuclear (D6938) |
| sandDensity_ρsand | g/cm³ | calibrated bulk density of the standard sand |
| coneSandMass_Mcone | g | sand to fill cone + base plate (calibration constant) |
| jarBefore | g | mass of (jar+cone+sand) before test |
| jarAfter | g | mass of (jar+cone+sand) after filling hole+cone |
| wetSoilMass_Mwet | g | mass of moist soil excavated from the hole |
| moisture w% | % | from a subsample (D2216) or nuclear probe |
| requiredRC | % | spec, e.g. ≥95% |
| MDD_ref | g/cm³ | from the matching Proctor (linked) |

**Computed:**
- Sand used in hole+cone: `Msand = jarBefore − jarAfter`
- Sand in hole: `Mhole = Msand − Mcone`
- Hole volume: `V = Mhole / ρsand`
- Wet density: `ρt = Mwet / V`
- Dry density: `ρd = ρt / (1 + w/100)`
- **Relative Compaction: `RC% = ρd / MDD_ref × 100`** → pass if `RC% ≥ requiredRC`
- Nuclear (D6938): ρt and w read directly (count ratios vs standard count) → same ρd, RC%.

**Curve:** none (single result; optional bar of RC% vs required). **Report sections:** standard, location/layer/elevation/station, linked Proctor MDD/OMC, ρt, w%, ρd, RC%, pass/fail, signatories, QR.

---

## 8) Chemical Analysis of Soil (sulfates, chlorides, pH, organic)
Purpose: aggressivity of soil/groundwater to concrete & steel (foundation durability) + organic content.

**Sub-tests, standards, inputs, outputs:**
| sub-test | standard | input | output |
|---|---|---|---|
| Water-soluble **sulfate** (SO₄ / SO₃) | ASTM C1580 / BS 1377-3 | extract ratio (e.g. 1:2 or 2:1), titration/gravimetric/IC reading | % SO₄ (and mg/kg, and in groundwater mg/L) |
| **Chloride** (Cl⁻) | ASTM D4327 (IC) / BS 1377-3 (Mohr titration) | titration volume / IC | % Cl (mg/kg) |
| **pH** | ASTM D4972 / G51 / BS 1377-3 | 1:1 or 1:2.5 soil:water suspension | pH value |
| **Organic matter** | ASTM D2974 (loss on ignition) | dry mass, ignited mass | % organic = (m_dry − m_ign)/m_dry ×100 |
| (optional) carbonate, gypsum, TDS, total soluble salts | BS 1377-3 | — | % |

**Acceptance / classification (cite in report):** sulfate **exposure class** per **ACI 318 / SBC 304** (S0 <0.10% , S1 0.10–0.20% , S2 0.20–2.0% , S3 >2.0% water-soluble SO₄ in soil by mass) → drives cement type & w/c; chloride class per ACI/SBC for steel corrosion. Output a pass/fail + exposure-class badge.

**Curve:** none (bar chart of concentrations vs limits). **Report:** standards, extraction method, each concentration, exposure class, recommendations (cement type, protection), signatories, QR.

---

## Lab workflow (end-to-end)
`Intake (client + request + serial)` → `Sample registration & chain-of-custody (code, source, depth, photos)` → `Assign test(s) + standard/method` → `Technician enters field/lab data` → `Auto-calc results + curve + pass/fail` → `Engineer review` → `QA manager approval` → `Report issued + CERTIFIED (QR/serial/stamp)` → `Public verify page` → `Invoice (accountant)`. Every step audited.

## Professional report checklist (every report)
Branded header (logo + company + accreditation mark) · report no + **QR + serial** + date (Hijri+Greg) · project & client · sample data (source/depth/location/station) · **standard + method** cited · equipment + calibration ref · results table (pass/fail colored) · scientific curve(s) · conclusion + recommendations (auto, editable) · **triple signatures** (technician/engineer/QA) · page x/y footer.

## Features to add beyond the owner's request (prioritized)
1. **USCS + AASHTO auto-classification** (from Atterberg + gradation) — S, high value; feeds every soil report.
2. **Consolidated geotechnical study (دراسة تربة)** — combine multiple tests + bearing capacity + settlement + foundation recommendations into one report (Hamza said «الدراسة»). M–L, high value. *(open question Q2)*
3. **Equipment & calibration register** (asset, last/next calibration, link to tests) — ISO 17025. M.
4. **Sample chain-of-custody + lab log** (received/assigned/in-progress/done). M.
5. **Concrete QC statistics + control charts** (ACI 214/318) for cube/cylinder strength. M (concrete scope).
6. **Instrument/balance data import** (CSV/serial) to cut manual entry & errors. M.
7. **Client portal** (login to view own certified reports; scan-to-verify already public). M.
8. **Deadline/notification engine** (due dates, overdue alerts) — Realtime. S.
9. **Dashboards/KPIs** (throughput, pass rate, revenue) — accountant-gated for money. S.
10. **Bilingual AR/EN reports** + Hijri/Greg dates. S.
11. **ISO 17025 accreditation fields** (scope, cert no., uncertainty). S.
12. **Multi-standard switching per test** (ASTM/BS/AASHTO/SBC) — already in design. S.

> Pending full web-research (next limit reset, optional): deeper GEOSYSTEM QC-Density page details + market LIMS feature sweep. The above is implementation-ready meanwhile.
