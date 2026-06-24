# Juhood Pro — Master Requirements (consolidated)

> Source of truth = the claude.ai conversation `8a54815b-...` (raw + transcripts in this folder)
> plus two WhatsApp requests from the owner. This document consolidates everything for the build phase.
> Status: **production-ready app that WILL be used** — not a prototype.

---

## 1. Company / Brand identity (from the logo image)

- **Name (AR):** شركة جهود برو المحدودة — لاختبار التربة والمواد
- **Name (EN):** Juhood Pro Company Limited — Soil & Materials Testing
- **Owner:** Eng. Hamza Abu Turki (حمزة أبو تركي)
- **Slogan:** «جودة نختبرها.. وثقة نبني عليها» (Quality we test.. trust we build upon)
- **Brand colors:** deep navy `~#01122C` / `#0A1A3A` + gold `~#C9A24B` / `#B8860B`
- **Logo:** gold + navy geometric "JP" monogram (in `assets/jhood_logo.webp`)
- **Services shown:** soil testing, concrete testing, asphalt testing, building-materials testing
- **Phone:** +966 55 929 9897 · **Web:** www.jpro.sa · **Address:** Dammam – Al-Faisaliyah – Abu Bakr Al-Siddiq St.
- Verify-URL pattern used in QR codes: `jpro.sa/verify/JPR-2026-XXXXX`

---

## 2. Users, roles & permissions (msg 14, 32, 33, +WhatsApp)

- Primary users: **internal team** (web app, desktop/laptop first).
- Roles: **مدير (Manager/Admin)**, **مهندس (Engineer)**, **فني (Technician)**, **محاسب (Accountant)**, (+ optional **Client** read-only portal later).
- **Granular RBAC**: the Manager grants per-employee permissions. Edit/delete of reports is restricted to Manager or per permission granted.
- **Audit log**: every edit/delete/reject recorded with timestamp + actor. Unauthorized attempts are rejected AND logged.
- Role defaults: Manager = full; Engineer = edit own reports; Technician = enter results only; Accountant = financial only.

---

## 3. Two owner requests sent via WhatsApp (NOT in the chat — must implement)

1. **Accountant-only client amounts + payment tracking.** When adding a client, also enter the **amount**. The amount is **visible only to the Accountant role**. The system **tracks payments** and lets you **set the number of installments**. → accounts-receivable / installment ledger per client, gated behind accountant role in both API and UI.
2. **Auto-generated report = same as the Excel.** The report must **generate automatically**, matching the company's **existing Excel template/format**, populated from the **data uploaded from the field/site** by technicians. → Build standard-compliant automated calculations; sample .xlsx is now *nice-to-have* for exact layout (see clarification below), not a hard blocker.

3. **Certified barcode/QR "stamp" + public verification (HIGH PRIORITY).** Hamza (2026-06-23) clarified: the goal is automating analysis/formulas/study; as a minimum he'd accept a "barcode stamp" app. We deliver BOTH. The certification feature: enter client/report data → **print an "معتمد/Approved" stamp/label with a barcode/QR** (like an official seal) → stick on the transaction/report → **scanning shows the client data + that it is approved + authentic + belongs to Juhood Pro**. Implement a **public verification page** (`jpro.sa/verify/JPR-2026-XXXXX`) that resolves only valid serials and shows the certified record + authenticity badge. This elevates the existing QR/serial requirement to a core, top-priority module.

---

## 4. Core platform features (from the chat)

- **Dashboard** — KPIs + charts (pie + monthly bars) + recent requests + live activity log.
- **Service requests** — create/filter, statuses, auto **serial number** `JPR-2026-00001` (JPR = Juhood Pro).
- **QR / barcode on every transaction & report** (msg 16, 52). Real scannable QR → verify URL. Anti-forgery: no valid QR = not approved. Log who opened/printed.
- **Clients** management (CRUD) + (accountant) amounts/payments.
- **Invoices** — issue/track payments; **ZATCA e-invoicing** integration (Saudi) noted as a need.
- **Employees** — CRUD; appear automatically in requests + permissions.
- **Notifications** — operations + deadlines.
- **Archive** — store all reports + contracts with full attachments.
- **Reports saved individually** with all their attachments + their own charts/Excel (msg 48, 51).
- Create a report **from scratch** step-by-step; **print/export a single report alone** (no sidebar/buttons), clean A4 (msg 52, 53).

