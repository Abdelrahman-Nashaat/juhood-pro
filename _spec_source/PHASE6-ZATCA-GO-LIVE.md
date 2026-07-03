# Phase 6 — ZATCA (Fatoora) e-invoicing — Go-Live & Production-Onboarding Checklist

الحالة: **الوحدة كاملة ومُتحقَّق منها من طرف إلى طرف على البيئة التجريبية (sandbox)**. الانتقال للإنتاج =
تبديل إعداد + تهيئة بأوراق اعتماد حمزة (OTP من بوابة فاتورة). لا يلزم أي تعديل برمجي.

---

## 0. What is already proven (sandbox / developer-portal)
- Onboarding → compliance CSID (M1), UBL 2.1 + hash + XAdES + QR (M2, byte-flip proven),
  chain-safe issue with gap-free ICV/PIH (M3), clearance(standard)=CLEARED + reporting(simplified)
  =REPORTED, credit-note(381)=CLEARED, double-fire idempotent, submission client 4-state.
- Browser E2E: accountant create draft → issue → REPORTED → ICV + QR + immutable + printable
  bilingual tax invoice + XML download. Isolation: technician has no `/finance`, XML route 403.
- Security: `scripts/verify-zatca.mjs` = 17/17 (private-key vault invisible to all authenticated
  roles; `zatca_commit_issue` service-role only; issued invoice ICV/PIH/hash/UUID immutable).

## 1. Environment variables (production — set in Vercel project settings)
| Var | Value |
|---|---|
| `ZATCA_ENV` | `production` (was `sandbox`) |
| `ZATCA_ENC_KEY` | **A FRESH 32-byte base64 key** — generate with `openssl rand -base64 32`. **DO NOT reuse the sandbox key.** This encrypts the EGS private key at rest; losing it makes stored keys unrecoverable. |
| `NEXT_PUBLIC_SITE_URL` | the real domain, e.g. `https://jpro.sa` (bakes into certificate QRs). |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | from the Supabase project (already set locally). |
| `DATABASE_URL` / `DIRECT_URL` | Supabase connection strings (present in `.env.local`). |

`.env.local` stays **gitignored** — the service-role key, PAT, `ZATCA_ENC_KEY`, and any ZATCA
secret must never be committed.

## 2. Seller data (manager, once) — `/settings`
Complete the company National Address **before** onboarding (issue will otherwise reject):
- VAT number (15 digits, `3…3`), CR number.
- building number, street, district, city, postal code, ZATCA industry.

## 3. Production EGS onboarding (Hamza-gated — needs a Fatoora-portal OTP)
Production onboarding differs from the sandbox in two ways, both requiring **Hamza**:
1. **OTP** — log in to <https://fatoora.zatca.gov.sa> → generate an OTP **per EGS device**. Feed it
   to the onboarding panel (`/settings` → ZATCA), which calls `onboardEgsAction("production", otp)`
   → **production-environment compliance CSID**.
2. **Compliance checks before the production CSID.** Unlike the sandbox developer-portal (which
   issued the PCSID directly), the **production and simulation** environments require the taxpayer
   to pass the compliance phase first — submitting the sample documents implied by the EGS invoice
   type flags (`1100` ⇒ 6 docs: standard invoice/credit/debit + simplified invoice/credit/debit) to
   `/compliance/invoices` — **before** `/production/csids` will issue the PCSID.
   - **⚠ Verified boundary:** the app's `completeProductionOnboardingAction` calls `/production/csids`
     directly (which is all the sandbox needed). The compliance-check submission loop is **not yet
     wired**, because it cannot be exercised without a real OTP (sandbox skips it). **Recommended:**
     first run the full flow against the **`simulation`** environment with a simulation OTP from
     Hamza; if `/production/csids` returns a "compliance not completed" error, add a
     `runComplianceChecks` step (sign + submit the 6 documents via the already-proven M2 signer +
     `/compliance/invoices`, which is verified working) before requesting the PCSID. This is the one
     production step that has not round-tripped a live oracle.
3. After the PCSID is stored (`completeProductionOnboardingAction`), the EGS is production-ready.

## 4. Fresh chain (do NOT migrate sandbox data)
- Production starts a **fresh EGS unit + fresh ICV chain** (`last_icv = 0`, first `PIH` = the ZATCA
  seed). Sandbox invoices/chain are throwaway and are never migrated.
- The onboarding flow deactivates any prior active EGS for the environment and inserts a new one, so
  a production onboarding naturally starts clean.

## 5. Clean up sandbox / demo data before go-live
- Remove/soft-delete the sandbox test invoices (e.g. `INV-2026-00014`) and demo clients.
- The sandbox EGS row (`environment='sandbox'`) can be left (it is inert in production) or deleted.
- Reset/remove demo accounts (accountant@/engineer@/technician@/manager bootstrap) — see the
  Phase-4 go-live checklist for the shared cleanup.

## 6. Go-live verification (do these once, live)
1. `node scripts/verify-zatca.mjs` → 17/17 (isolation intact on production data).
2. Issue **one real production invoice** (a low-value simplified one) → confirm `REPORTED` and that
   it appears in the Fatoora portal dashboard.
3. Issue one **standard** invoice → confirm `CLEARED` and that the returned QR (re-stamped by ZATCA)
   scans and resolves.
4. Download its XML and validate it in the ZATCA validator / Fatoora portal.
5. Confirm the printable invoice (`/finance/invoices/[id]/print`) opens and prints with the QR.

## 7. Ongoing operations
- **CSID renewal:** `zatca_egs_units.csid_expires_at` — renew before expiry (re-onboard).
- **Rejections:** monitor `zatca_submissions.status='rejected'` and the invoice ZATCA panel; correct
  via a credit/debit note (never reuse an ICV).
- **Signed-but-not-cleared:** the panel's "إعادة الإرسال" resubmits the persisted XML (idempotent).

## 8. Conscious deferrals (documented, non-blocking)
- **PDF/A-3 with embedded UBL XML** — not implemented; we ship a printable bilingual tax invoice +
  QR + a downloadable XML (the legally-operative artifacts). Revisit if a customer requires PDF/A-3.
- **Production compliance-check submission loop** — see §3.2 (the one unverified production step).
- **`npm audit`:** 4 moderate, all transitive/build-time (Next-internal postcss; `uuid` via
  `exceljs`) — not exploitable in server code; the `exceljs` fix is a breaking downgrade. Accepted.
