# KarSaathi (working name)

A personal, local-first income-tax workspace for India — a Quicko-style DIY tax
site for **one person at a time**, built to sit on top of the owner's own data:
OnesuQ trading output, broker tradebooks, and (optionally) Google Sheets as the
durable copy.

> **Status: Phase 1 live shell** — public repo + GitHub Pages at
> **https://rajguptacode.github.io/karsaathi/** (Dashboard, Settings, tax-year
> switch, profile, snapshots and JSON backup; money/state/rules modules with
> tests). Tax engine, importers and the rest arrive in Phases 2–7 — see
> [docs/plan.md](docs/plan.md). Docs remain the contract.

## Quickstart

```sh
# preview on Termux / any machine (no build step)
python3 -m http.server 8000     # open http://localhost:8000/
node --test                     # run the test suite (Node 20+; zero deps)
```

Live preview: **https://rajguptacode.github.io/karsaathi/**

## What it will do (v1)

1. Import real trades — OnesuQ tax export (`data/tax/itr_<fy>.json`) or a broker
   tradebook CSV — and compute equity STCG/LTCG + F&O / intraday business income.
2. Add salary (Form 130 / Form 16), house property, other income, deductions,
   TDS / advance tax by hand (no PDF OCR in v1).
3. Compute tax under old and new regime for **AY 2026-27 (FY 2025-26)** and
   **Tax Year 2026-27 (FY 2026-27, Income-tax Act 2025)**, with rebate, marginal
   relief, surcharge (with marginal relief), cess, set-off and carry-forward.
4. Run a **review checklist** (mismatch with AIS/26AS totals, deduction caps,
   regime-illegal deductions, missing TDS, form choice) before anything is
   exported.
5. Export a working paper (print / JSON / CSV) you can hand to a CA or use to
   fill the portal.
6. Keep everything in the browser (`localStorage` + snapshots + JSON backup),
   with an optional one-click push/pull to **your own Google Sheet** through
   your own Apps Script bridge (same pattern as `dhan-money-tracker`).

**Not in scope for v1:** filing directly on the income-tax portal, AIS/26AS
auto-fetch from the portal, GST, notices, crypto/VDA, foreign income, NRI,
expert marketplace, payments, OCR of PDFs.

## Documentation map

| Doc | What it answers |
| --- | --- |
| [docs/research.md](docs/research.md) | Competitor research: Quicko, ClearTax, TaxBuddy, Tax2Win, TaxCare — features, pricing, UX patterns, what REA found in their shipped frontends, and Quicko's developer-API architecture. |
| [docs/domain.md](docs/domain.md) | The tax rules we must encode (Tax Year 2026-27 / Act 2025, AY 2026-27 / Act 1961), form renames, rates, capital gains, set-off, advance tax, data sources. |
| [docs/product.md](docs/product.md) | PRD: user, journeys, requirements (FR), review checks (RC), form recommender, success criteria. |
| [docs/design.md](docs/design.md) | Look & feel (reuses the Dhan design language), pages, components, copy tone. |
| [docs/architecture.md](docs/architecture.md) | System design, stack decisions, reuse of `onesuq/tax` as the reference engine, Google Sheets bridge, privacy/security. |
| [docs/data-model.md](docs/data-model.md) | State schema v1, computed models, Sheet tabs, import contracts (OnesuQ, tradebook). |
| [docs/plan.md](docs/plan.md) | Phased roadmap with tasks, acceptance criteria, and which subagent does what. |
| [docs/qa.md](docs/qa.md) | Test strategy and the golden-case list for the tax engine. |
| [docs/questions.md](docs/questions.md) | Open decisions that block or steer Phase 1 — with recommended defaults. |
| [docs/risks.md](docs/risks.md) | Accuracy, regulatory, data-loss and privacy risks with mitigations. |

## Related repos (read-only inputs)

- `rajguptacode/onesuq` — OnesuQ algo-trading platform (Python). Already ships
  `tax/` (stdlib-only ITR-ready engine: tradebook import, FIFO matching, slabs,
  regime compare, advance schedule, `python3 -m tax --export` →
  `data/tax/itr_<fy>.json`). Paper ledger lives in `data/paper/`.
- `rajguptacode/dhan-money-tracker` — local-first money tracker (vanilla JS PWA,
  `localStorage`, own Apps Script Google Sheets bridge, design system, paise
  integer money). Source of the design language and the Sheets bridge pattern.

## Ground rules

- **Estimate, not advice.** Every number is labelled, traceable to an input, and
  the final word is the notified form / Finance Act / a CA.
- **No backend, no analytics, no third-party calls at runtime.** Data leaves the
  browser only to the user's own Sheet.
- **Integer paise** for all money math; dates ISO `YYYY-MM-DD`.
- **Rules are data** (`rules/ty-*.json`), the engine is pure functions, and every
  rule has a golden test.
- **Nothing is filed without approval** — v1 doesn't file at all; it exports.