### 4.1 Report builder (msg 20, 21, 38, 39)
- A4 size; Word-like editing (TipTap), add images, drag-reorder sections, editable result tables.
- Fixed header (logo + company data) + fixed footer on every page.
- **Reference codes** (ASTM / BS / AASHTO / Saudi code) shown in every report — ~6 refs per test.
- Scientific **equations** written clearly; auto **conclusions/recommendations** based on results (pass/fail coloring).
- **Triple signatures**: Technician + Engineer + Quality Manager.
- Auto QR + serial in each report.
- Export: **PDF (real)** + **Word/DOCX** + **XLSX**.

### 4.2 Excel engine (msg 22, 23)
- Real spreadsheet with **Excel formulas** (SUM, AVG, IF, VLOOKUP, etc.), locked formula cells, import/export XLSX, results auto-flow into the report. (Handsontable+HyperFormula or Univer.)

### 4.3 Charts (msg 30, 31, 48)
- Per-report charts, editable inline (data ↔ chart live), line/bar toggle, color change, export PNG, attach to report. Scientific curves: Proctor curve + ZAV line, grain-size (log scale), CBR load-penetration, Casagrande LL plot, q–s settlement, etc.

---

## 5. Test modules — GeoSystem parity (msg 36, 58, 60, 62)

Owner explicitly wants **"the same tests, test tabs (خانات), and properties (خصائص)" as GEOSYSTEM** (geosystemsoftware.com) — i.e. specialized per-test data entry, automatic calculations, professional curves, USCS/AASHTO auto-classification, per-spec reports.

**Required list (msg 36)** — note CBR == California Bearing Ratio, and Compaction == Proctor, so 8 unique:

| # | Test | Standard(s) | Key inputs / computed | Curve |
|---|------|-------------|------------------------|-------|
| 1 | **Proctor / Compaction** (Std & Modified) | ASTM D698 / D1557, AASHTO T99/T180 | layers/blows/hammer auto by method; ρt→w%→ρd; quadratic regression → **MDD & OMC**; ZAV; D4718 oversize correction; RC% check vs field density | compaction curve + ZAV |
| 2 | **CBR / California Bearing Ratio** | ASTM D1883 / AASHTO T193 | penetration points, proving ring, swell data, 2.54/5.08 mm | load–penetration |
| 3 | **Sieve Analysis / Grain Size** | ASTM D6913 / C136, #200 wash | ~15 sieves, D10/D30/D60, Cu/Cc, % gravel/sand/fines | gradation (log scale) |
| 4 | **Atterberg Limits** | ASTM D4318 | LL regression curve, PL, PI; **USCS auto-classify** + Casagrande chart | flow curve + Casagrande |
| 5 | **Moisture Content** | ASTM D2216 | wet/dry/tare → w% | — |
| 6 | **Field Density (Sand Cone)** | ASTM D1556 / D6938 | sand cone / nuclear; ρd, RC% vs Proctor | — |
| 7 | **Plate Load Test** | ASTM D1194 / BS 1377-9 / IS 1888 | plate dia, proving ring/load cell, slow/quick, 2–4 dial gauges; q_failure/q_ult/q_allow + FS; Ks; Terzaghi scale correction; unload cycle | q–s, Ks, load/unload, settlement–time |
| 8 | **Chemical Analysis** | (sulfates, chlorides, pH, organic) | concentrations + limits/pass-fail | — |

> Already prototyped in the chat at GeoSystem level: **Plate Load Test** and **Proctor Test** (as standalone HTML). Use as functional reference for depth of calculations expected.

Also relevant to the lab's services (concrete/asphalt/building materials) — likely future: Concrete compressive/flexural strength, Marshall asphalt, etc. Build the test framework to be **extensible** (add a test = config + calc module + report template).

---

