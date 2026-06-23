# Juhood Pro — System Design Spec
_Date: 2026-06-23 · Status: DRAFT for user review · Source: `_spec_source/REQUIREMENTS.md` + approved prototypes_

## 1. Overview
A **production** web application for **شركة جهود برو المحدودة (Juhood Pro Ltd)**, a soil & building-materials testing lab in Dammam, KSA. It runs the lab end-to-end: intake of test requests, specialized data entry + automatic calculations for geotechnical tests (GeoSystem-level), professional A4 reports with reference codes/curves/signatures, an Excel formula engine, a certified QR/barcode "stamp" with public verification, role-based access with an audit trail, client financials (accountant-only) with installment tracking, and invoicing (ZATCA-ready).

**Primary users:** internal team (web, desktop-first, Arabic RTL). **Goal:** beat the older prototype — automate the analysis Hamza doubted was possible, and deliver every best-practice feature, not only what was asked.

### Goals
- One unified app (not separate HTML files) that is multi-user, persistent, secure, and deployable.
- Automate the 8 tests' calculations + curves + per-test reports to standards (ASTM/BS/AASHTO/SBC).
- Certified output: serial + QR + "معتمد" stamp + public verification page (anti-forgery).
- Accountant-only client amounts + installment/payment tracking.
- Extensible test framework: adding a test = config + calc module + chart + report template.

