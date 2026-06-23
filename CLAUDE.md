# Juhood Pro — Project Orientation (read first)

**What this is:** a production web app for **شركة جهود برو المحدودة / Juhood Pro Ltd** (Dammam, KSA) — a soil & building-materials testing lab. Owner: **Eng. Hamza Abu Turki**. The on-machine user (alhemyari003@gmail.com) relays to Hamza. Communicate in **Arabic**. This **WILL be used in production** — not a prototype.

## Source of truth
- **`_spec_source/REQUIREMENTS.md`** — consolidated master spec. READ THIS FIRST.
- `_spec_source/transcript_full.md` / `transcript_user_only.md` — the original claude.ai conversation the whole project is based on (76 msgs).
- `_spec_source/conversation_raw.json` — raw conversation.
- **`_spec_source/prototypes/`** — 13 recovered HTML prototypes the owner already approved. Most precise reference for fields/formulas/UI. Key: `proto_65_11.html` (Plate Load Test), `proto_69_12.html` (Proctor), `proto_73_13.html` (unified app), `proto_43/47/51/53` (admin v1–v4).
- `_spec_source/assets/jhood_logo.webp` — brand/logo. Colors: navy `#01122C` + gold `#C9A24B`. Slogan «جودة نختبرها.. وثقة نبني عليها». jpro.sa · +966 55 929 9897 · Dammam.

## Working principles (from the user, emphasized)
- Build **beyond** what Hamza explicitly asked — implement all best-practice features he didn't mention; don't wait to be asked.
- Full machine access; cost/time not constraints — optimize for the **best final result**.
- Bypass-Permissions mode for the build. Ultracode ON but applied selectively (architecture, the 8 test calc modules, security/code review).

## Tooling
- MCP (local scope, this project): **playwright** (E2E), **serena** (semantic code nav) — activate after the next Claude Code restart. Plus plugin MCP: figma, context7, vercel, chrome-devtools.
- CLIs: git, gh, Vercel CLI, Node 24, npm, Python 3.14, uv. semgrep skipped (no Windows support → use `/security-review` + `npm audit` + CodeRabbit later).
- UI/UX: `frontend-design`, `vercel:shadcn`, `figma`, `chrome-devtools a11y` skills (already available).

## Proposed stack (confirm in planning)
Next.js (App Router) + TS, Arabic RTL (Tajawal/Cairo), shadcn/ui + Tailwind brand theme; Postgres (Supabase leading, or Neon) + Drizzle/Prisma; Auth + granular RBAC + audit log; Univer/Handsontable+HyperFormula (Excel); ECharts (scientific curves); TipTap (A4 report editor); PDF via Playwright/print or @react-pdf; DOCX via `docx`; XLSX via ExcelJS; QR via `qrcode`, barcode via `bwip-js`; Vercel + Blob; ZATCA e-invoicing (phase 2).

## claude.ai re-access (login is precious — Hamza must send codes)
Durable logged-in Chrome profile at `C:\hamza_claude\_auth\chrome-claude-profile`. Relaunch:
`chrome.exe --remote-debugging-port=9222 --remote-allow-origins=* --user-data-dir="C:\hamza_claude\_auth\chrome-claude-profile" "https://claude.ai/new"` then puppeteer-connect to 127.0.0.1:9222.

## Current phase
**Planning/architecture (no app code yet).** Next: lock stack + data model + RBAC + the 8 tests + reports/Excel/certification, then build. Detailed memory in the project memory dir (`MEMORY.md`).
