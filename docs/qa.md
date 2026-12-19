# QA — test strategy, fixtures, golden cases

Runner: `node --test` from the repo root (zero dependencies, ESM `.mjs`; Node 24 does not accept a bare directory arg). Python side of
the oracle: `pytest tests/test_tax.py` inside a OnesuQ checkout (only if the
user approves adding that file there). No browser/CDP runner exists on this
Termux device; UI is covered by pure-logic tests + a short manual phone-browser
smoke checklist at phase gates.

## 1. Layers

| Layer | What is tested | How |
| --- | --- | --- |
| Money | paise math, parsing/formatting `₹12,34,567`, rejects floats/non-finite, Indian grouping | `money.test.mjs` |
| Rules data | both rules files load, shape valid, all `tbc` flagged, no hard-coded rates in JS | `rules.test.mjs` |
| Engine units | slabs, rebate + marginal relief, surcharge + marginal relief, cess, special-rate, FIFO, heads, set-off, advance schedule | per-module `*.test.mjs` |
| Parity | JS compute vs OnesuQ `itr_<fy>.json` for synthetic fixture cases, every money field ≤ ₹1 | `parity.test.mjs` |
| Importers | CSV variants, aliases, dates, FY filter, dedupe, limits, paper guard, report JSON shape | `import.test.mjs` |
| Review | RC-01…RC-20 each positive + negative | `review.test.mjs` |
| Recommender | ITR-1/2/3/4 boundaries | `recommend.test.mjs` |
| State | load/migrate, corrupt JSON, backup round-trip, snapshots max 4, secret scrubbing | `state.test.mjs` |
| Sheets | mock fetch Test/Push/Pull round-trip, error paths, payload cap, token never in payload | `sheets.test.mjs` |
| Manual | visual/touch/a11y/print/offline on user's phone browser | checklist per phase gate |

## 2. Fixtures (`tests/fixtures/`)

- `tradebook/zerodha_sample.csv` — copy of
  `onesuq/tests/fixtures/tax/zerodha_tradebook_sample.csv` (2 rows: F&O BUY
  01-04-2026, SELL 10-04-2026).
- Synthetic broker CSVs (we author): equity delivery STCG (≤12 months), LTCG
  (>12 months), same-day intraday, F&O multiple contracts/expiries, option
  sell-before-buy, open lot, duplicate `trade_id`, FY-boundary dates (31 Mar /
  1 Apr across 2025-26 → 2026-27), charges present/absent, alternative alias
  headers, UTF-8 BOM + CRLF, malformed rows (bad qty/price/date).
- `onesuq/itr_report_<fy>.json` — generated **synthetic** outputs from
  `python3 -m tax --export` in a temp OnesuQ data dir (never the owner's real
  ledgers); record generator command + OnesuQ commit in `tests/fixtures/onesuq/README.md`.
- Paper-ledger negative fixtures: `paper/state.json`, paper-style `trades.csv`
  (`net_pnl,mae,mfe` columns) → must be rejected.
- State fixtures: empty v1 state, populated state, old `schemaVersion`,
  corrupt JSON, backup with secrets present (import must strip/refuse).

## 3. Golden cases (engine; hand-computed expected values)

Each is a separate test with the literal expected numbers and a comment/derivation
(which rules file fields produced them). All in paise.

### 3.1 Slabs & rebate

