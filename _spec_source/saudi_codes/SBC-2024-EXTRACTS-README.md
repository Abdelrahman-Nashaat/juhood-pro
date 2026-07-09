# SBC 303/304 AR 2024 — full-text extracts (official viewer)

**Extracted:** 2026-07-06, from the OFFICIAL sbc.gov.sa ProtectedPDF viewer links (no login was required; links surfaced on official BCDetails pages — evidence in `C:\Users\WindowS 10\Documents\vpn  للسعودية\official-source-confirmed-only\`).

| File | Source | Pages | Viewer link |
|---|---|---|---|
| `SBC303-AR-2024_full-text-extract.txt` | الكود السعودي للتربة والأساسات SBC 303-AR-2024 | 110 | https://view.protectedpdf.com/nPAhVF |
| `SBC304-AR-2024_full-text-extract.txt` | الكود السعودي للمنشآت الخرسانية SBC 304-AR-2024 | 218 | https://view.protectedpdf.com/ayqXwH |

**Method:** headless/headful Chrome + WebViewer's own `Document.loadPageText(page)` API (the same text layer the viewer shows for selection/search). Script: session scratchpad `sbc-reader/extract.mjs`.

## ⚠️ Known extraction artifacts (MUST read before citing)

1. **Embedded LTR runs are REVERSED** inside RTL text: `4202-RA-403 CBS` = "SBC 304-AR-2024", `noitceS` = "Section", section numbers like `1.1.3.91` = "19.3.1.1", `91` = chapter "19", `02` = chapter "20". Numbers in running text are frequently reversed: `57.0` = 0.75, `05 مم` = 50 mm, `60.0 %` = 0.06%.
2. **Some Arabic letters are dropped or split** by the text layer: «غي» = «غير», «الكلو ريد» = «الكلوريد», «كبيتات» may appear for «كبريتات». Grep with letter-dropped variants too.
3. Cover pages have unmapped glyphs (א boxes) — ignore.
4. Tables may lose their grid structure (cells linearized); verify table values against surrounding prose and both digit orientations.

**Rule for the Formula Trust Model:** these extracts are a legitimate PRIMARY-SOURCE READ of the official 2024 Arabic editions, suitable for verifying/lifting Tier-B Saudi items — but any numeric threshold cited from them must be confirmed with BOTH digit orientations considered and, where possible, cross-checked against the ACI 318-19 / IBC counterpart (SBC 304-2024 Ch.19 mirrors ACI 318-19 Ch.19 structurally; SBC 303-2024 follows IBC-style chapters).

Key locations found so far:
- SBC 304-2024: الباب 19 «متطلبات ديمومة الخرسانة» — §19.3 exposure categories/classes (فئات وأصناف التعرض), §19.3.2 mix requirements, §19.3.4 chloride-ion limits (C1 galvanized-forms rule), grout chloride 0.06% (ASTM C1218).
  - **Verified 2026-07-09:** the 2024 AR text does NOT republish the sulfate table («كبريتات» appears nowhere) — §19.3.2.1 defers the requirements table by reference (ACI 318-19 structure), and §19.3.4 defines chloride limits per IN-CONCRETE exposure class only ⇒ no Saudi soil-chloride durability class exists in the current code (2007 soil-Cl table superseded). The chemical module's certified stance is therefore CONFIRMED against the 2024 edition.
- SBC 303-2024: الباب 5 القواعد المنفصلة، الباب 8 القواعد المشتركة والحصيرة (settlement rules §8.5.2–8.5.4; mats differential = 75% of total when < 50 mm).
  - **الباب 11 «التصميم للتربة السبخية» — §11.5 (page 78, verified 2026-07-09):** sulfate-resisting cement; min cement content **370 kg/m³** (extract shows `073`); max w/c **0.40** for corrosion (`4.0`) / **0.45** for sulfate (`54.0`); **epoxy-coated** reinforcement; min cover **75 mm** (`57 مم`). Cross-checked against SBC 303-2018 EN §11.5.3 (identical values) → lifted into the chemical module's sabkha advisory (src/lib/tests/chemical/calc.ts CITE_SABKHA).
  - **§2 sabkha-suspicion criteria (page 27–28):** very soft soil SPT N=0–8 (ASTM D1586), variable precipitated salts, HIGH soluble-salt content, large chemical variability, high lateral/vertical deposit variability, hard crust when wetted.
  - §2 collapsible-soil criteria: field dry density < 17 kN/m³ (`71`, D1556), clay 10–30% (`01`–`03`, D422), collapse index > 1% (D5333).
