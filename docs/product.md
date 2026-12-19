# Product requirements — KarSaathi v1

## 1. Who it's for

**Primary (v1): the owner.** One Indian resident individual, salaried, who also
trades F&O/equity through their trading tool and brokers. Files their own
return each year.
Wants the "Quicko feeling" — import, see both regimes, get checked, export —
without an account, a server, or a subscription.

**Later (P2): family profiles** (spouse/parents, each own PAN) under one
browser, matching what TaxCare calls family filing.

## 2. Problem

- Tax prep today means copying numbers between Form 16/130, AIS/168, broker
  P&Ls, trade report output and a spreadsheet; mistakes are silent until a
  notice.
- Existing tools are either expert marketplaces (ClearTax, TaxBuddy, Tax2Win,
  TaxCare) or B2B2C platforms (Quicko) with accounts, uploads and lock-in.
- The owner's trading P&L already exists as data (a JSON trade report) — no
  consumer tool can ingest it.

## 3. Principles

1. **Local-first, private by construction.** No account, no backend, no
   analytics; optional copy to the user's own Google Sheet.
2. **Estimate, not advice.** Every figure labelled; year tag visible on every
   screen (AY 2026-27 vs TY 2026-27).
3. **Import over typing; typing over nothing.** Trade report JSON, tradebook
   CSV, then manual entry with real labels (Form 130, Form 168).
4. **The number is the hero, and the trace is the trust.** Any computed number
   can be opened to show inputs → rule → result.
5. **Check before export.** The review checklist is part of the product, not
   an afterthought.
6. **We never file.** v1 stops at a working paper + JSON so nothing leaves the
   browser without the user.

## 4. Core journeys