| # | Case | Expect |
| --- | --- | --- |
| G-01 | New, salary ₹12,75,000 gross, std ded 75k claimed, no other income/deductions → taxable ₹12,00,000 | slab tax ₹60,000; rebate ₹60,000 (full); cess 0; total **₹0** |
| G-02 | New, taxable ₹12,10,000 (no special income) | pre-rebate slab tax ₹61,500; marginal relief caps rebate so tax ≤ income over ₹12,00,000 = ₹10,000; total incl. 4% cess = **₹10,400** (verify paise rounding rule) |
| G-03 | New, taxable ₹12,70,588 and ₹12,80,000 | at the relief crossover, tax = plain slab tax; above crossover marginal relief = 0 |
| G-04 | New, salary gross ₹9,75,000 (std ded 75k → slab income ₹9,00,000) + equity STCG ₹1,00,000 → total income ₹10,00,000 (≤ ₹12 L) | slab tax ₹30,000 fully rebated; rebate must **not** offset the ₹20,000 STCG tax; surcharge 0; cess 4% → total **₹20,800** |
| G-05 | Old, taxable ₹5,00,000, resident <60 | slab tax ₹12,500, rebate ₹12,500, total ₹0 |
| G-06 | Old, taxable ₹5,00,001 | no marginal relief in old regime → tax ₹12,500 + cess ₹500 = **₹13,000** |
| G-07 | Old senior bands: taxable ₹5,00,000 at age 60–79 and 80+ | tax ₹0 (senior exemption limit), and 80+ threshold ₹5,00,000 |
| G-08 | New, income ₹24,00,000 and ₹24,00,001 | boundary crossing into 30% slab computed exactly |
| G-09 | Non-resident: rebate not applied (RC-13) | total tax without rebate |

### 3.2 Special rates & capital gains

| # | Case | Expect |
| --- | --- | --- |
| G-10 | Equity STCG ₹50,000 only | tax 20% = ₹10,000 + 4% cess = ₹10,400; no rebate (new & old — rebate not on special rate) |
| G-11 | Equity LTCG ₹1,25,000 only | exemption fully used → ₹0 special tax |
| G-12 | Equity LTCG ₹3,00,000 | exemption ₹1,25,000 → ₹1,75,000 taxed at 12.5% = ₹21,875 + cess 4% (round) |
| G-13 | Equity LTCG ₹1,25,000 + slab income ₹8,00,000 (new) → total income ₹9,25,000 | slab tax ₹20,000 fully rebated (total income ≤ ₹12 L); LTCG exemption consumed fully → ₹0; net **₹0** |
| G-14 | Other-asset LTCG (gold/debt) ₹2,00,000 | no ₹1.25 L equity exemption → 12.5% = ₹25,000 (documented assumption; rate `tbc` for TY) |
| G-15 | STCL ₹50,000 + STCG ₹80,000 | net STCG ₹30,000 (set-off same head) |
| G-16 | STCL ₹50,000 + LTCG ₹2,00,000 | STCL sets off LTCG; LTCG after STCL = ₹1,50,000, then apply exemption ₹1,25,000 → ₹25,000 @12.5% (confirm exemption vs set-off order against notified instructions — flag `tbc`) |
| G-17 | LTCL ₹50,000 + STCG ₹80,000 | **not allowed** (LTCL cannot set off STCG) — STCG ₹80,000 taxed 20%; LTCL carried forward |
| G-18 | LTCG ₹1,00,000 + b/f STCL (₹40,000, within 8 yrs) | aggregate LTCG ₹1,40,000 → exemption ₹1,25,000 → ₹15,000 @12.5% |

### 3.3 Surcharge & cess (indicative)

| # | Case | Expect |
| --- | --- | --- |
| G-19 | New, income (incl. special) ₹51,00,000 all slab | 10% surcharge on slab tax; marginal relief caps tax+surcharge vs income over ₹50 L |
| G-20 | New, income ₹2,01,00,000 | 25% surcharge threshold check |
| G-21 | New, special-rate income at surcharge range | special-rate surcharge capped at 15% |
| G-22 | Old, income ₹5,10,00,000 | 37% band applies (old only) |

### 3.4 Business / set-off

| # | Case | Expect |
| --- | --- | --- |
| G-23 | F&O loss ₹1,00,000 + salary ₹10,00,000 | F&O loss set off against salary? **No for speculative**; non-speculative can set off against other heads except salary — so current-year non-spec loss **cannot** reduce salary, only other non-salary heads; carried forward 8 yrs |
| G-24 | Intraday loss ₹50,000 + intraday profit ₹30,000 and FD interest ₹1,00,000 | net speculative loss ₹20,000; speculative loss cannot set off against FD interest → c/f 4 yrs |
| G-25 | House property loss (interest) ₹3,00,000, salary ₹10,00,000 | current-year inter-head set-off capped at ₹2,00,000; balance ₹1,00,000 c/f 8 yrs (used against HP income only) |
| G-26 | House property loss + b/f HP loss | oldest first, set-off only against HP income |
| G-27 | Presumptive 44AD/44ADA toggle | business income = presumptive % of turnover/receipts per rules data; manual/tradebook not double counted |

