# Phased plan

Status (19 Dec 2026): Phase 0 (research + docs) done; **Phase 1 live** (shell,
state, rules, neutral report redesign — https://rajguptacode.github.io/karsaathi/);
**Phase 2a implemented** (slabs, rebate, surcharge, capital gains, advance tax,
compute + golden tests). Phase 2b (business income, inter-head set-off, FIFO
round-trips) and Phases 3+ are next. User decisions taken: repo public, live
preview on GitHub Pages. Each phase ends with a gate; do not start the next
phase on a red gate.

## Rules for every phase

- Specialist flow: `senior-dev` implements → `reviewer` reviews → `qa-tester`
  runs `node --test` (and adds tests) → `security-reviewer` when the phase
  touches secrets, files, or the Sheets bridge.
- No phase ships with a failing test or an unlabelled tax number.
- Every rule value lives in `rules/ty-*.json`; every rule has a golden test.
- Never commit real user data, PAN, Sheet URLs/tokens, or the owner's real
  trading ledgers/reports. Fixtures are synthetic or the public sample
  tradebook.

## Phase 0 — Research & docs (DONE)

Deliverables: `README.md`, `docs/{research,domain,product,design,architecture,data-model,plan,qa,questions,risks}.md`.
Exit gate: docs committed; open questions put to the user.

## Phase 1 — Scaffold, design system, shell, state

| Task | Detail |
| --- | --- |
| Repo skeleton | `index.html`, `manifest.webmanifest`, `assets/{css,js,fonts,icons}`, `rules/`, `tests/`, `package.json`, `LICENSE`, `.nojekyll` per `architecture.md §6` (`sw.js` service worker deferred to Phase 7) |
| Design tokens | Define neutral tokens/typography/fonts and components from `docs/design.md` |
| Shell & router | Hash router, nav, year chip (`AY 2026-27` / `TY 2026-27`), empty states |
| `money.js` | paise integer math, Indian grouping parser/formatter (`₹12,34,567`), `node --test` |
| `state.js` | `ks.state.v1`, load/validate/migrate, seed defaults, per-year store, `ks.snapshots.v1` before destructive actions (max 4), JSON backup export/import with schema check, secret scrubbing |
| Rules files | `rules/ty-2025-26.json`, `rules/ty-2026-27.json` populated from `docs/domain.md`, unverified fields `status:"tbc"` |
| Seed fixtures | Copy `zerodha_tradebook_sample.csv` into `tests/fixtures/`; synthetic state fixtures |

Gate: app shell opens from `python3 -m http.server`; money + state tests green
(incl. invalid JSON import, snapshot restore, secret not in backup); reviewer
approves scaffold.

## Phase 2 — Tax engine (pure JS) + golden fixtures

Progress: 2a done — `tax/{slabs,rebate,surcharge,capital-gains,advance-tax,compute}.js` with `tests/tax/*` (surcharge thresholds in rules corrected to paise). 2b to do — `business.js`, `setoff.js`/FIFO round-trips, trace UI, golden trade-report fixtures.

| Task | Detail |
| --- | --- |
| Golden fixtures | Author synthetic trade reports (`tests/fixtures/golden/*.json`) and hand-computed boundary vectors; record the source fixture and derivation for each |
| JS modules | `tax/{slabs,rebate,surcharge,capital-gains,business,setoff,compute,advance-tax,trace}.js` — pure functions, no DOM/IO/clock |
| FIFO round-trips | intraday (same session day) → speculative; equity delivery → STCG/LTCG by 12-month holding; F&O non-speculative (key symbol+expiry+strike+type); open lots; charges attach; turnover |
| Compute | Order per `architecture.md §4`: heads → set-off → deductions (old only) → GTI → slabs → special rates → rebate (marginal relief, slab tax only) → surcharge (+marginal relief) → cess → net payable/refund; old vs new recommendation + saving; trace nodes |
| Parity harness | `node --test` asserts JS result vs golden fixtures and hand-computed vectors for every money field within ₹1 |

Gate: parity + boundary goldens in `docs/qa.md §3` pass; every trace node
present; reviewer signs off. No UI work needed for this phase.

## Phase 3 — Importers

| Task | Detail |
| --- | --- |
| `import/normalize.js` | broker alias table, date formats `DD-MM-YYYY` / ISO / `YYYY-MM-DD HH:MM:SS`, side/segment/option inference basics, FY filter |
| `import/tradebook.js` | CSV parser (quoted fields, UTF-8 BOM, CRLF), 5 MB / 50k row caps, dedupe by `trade_id`, import log (imported/skipped/errors), doesn't silently merge with existing data (snapshot first) |
| `import/trade-report.js` | Read trade report JSON (`itr_<fy>.json`), validate shape (incl. schedule hints), show summary + parity vs JS engine, keep raw for trace |
| Paper guard | Reject/flag imports matching simulated/paper-ledger markers (file name containing `paper`, `state.json`, rows lacking real broker ids) with simulation notice (FR-25) |
| Tests | Synthetic CSV fixtures: clean Zerodha sample, duplicate ids, sell-before-buy, open lot, boundary dates (31 Mar / 1 Apr), malformed rows, oversized file, paper ledger, trade report JSON |

Gate: all importer tests green; paper guard test proves rejection; no network.

## Phase 4 — Data-entry screens

| Task | Detail |
| --- | --- |
| Profile & Settings | name, age band, residential status, optional masked PAN; year switch; snapshots list/restore/delete; backup export/import; reset (with snapshot) |
| Income | Salary rows (multi-employer), house property, other sources — auto chips (standard deduction, 30% HP deduction), 24(b) cap indicator, empty/helper copy |
| Deductions | old-only/both grouping, caps meters, collapse in new regime; 80D self/parents split, 80TTB senior-only vs 80TTA, and flag uncapped 80E/80G claims (`deductionsIgnored`) instead of dropping them |
| Taxes paid | TDS entries, TCS, advance challans, self-assessment; auto-total |
| Trades | import cards, summary tiles, tabs (Rounds / Open lots / Import log), row trace pills, paper warning banner |
| Manual business | intraday/F&O manual values + presumptive toggle (44AD/44ADA) only when no imported trades |

Gate: state edits persist & snapshot correctly; `qa-tester` DOM-free logic tests
pass; reviewer checks escaping on every render of user strings.

## Phase 5 — Compute, Review, Form recommendation, Advance tax

| Task | Detail |
| --- | --- |
| Compute screen | Regime compare card, head-wise detail, special-rate block, trace popovers, recommended stamp, "estimate" labels + year/rules version always visible |
| `review.js` | RC-01…RC-20 from `product.md §6`, each with severity/title/detail/fieldPath/jump action; dismissals per state hash |
| Reconciliation | AIS (AY 2026-27) / Form 168 (TY 2026-27) totals entry → diff chips in Review |
| Form recommender | ITR-1/2/3/4 with reason + "verify against notified form" note |
| Advance tax | Instalment schedule + indicative 234B/234C when applicable |
| Tests | One test per RC (positive/negative); recommend tests for each ITR form; advance schedule boundary (≤/≥ ₹10k) |

Gate: every RC has positive + negative test; compute screen manual smoke on a
phone browser by user; reviewer + qa sign-off.

## Phase 6 — Export + Google Sheets bridge

| Task | Detail |
| --- | --- |
| Export | Print working paper (A4 stylesheet, print CSS), JSON backup, CSV summary, "figures to copy" table, sources list, disclaimer "This tool does not file your return." |
| Sheets bridge JS | `sheets.js` Test/Push/Pull, URL + token fields (masked, never in snapshots/exports/payload), status + last synced |
| `apps-script/Code.gs` | Port hardened `dhan-money-tracker` pattern: `ping`/`push`/`pull`, token check, `LockService`, size cap, script-owned spreadsheet (no ID from request), hidden `_state` chunks + readable tabs per `data-model.md §5`, `doGet` health only |
| Tests | Mock fetch round-trip (push→pull bit-exact); secret scrubbing tests; Code.gs lint/review by hand (no GAS runtime locally) |

Gate: security-reviewer approval (secrets, Apps Script token/auth, payload
caps); mock round-trip green; user does one real push/pull with their own
deployment and confirms tabs.

## Phase 7 — PWA/offline, polish, deploy

| Task | Detail |
| --- | --- |
| Service worker | Precache shell/assets/rules; versioned cache; update prompt; offline reload works |
| CSP | Meta tag restricted to `'self'` + Apps Script hosts; self-hosted fonts only |
| Accessibility & touch | 44px targets, focus states, labels, reduced motion, contrast check, Android back/rotation sanity |
| Performance | Initial payload < 250 KB; 50k-row import smoke; no sync jank |
| Deploy | Push to GitHub → Pages (needs user approval for visibility/name); final README quickstart + screenshots optional |
| Docs final | Update docs with as-built notes + remaining `tbc` tracker |

Gate: qa regression suite green; reviewer + security-reviewer final pass;
user accepts live URL and runs one full trial with their real trade report
file.

## Explicitly later (not planned in v1)

Official-schema ITR JSON for portal upload (needs notified schema + validation
utility), AIS/26AS portal fetch, PDF/OCR of Form 130/168, Hindi/Hinglish UI,
multi-PAN family profiles, crypto/VDA, NRI/foreign income/DTAA, notices,
expert marketplace, any server/accounts.