### Non-goals (phase-out / later)
- Native mobile apps (web is responsive; field capture is web/PWA).
- Full ZATCA Phase-2 (Fatoorah) integration in v1 — design for it, implement later.
- Boring logs / consolidation / triaxial (not in Hamza's list) — keep framework open.

## 2. Tech stack (locked)
- **Framework:** Next.js (App Router) + TypeScript + React Server Components.
- **UI:** Tailwind CSS + shadcn/ui, **RTL Arabic-first** (Tajawal/Cairo), brand theme navy `#01122C` + gold `#C9A24B`. Bilingual: Arabic UI + English test terms.
- **Backend:** **Supabase** — Postgres + Auth + Row-Level Security (RBAC) + Storage (report images/attachments) + Realtime (notifications). Access via `@supabase/ssr`.
- **ORM/migrations:** Drizzle ORM (typed schema + SQL migrations) over the Supabase Postgres; RLS policies authored in SQL migrations.
- **Spreadsheet/formulas:** **Univer** (Apache-2.0 — safe for a commercial product) for the in-app Excel with live formulas + XLSX import/export. (Avoids Handsontable/HyperFormula commercial/GPL licensing.)
- **Charts:** ECharts (scientific curves: Proctor+ZAV, grain-size log-scale, CBR load-penetration, Casagrande, q–s, etc.).
- **Report editor:** TipTap (Word-like A4 editing, images, drag-reorder).
- **Exports:** **PDF via Playwright/Chromium print** (pixel-accurate A4, reuses installed Playwright); DOCX via `docx`; XLSX via ExcelJS. (`@react-pdf` only if a fully programmatic PDF is later needed.)
- **QR:** `qrcode`; **Barcode:** `bwip-js` (Code128).
- **Validation:** Zod (shared client/server schemas). **State/data:** TanStack Query.
- **Testing:** Vitest (unit, esp. calc engines) + Playwright (E2E). **Deploy:** Vercel + Supabase cloud.

## 3. High-level architecture
- Next.js App Router, route groups: `(auth)`, `(app)` for the authenticated dashboard, `(public)` for `/verify/[serial]`.
- Server Actions + Route Handlers for mutations; RSC for data reads; Supabase client (server + browser) via `@supabase/ssr`.
- **Module structure** (each unit one clear purpose, testable in isolation):
  - `lib/auth` — session, role/permission resolution.
  - `lib/db` — Drizzle schema + queries + RLS-aware helpers.
  - `lib/tests/<testKey>/` — per-test: `schema.ts` (inputs), `calc.ts` (pure functions), `chart.ts` (ECharts spec), `report.tsx` (A4 template). **Pure calc functions are unit-tested against known reference values.**
  - `lib/reports` — report builder, template registry, export (pdf/docx/xlsx).
  - `lib/certification` — serial generator, QR/stamp, verification lookup.
  - `lib/excel` — spreadsheet bindings + formula presets per test.
  - `lib/finance` — client amounts, installments, payments, invoices (ZATCA-ready).
  - `lib/audit` — append-only audit log + helpers.
- A central **test registry** maps `testKey → {schema, calc, chart, report, standards[]}` so the UI, Excel, and report engine are all data-driven and extensible.

## 4. Data model (core entities)
(Postgres; all tables carry `org`/tenant-ready ids, `created_at/by`, `updated_at/by`, soft-delete `deleted_at`.)
- **employees** (= app users; linked to Supabase auth user) — name, email, role, active.
- **roles** + **permissions** + **role_permissions** + **employee_permissions** (granular overrides) — Manager/Engineer/Technician/Accountant + custom.
- **clients** — name, contact, CR/VAT (for invoices).
- **client_financials** *(accountant-only via RLS)* — total_amount, currency, notes.
- **installments** — client_id, sequence, due_date, amount; **payments** — installment_id, paid_amount, paid_at, method, receipt.
- **service_requests** — serial `JPR-2026-00001`, client_id, requested tests, status, site/location, assigned_to, dates.
- **samples** — request_id, sample code, source, depth, description, photos.
- **tests** — request_id/sample_id, test_key, status, performed_by, reviewed_by, standard_ref.
- **test_data** — test_id, JSONB raw inputs (validated by per-test Zod schema), computed results JSONB, pass/fail.
- **reports** — test_id or request_id (for consolidated study — see open Q2), template_id, serial, status (draft/approved), content JSON (TipTap), generated_pdf_path, signatures.
- **report_templates** — name, test_key, layout JSON, header/footer, reference codes.
- **certifications** — serial, entity (report/request), qr_payload, issued_by, issued_at, status (valid/revoked) → drives `/verify/[serial]`.
- **invoices** + **invoice_items** — request/client, amounts, VAT, ZATCA fields, status.
- **attachments** — Supabase Storage object refs (images, files) linked to any entity.
- **audit_log** — append-only: actor, action, entity, before/after, timestamp, ip.
- **notifications** — recipient, type, payload, read_at (Realtime).

## 5. Roles, permissions & audit
- Roles (defaults): **Manager** = full; **Engineer** = create/edit own reports + run tests; **Technician** = enter test data only; **Accountant** = financials/invoices + sees client amounts. Manager can grant per-employee permission overrides.
- Enforced in **two layers**: (1) Postgres **RLS** policies (source of truth — e.g., `client_financials` readable only by accountant/manager); (2) app-layer guards for UX.
- **Edit/delete of reports** restricted to Manager or per granted permission; unauthorized attempts are rejected **and** written to `audit_log`.
- Every create/edit/delete/approve/print/verify-view is audited.

## 6. Serial numbers, certification & public verification (HIGH PRIORITY)
- Serial format `JPR-{YYYY}-{seq:05d}` issued atomically per entity (request, report, invoice).
- **Certified stamp**: generate a printable label (A6/sticker + inline) containing the logo, serial, **"معتمد / CERTIFIED"**, issue date, and a **QR + Code128 barcode** encoding `https://jpro.sa/verify/{serial}` (configurable domain; dev uses deploy URL).
- **Public `/verify/[serial]`** (no login): resolves only **valid** serials → shows client/project, test/report summary, approval status, signatories, issue date, and an **authenticity badge** ("وثيقة معتمدة من شركة جهود برو"). Unknown/tampered/revoked → clear "not certified" page. View is audited.
- Anti-forgery: serials are non-guessable (serial + short HMAC token in the QR), revocable; only `status=valid` resolves.

## 7. Test-module framework & the 8 tests
Each test is a self-contained module under `lib/tests/<key>/` with pure, unit-tested calc functions. Exact fields/formulas are taken from **the approved prototypes** (`_spec_source/prototypes/`: Plate Load = proto_65_11, Proctor = proto_69_12) + the cited standards + Hamza's sample report (open Q1).

| key | Test | Standards | Core computed | Curve |
|-----|------|-----------|---------------|-------|
| proctor | Proctor / Compaction (Std & Modified) | ASTM D698/D1557, AASHTO T99/T180 | MDD, OMC (quadratic regression), ZAV, D4718 oversize corr., RC% | compaction + ZAV |
| cbr | CBR / California Bearing Ratio | ASTM D1883, AASHTO T193 | CBR @2.54/5.08mm, swell | load–penetration |
| sieve | Sieve / Grain-Size | ASTM D6913/C136 | D10/D30/D60, Cu/Cc, %fractions | gradation (log) |
| atterberg | Atterberg Limits | ASTM D4318 | LL/PL/PI, **USCS class** | flow + Casagrande |
| moisture | Moisture Content | ASTM D2216 | w% | — |
| density | Field Density (Sand Cone) | ASTM D1556/D6938 | ρd, RC% vs Proctor | — |
| plate_load | Plate Load Test | ASTM D1194, BS 1377-9, IS 1888 | q_ult/q_allow+FS, Ks, Terzaghi scale corr., unload cycle | q–s, Ks, load/unload, s–t |
| chemical | Chemical Analysis | sulfates/chlorides/pH/organic | concentrations vs limits, pass/fail | — |
(CBR≡California Bearing Ratio; Compaction≡Proctor → 8 unique modules. Concrete/asphalt tests kept as future modules via the same framework.)

Each report embeds: reference codes, the equations used, the auto chart, a results table with pass/fail coloring, auto conclusions, **triple signatures** (Technician + Engineer + Quality Manager), QR + serial.

## 8. Report engine & Excel engine
- **Report builder:** A4 templates per test + free "from-scratch" report; TipTap rich editing; add images (configurable count); drag-reorder sections; fixed branded header/footer; live preview; print **single report alone** (clean A4). Export **PDF + DOCX + XLSX**. Templates are user-manageable (add/edit/arrange).
- **Excel engine:** in-app spreadsheet with real formulas (SUM/AVG/IF/VLOOKUP…), locked formula cells, import/export XLSX; per-test preset sheets; results flow into the report automatically. Each report saved with its own sheet + chart + attachments.
- **Field→auto-report flow:** technician uploads field measurements (web/PWA form or XLSX import) → calc engine computes → report auto-generates in the lab's format (matched to Hamza's sample, Q1).