## 6. Engineering domain note (msg 74)
Last open question (unanswered): "Is reducing/closing column rebar spacing allowed per the Saudi code (SBC)?" — domain Q&A; indicates they value embedded **Saudi Building Code (SBC)** references. Keep SBC alongside ASTM/BS/AASHTO in the reference library.

---

## 7. What the chat produced (prototypes only — localStorage, single-file HTML)
v1→v4 admin system + unified app + Plate Load Test + Proctor Test. These are **prototypes**; production needs real backend, DB, auth, multi-user, real PDF/DOCX/XLSX export, file storage. The chat assistant repeatedly flagged this gap.

---

## 8. Recommended production architecture (proposal — to confirm with user)
- **Frontend+Backend:** Next.js (App Router) + TypeScript, RTL Arabic-first (Tajawal/Cairo), shadcn/ui + Tailwind, brand theme.
- **DB:** PostgreSQL (Neon via Vercel Marketplace) + Prisma or Drizzle.
- **Auth + RBAC:** Auth.js/Clerk + custom granular permissions + audit log.
- **Spreadsheet:** Univer or Handsontable + HyperFormula.
- **Charts:** ECharts (log-scale + scientific) / Recharts.
- **Report editor:** TipTap; **PDF:** Playwright/Puppeteer print or @react-pdf; **DOCX:** `docx`; **XLSX:** ExcelJS/SheetJS.
- **QR:** `qrcode`; **Barcode:** `bwip-js`.
- **i18n:** Arabic primary + English test terms (bilingual reports).
- **Deploy:** Vercel; storage: Vercel Blob for images/attachments.
- **ZATCA** e-invoicing module (phase 2).
- Field data capture flow → auto report (the WhatsApp Excel requirement).

---

## 9. Open items to get from Hamza (via the user)
1. **Sample Excel report template** (critical — for the auto-report format/formulas).
2. Confirm exact roles list & default permissions.
3. CR/commercial data for invoices + ZATCA (VAT no., etc.).
4. Any existing test data samples per test (to validate calculations).
5. Concrete/asphalt test scope for phase 2.

---

## 10. Benchmark-driven additions (from `benchmark/benchmark.md` — research phase)
Full research in `_spec_source/benchmark/` (`benchmark.md` master + `geosystem-research.json` 6 tests + `benchmark-supplement.md`). Key things to BUILD beyond the original ask:
- **USCS (ASTM D2487) + AASHTO (M145) auto-classification** shared module (feeds Atterberg/sieve/Proctor/study).
- **Multi-standard per test** (ASTM/BS/AASHTO/SBC) + **spec-envelope overlays** + pass/fail coloring.
- **Consolidated geotechnical study (دراسة تربة)** report = multiple tests + bearing capacity + foundation recommendations (Hamza's «الدراسة»).
- **Data hierarchy** project → borehole/location → sample → test → result/report (gINT/OpenGround pattern); extends current requests+samples+tests.
- **SBC 303 (KSA):** compacted-fill chain (MDD/OMC → field density → **min RC% acceptance**) must be prominent; add flags/handling for **expansive, collapsible, sabkha** soils; cite SBC in reports.
- **ZATCA Phase 2 e-invoicing:** invoices = UBL 2.1 XML + cryptographic stamp + UUID + QR + API clearance/reporting + 5-yr retention. Model the fields now; integrate in Phase 6 (needs ZATCA onboarding creds from Hamza).
- **ISO 17025 readiness:** equipment + **calibration register** linked to results; method (standard+version) version-controlled & linked to each result; optional measurement uncertainty; competency/authorization via RBAC.
- **GEOSYSTEM adoptions per test:** one-point LL/Proctor, omit-points, CBR zero/linearity correction + CBR@95%MDD + swell-time, AASHTO T224 rock correction, field-density project rollups/stats, concrete break-list + machine import + ACI 214/301/308 stats.
- **Bilingual AR/EN reports + Hijri/Greg dates + SAR.**
- Future modules (same framework): consolidation, shear/triaxial, R-value, LBR, **asphalt** (Marshall/extraction), boring logs/cross-sections.