### 3.5 FIFO / classification

| # | Case | Expect |
| --- | --- | --- |
| G-28 | F&O BUY 75 @100 on 01-04-2026, SELL 75 @110 on 10-04-2026 | profit ₹750; holding 9 days; head non-speculative; fixture from Zerodha sample |
| G-29 | Equity delivery buy 100 @100 (lot A, 01-04-2025), buy 100 @120 (lot B, 01-06-2025), sell 150 @150 (01-06-2026) | FIFO: 100 from A (long-term 14 months → LTCG ₹5,000) + 50 from B (12 months? 01-06-2025 → 01-06-2026 exactly 12 months → **LTCG**; define > 12 months rule exactly in code/tests; critical boundary), remaining 50 of B open |
| G-30 | Holding 11 months 30 days vs 12 months 1 day | STCG vs LTCG boundary |
| G-31 | Intraday buy+sell same symbol same date | speculative; not netted with delivery |
| G-32 | NO trades / only open lots | heads 0, open lots listed, no error |
| G-33 | Sell before buy (unmatched) | reported as error/unmatched, never negative qty |
| G-34 | Charges on both legs | net P&L = gross − buy charges − sell charges (match OnesuQ `_trip_charges`) |

### 3.6 Advance tax

| # | Case | Expect |
| --- | --- | --- |
| G-35 | Liability after TDS ≥ ₹10,000 | four instalments 15/45/75/100% on the rules dates; cumulative paid mapped to each date |
| G-36 | Liability after TDS ₹9,999 | no advance schedule required (info only) |

### 3.7 Parity (OnesuQ vs JS)

| # | Fixture | Expect |
| --- | --- | --- |
| P-01 | Zerodha sample CSV through OnesuQ (`import` + `--export`) | JS CSV import → compute matches `onesuqReport` heads, capital gains, estimates, advance, recommended, itr_form within ₹1 |
| P-02 | Synthetic multi-head CSV (equity STCG + LTCG + intraday + F&O + charges) | same |
| P-03 | Synthetic equity-only LTCG > ₹1.25 L | same |
| P-04 | Empty tradebook / salary-only profile | same |

## 4. Review checklist tests

For each `RC-xx` in `product.md §6`: one state that triggers it with expected
`severity` + `fieldPath`, and one adjacent state that does not. Dismissal test:
dismissed finding stays hidden for same state hash, reappears after relevant
edit.

## 5. Manual smoke checklist (per UI phase gate, on phone browser)

- Fresh load → Dashboard empty states; onboarding/profile save; reload persists.
- Enter salary, HP, other income, deductions, TDS, advance → compute updates;
  old vs new columns match hand-checked numbers from §3.
- Import fixture CSV through file picker → summary tiles + rounds + open lots +
  import log correct; re-import triggers snapshot.
- Upload paper-ledger-looking file → blocking banner, state unchanged.
- Review list shows expected findings, jump links scroll/focus right field.
- Year switch shows separate state + year chip changes; `tbc` note visible.
- Export print preview A4 fits; JSON backup exports/imports; secrets excluded.
- Sheets: Test → Push → Sheet tabs populated & readable; edit state → Push →
  Pull on another device/incognito browser restores identical state.
- Offline (airplane mode after first load) → reload works.
- Keyboard focus visible, 44px targets, no horizontal scroll at 360px width.

## 6. Commands

```sh
# once the scaffold exists
node --test
python3 -m http.server 8000          # manual smoke, no build step

# oracle generation (inside a OnesuQ checkout; synthetic data dir)
python3 -m tax --fy 2026-27 --export # writes data/tax/itr_2026-27.json
python3 -m tax --json --fy 2026-27   # machine-readable report

# OnesuQ tax tests (only if user approves adding tests there)
pytest tests/test_tax.py
```