**J1 — Import a trade report.** Settings → Import → pick the trade report JSON
(for example `itr_<fy>.json` exported by the owner's trading tool) →
business/capital-gains summary, rounds and charges appear; engine re-computes
and shows parity status.

**J2 — Import real tradebook.** Upload broker CSV (Zerodha columns; aliases
supported) → adapter normalises legs, filters the chosen FY → FIFO round-trips
→ heads: equity STCG/LTCG, intraday (speculative), F&O (non-speculative) with
charges.

**J3 — Fill the rest.** Salary (Form 130/16 fields: gross, HRA/exemptions,
std deduction auto, professional tax, TDS), house property (rent, municipal
tax, interest, share), other sources (savings/FD interest, dividend), old-
regime deductions (80C, 80CCD(1B), 80D, 80TTA/TTB, 80E, 80G, 24(b)), taxes
paid (TDS entries, TCS, advance challans).

**J4 — Compute & compare.** Shows old vs new: taxable income, slab tax,
rebate (+marginal relief), surcharge, cess, total, TDS/advance already paid,
net payable/refund; recommended regime with the saving amount.

**J5 — Review.** Checklist runs (RC-xx below); each finding is Info / Warn /
High with a plain-language fix and a jump link to the field.

**J6 — Export.** Working paper (print/PDF via browser), JSON backup, CSV
summary; copy-ready figures for the portal. Optional: push to Google Sheet.

**J7 — Sheets sync (optional).** Paste Apps Script Web App URL + token →
Test → Push (writes readable tabs + hidden `_state`) / Pull (restore).

## 5. Functional requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-01 | Two tax years in rules data: `2025-26` (AY 2026-27) and `2026-27` (TY 2026-27); switchable in UI; state is per-year | P0 |
| FR-02 | Onboarding: profile (name, age band, resident status), start fresh or import backup | P0 |
| FR-03 | Money as integer paise; all displays Indian grouping (₹12,34,567) | P0 |
| FR-04 | Salary form + auto standard deduction (₹75k/₹50k capped at salary) | P0 |
| FR-05 | House property: rent received, municipal taxes, 30% std deduction, interest, co-owner share; loss cap ₹2 L | P0 |
| FR-06 | Other sources: savings interest, FD/RD interest, dividend, other | P0 |
| FR-07 | Tradebook CSV import: common broker alias columns, FY filter, dedupe by trade_id | P0 |
| FR-08 | FIFO round-trip engine: intraday (same session day), equity delivery (STCG/LTCG by 12-month holding), F&O (nonspec; contract key symbol+expiry+strike+type), charges attach | P0 |
| FR-09 | Trade report JSON import (`itr_<fy>.json`): show engine numbers alongside, flag parity mismatch > ₹1 | P0 |
| FR-10 | Capital gains table: schedule-wise (STCG 111A, LTCG 112A with ₹1.25 L exemption, other LTCG) | P0 |
| FR-11 | Business income: intraday speculative, F&O non-speculative, presumptive toggle (44AD/44ADA inputs) for manual use — unless FR-08 data exists | P1 |
| FR-12 | Deductions section with caps & regime eligibility (old-only vs both) | P0 |
| FR-13 | Taxes paid: TDS (salary/other), TCS, advance tax challans (date+amount) | P0 |
| FR-14 | Engine: taxable income, slab tax, rebate w/ marginal relief, surcharge w/ marginal relief, cess, total liability, net payable/refund; both regimes | P0 |
| FR-15 | Regime recommendation + savings amount | P0 |
| FR-16 | Set-off/carry-forward worksheet (current year + b/f losses input) | P1 |
| FR-17 | Review checklist RC-01…RC-20 | P0 |
| FR-18 | ITR form recommendation (ITR-1/2/3/4) with reason | P1 |
| FR-19 | Advance tax schedule + 234B/234C estimate (indicative) | P1 |
| FR-20 | Export: working paper print view, JSON backup, CSV summary, sources list | P0 |
| FR-21 | Google Sheets bridge: Test/Push/Pull, readable tabs + `_state`, token never persisted in sheet | P1 |
| FR-22 | Snapshots before destructive edits + up to 4 in-browser snapshots; JSON export/import | P0 |
| FR-23 | Year-over-year: new tax year starts clean, prior year locked/archived in state | P1 |
| FR-24 | AIS/168 total reconciliation: enter statement totals (salary, interest, TDS) and checklist diffs | P1 |
| FR-25 | Paper-ledger guard: any import that looks like a simulated/paper ledger is rejected/flagged "simulation — not for filing" | P0 |

## 6. Review checklist (the trust feature)

| ID | Check | Severity |
| --- | --- | --- |
| RC-01 | Old-regime-only deduction claimed while new regime selected (or vice versa) | High |
| RC-02 | Deduction over statutory cap (80C > 1.5 L, 80CCD(1B) > 50k, 80D caps, 80TTA > 10k, 24(b) > 2 L) | High |
| RC-03 | TDS/advance paid exceeds computed total tax (refund sanity) or is zero while salary TDS expected | Warn |
| RC-04 | Salary entered but standard deduction not applied (or applied without salary) | Warn |
| RC-05 | LTCG exemption (₹1.25 L) applied across more than one year or to non-equity | High |
| RC-06 | STCL/LTCL set-off violates rules (LTCL vs STCG, HP loss vs salary) | High |
| RC-07 | Carry-forward loss older than allowed years (8 / 4 / 8) | Warn |
| RC-08 | F&O or intraday income present but ITR form recommendation ≠ ITR-3 | High |
| RC-09 | Business income + presumptive selected while tradebook rows exist | Warn |
| RC-10 | Turnover over audit threshold (₹1 Cr / ₹10 Cr digital) or presumptive cap (₹3 Cr / ₹75 L) | High |
| RC-11 | AIS/168 reconciliation: salary/interest/TDS totals differ from entered values | Warn |
| RC-12 | Taxable income ≤ rebate threshold but tax due because special-rate income exists (expectation setting) | Info |
| RC-13 | 87A/rebeate not available (non-resident) but applied; or senior age band mismatch | High |
| RC-14 | Advance tax due ≥ ₹10k at 15 Mar instalment but none paid | Info |
| RC-15 | Negative taxable income in a head that can't be negative | High |
| RC-16 | Duplicate trade ids / overlapping imports from two sources | Warn |
| RC-17 | Trade row with sell before buy or unmatched quantity (open lot) | Warn |
| RC-18 | Year boundary: trade date outside the selected year | Info |
| RC-19 | Numeric bounds (unrealistic values, ≥ 10^12) | High |
| RC-20 | Regime difference looks driven by programmatic error (savings > 0 but deduction makes ≤0) | Info |

## 7. Form recommender (P1) — why + when

- **ITR-1 (Sahaj):** resident individual; salary + 1 house property + other
  interest + agri income ≤ ₹5,000; total income ≤ ₹50 L; no capital gains
  (equity LTCG/STCG exempted under 112A/111A? — allowed up to limits in the
  Sahaj scheme `[tbc per notified TY 2026-27 form]`), no business income,
  no foreign assets, not director etc.
- **ITR-2:** no business income, but capital gains > permitted, >1 property,
  income > ₹50 L, RSUs/foreign.
- **ITR-3:** business/profession incl. intraday and F&O.
- **ITR-4 (Sugam):** presumptive 44AD/44ADA/44AE with income ≤ ₹50 L.
- Always show "verify against notified form" and note the new Act's
  renumbering `[tbc]`.

## 8. Non-goals (v1)

Filing on the portal, portal login/AIS fetch, ERI/OAuth, PDF parsing/OCR,
crypto/VDA, NRI/foreign assets/DTAA, GST, notices, expert marketplace,
payments, multi-user cloud sync, native apps, AI chat assistant, bank sync,
depending on any paid API.

## 9. Success criteria

- For TY 2026-27 and AY 2026-27 the engine matches golden fixtures and
  hand-computed vectors exactly on money values (to the paisa), and passes the
  golden cases in `docs/qa.md`.
- A full working paper (salary + F&O + equity + deductions + TDS) can be
  produced from a trade report import + manual salary in under 30 minutes
  without a spreadsheet.
- Every number on the compute screen is traceable to its inputs; every review
  finding links to the field.
- App works offline after first load; state survives reload; JSON backup
  restores everything; Sheet push→pull round-trips bit-exact.
- No network request at runtime except the user's own Apps Script URL.
