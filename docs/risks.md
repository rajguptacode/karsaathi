# Risks & mitigations

Ranked by "could silently produce a wrong tax number or lose data".

| # | Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| R-01 | **Rules wrong for TY 2026-27** (Act 2025 renumbered sections/forms not fully notified or changed by Finance Act 2026) | Medium | High | Rules-as-data with per-field `status: verified|tbc`; `tbc` shown in UI; `docs/domain.md §7` verification checklist gates "verified"; every rule has a golden test; never hard-code section numbers; label year + rules version on every computed view |
| R-02 | **FIFO / classification mismatch** (delivery vs intraday vs F&O, holding period boundary, split/bonus, off-market transfers) | Medium | High | Golden fixtures + hand-computed parity checks for overlapping scope; boundary tests in `qa.md §3.5`; open lots surfaced, not hidden; corporate actions (split/bonus) explicitly out of v1 and warned in review when symbol qty looks off |
| R-03 | **Charges/turnover differences** (what counts as F&O turnover, STT vs brokerage vs GST) | Medium | Medium | Encode a documented conservative turnover/charges formula and pin it with golden tests; show turnover breakdown; note "CA/audit view may differ" |
| R-04 | **Mis-filing simulation as real income** (a paper/simulated ledger mixed with real broker data) | Medium | High | Paper guard in importer (FR-25) rejects/flags; fixture test in `qa.md §2`; UI never merges silently; snapshot before replacing trades |
| R-05 | **Data loss on device** (`localStorage` cleared, browser evicted on Android) | Medium | High | Immediate save; snapshots (max 4) before destructive edits; JSON backup export/import; optional push to user's Sheet; onboarding shows backup reminder |
| R-06 | **Panic/overconfidence** — user files directly from an estimate without CA review | Medium | High | Persistent "estimate, not advice" disclaimers; Review checklist; Export page says "This tool does not file your return"; working paper designed to hand to a CA |
| R-07 | **Parity drift vs an imported trade report** (float vs paise, rounding, report shape changes upstream) | Medium | Medium | Golden fixtures carry their source/version; parity tests fail > ₹1; if an imported report shape changes, shape validation fails loud; rules versions shown in both |
| R-08 | **Secret leak** (Apps Script URL/token or PAN in Sheet, backup, snapshot, print) | Low–Medium | High | Secrets only in `localStorage.settings.sheets`, scrubbed from snapshots/exports/print; token never sent to Sheet (only in POST body to script); token compared in `Code.gs`; PAN optional, masked, excluded from backups/tabs by default; security-reviewer gate in Phase 6 |
| R-09 | **Apps Script bridge abuse** (stolen deployment URL + weak token → data overwritten/read) | Low | Medium | Long random token; token check before any action; script-owned spreadsheet only; payload size cap; `LockService`; `doGet` returns only health text; user can rotate token by editing script |
| R-10 | **Google quota limits** (Apps Script / Sheets write quotas on repeated pushes) | Low | Low | Manual Test/Push/Pull only; no auto-sync loops; clear error messages on quota failure; last successful sync timestamp |
| R-11 | **XSS from imported files / Sheet data** | Low | High | Escape every interpolated value (Dhan `esc()` pattern); never `innerHTML` raw CSV/JSON; strict CSP meta; importer parses text/CSV/JSON only with size caps |
| R-12 | **No automated UI verification** (Termux has no browser; UI bugs found late) | High | Medium | Keep logic DOM-free and heavily unit-tested; phase-gate manual phone smoke checklist (`qa.md §5`); user tests on their phone; small surface area |
| R-13 | **GitHub Pages / repo exposure** | Low | Medium | No real user data or secrets committed; synthetic fixtures; if Pages requires public repo, site contains code only; user data stays in their browser/Sheet; private repo + local server option in Q3 |
| R-14 | **Stale offline cache** (SW serves old rules after update) | Medium | Low–Medium | Versioned cache name from rules/app version; `skipWaiting` prompt / update banner; rules version shown in UI; tests check cache version bump |
| R-15 | **Scope creep** (OAuth/Connect, AI assistant, notices, multi-PAN, portal fetch, payments) | Medium | Medium | Non-goals list in `product.md §8`; later phases in `plan.md`; each addition needs explicit user ask + new phase |
| R-16 | **Competitor research limits** (static REA on marketing bundles; app surfaces behind login; TaxBuddy unreachable; pricing from search snapshots) | Confirmed | Low | Limitations stated in `research.md`; no architectural claims from marketing bundles; pricing/pages dated 19 Dec 2026 and treated as market context only |
| R-17 | **Statutory rounding** (s.288A/288B nearest ₹10 vs paise display; 2025 Act numbers `tbc`) | Medium | Medium | Compute in paise, display rounded, parity tolerance ₹1; mark rounding rule `tbc` in rules file; test after verification |
| R-18 | **Advance-tax/interest estimate inaccuracy** (234B/234C, TDS timing) | Medium | Medium | Label "indicative", show assumptions (TDS assumed spread across year), never claim exact interest |
| R-19 | **Font/assets licensing** (fonts copied from Dhan repo) | Low | Low | Fonts are Fraunces / Hanken Grotesk / IBM Plex Mono (OFL family) — verify license files before bundling; fallback to system font stack |
| R-20 | **Multi-device divergence** (edits on phone and laptop; Sheets is snapshot, not live sync) | Medium | Low | Sheet Pull is explicit and overwrites local (snapshot first); explain snapshot semantics in UI copy; JSON backup as portable copy |

## Standing risks in the environment

- Termux/no browser: REA's browser automation and visual checks aren't
  available; QA depends on `node --test` + manual phone checks.
- REA evidence IDs (`ev_…`) may expire across restarts; raw downloaded artifacts
  under `~/research/sites/` are the durable record.
- Publishing/pushing needs the user's GitHub account (`gh` authenticated as
  `rajguptacode`); nothing gets pushed until Q2/Q3 are answered.