## 9. Cross-cutting
- **i18n/RTL:** Arabic primary (RTL), English test terminology; `next-intl`; Hijri+Gregorian dates.
- **Notifications:** Supabase Realtime → in-app bell + (later) email via Resend.
- **Archive & files:** all reports/contracts/images in Supabase Storage, linked + searchable.
- **Invoicing/ZATCA:** invoice model with VAT + ZATCA fields now; e-invoice (Fatoorah Phase-2 QR/XML) implemented in phase 5.
- **Security:** Supabase Auth (email/password + optional OTP), RLS everywhere, audited mutations, non-guessable certified serials, secrets in env. Reviews via `/security-review` + `npm audit` + CodeRabbit (semgrep unavailable on Windows).
- **Testing:** Vitest unit tests for every calc module against **known reference datasets** (calculation correctness is safety-critical); Playwright E2E for core flows (login, create request, enter data, generate+verify report).

## 10. Build phases (approved order)
1. **Foundation:** Next.js + brand UI shell (RTL) + Supabase Auth + RBAC + DB schema/migrations + dashboard.
2. **Core ops:** clients (+ accountant amounts/installments/payments), service requests + serials, employees, audit log.
3. **Certification:** stamp + QR/barcode + public `/verify/[serial]`.
4. **Test modules (8):** one by one — start Plate Load + Proctor (prototyped) — calc + chart + per-test report each.
5. **Report engine + Excel engine:** A4 builder, templates, reference codes, signatures, exports; spreadsheet + formulas; field→auto-report.
6. **Invoicing + ZATCA + notifications + archive**, then production deploy.

> This master spec covers the whole system. Each phase gets its **own implementation plan** (via writing-plans) and is built/tested before the next — so scope stays manageable.

## 11. Open questions (to Hamza — async, non-blocking; defaults chosen meanwhile)
1. ⭐ A real **completed report per test** (xlsx/pdf/photo) — pins formulas + layout + acceptance criteria. _Default: standards + prototypes._
2. Is there a **consolidated "دراسة تربة"** doc (multi-test + bearing capacity + foundation recommendations) distinct from per-test reports? _Default: support both; `reports` can attach to a request as a consolidated study._
3. Confirm **roles & default permissions** (others beyond Manager/Engineer/Technician/Accountant?). _Default: those four + custom overrides._
4. **ZATCA/invoicing**: VAT no., CR no., need compliant e-invoices now? _Default: model now, integrate phase 5._
5. **Most-used tests** for build priority. _Default: Plate Load + Proctor first._
6. **Logo** as standalone SVG/PNG. _Default: derive from the flyer asset._

## 12. Assumptions
- Single lab/organization for v1 (schema is tenant-ready for future expansion).
- Desktop-first responsive web; field capture via responsive web/PWA.
- Production hosting: Vercel + Supabase cloud; one Supabase account to be created (manual step, guided).
