# Architecture — KarSaathi

## 1. Constraints that drive every decision

- Dev environment is Termux on Android (no Docker, no browser automation);
  hosting should be free and boring.
- Owner's existing patterns: static PWA on GitHub Pages + `localStorage` + own
  Apps Script Google Sheets bridge (`dhan-money-tracker`); Python stdlib-only
  tooling (`onesuq`).
- Personal scale (one user, a few hundred to a few thousand trades a year) —
  no server, no database, no auth provider.
- Trust is the product: numbers must be traceable, testable, and recomputable
  offline. Secrets and PAN never leave the device except to the user's own
  Sheet.

## 2. Shape of the system

```mermaid
flowchart LR
  subgraph Sources
    OQ["onesuq/tax export\nitr_<fy>.json + trades_normalized.csv"]
    TB["Broker tradebook CSV\n(Zerodha columns + aliases)"]
    MAN["Manual entry\nSalary/HP/Other/Deductions/TDS"]
  end

  subgraph Browser["Static PWA (GitHub Pages) — no backend"]
    IMP["Import adapters\nimport/*.js"] --> STATE["State store\nlocalStorage ks.state.v1\nsnapshots + JSON backup"]
    MAN --> STATE
    STATE --> ENG["Tax engine (pure JS)\nrules/ty-*.json"]
    ENG --> VIEWS["Views\nDashboard · Income · Trades · Deductions · Taxes · Compute · Review · Export"]
    REV["Review checks RC-01…20"] --> VIEWS
    ENG --> REV
    STATE <--> BRIDGE["sheets.js\n(optional, user URL+token)"]
  end

  OQ --> IMP
  TB --> IMP
  BRIDGE <-->|"POST token + JSON"| GAS["User's own Google Apps Script\nCode.gs: push/pull/ping\nSpreadsheet created by script"]
  ENG -. "parity vectors" .-> PY["onesuq/tax (Python oracle)\npython3 -m tax --json"]
  PY -. "golden fixtures" .-> ENG
```

## 3. Decisions (ADRs)

### ADR-01 — Static, zero-build PWA in vanilla JS ES modules
Same as `dhan-money-tracker`: `index.html`, `assets/js/*.js`, `sw.js`,
`manifest.webmanifest`, no bundler, no framework, hosted on GitHub Pages.
- Why: runs anywhere (Termux `python3 -m http.server`, Pages), zero deps,
  diff-able, long-lived; the owner already knows the pattern.
- Rejected: React/Vite/Next (build tooling on Termux + churn, no benefit at
  this scale); a Python web server (hosting/auth cost, breaks "data stays in
  browser"); Pyodide/WASM (10 MB+ runtime to run the existing Python engine).

### ADR-02 — OnesuQ `tax/` is the reference engine; a JS engine is the interactive one
- `onesuq/tax` (stdlib Python, already in repo: `engine.py`, `itr.py`,
  `tradebook.py`, `report.py`, `fy.py`, `charges.py`) stays the batch engine
  for real broker tradebooks and the **oracle** for correctness.
- The web app has a pure-JS engine so planning (edit a deduction, switch
  regime) is instant and offline.
- **Parity harness:** fixtures under `tests/fixtures/` include (a) OnesuQ
  `python3 -m tax --json` outputs and (b) hand-computed boundary cases. Any
  difference > ₹1 on any estimate field fails `node --test`.
- **Gap found in OnesuQ:** `tax/` has **no tests** (`tests/` has none for
  tax). Phase 2 adds golden tests there too (small, isolated change).
- Both engines read the same **rules-as-data** numbers (`rules/ty-*.json`)
  where feasible so a rate change is a one-file edit + test update.

### ADR-03 — Local-first state
`localStorage`: `ks.state.v1` (current state), `ks.snapshots.v1` (max 4
auto-snapshots taken before destructive edits). JSON export/import is the
durable backup. Every mutating screen action saves immediately.

### ADR-04 — Google Sheets via the user's own Apps Script bridge
Port the hardened pattern from `dhan-money-tracker/apps-script/Code.gs`:
- Actions: `ping`, `push`, `pull`; token compared server-side in the script;
  `LockService`; payload size cap; unknown action rejected.
- Spreadsheet is **created by the script** and its ID kept in script
  properties — never accept a spreadsheet ID from the request.
- Hidden `_state` sheet stores chunked JSON + checksum/version; readable tabs
  are a projection: `Profile`, `Income`, `Capital Gains`, `Business`,
  `Deductions`, `Taxes Paid`, `Summary`.
- Secrets (script URL, token) are scrubbed before any snapshot/export/sheet
  write; the app shows the token masked.
- Apps Script quotas are acknowledged: push/pull are manual, explicit actions.

### ADR-05 — Units & time
Money = integer **paise** everywhere in state and engine (`₹1 = 100 paise`);
formatting only at the edge. Dates ISO `YYYY-MM-DD`. Tax years keyed
`"2025-26"` (AY 2026-27, Act 1961) and `"2026-27"` (TY 2026-27, Act 2025);
every state document is scoped by `taxYear`.

### ADR-06 — Rules as data, engine as pure functions
- `rules/ty-2026-27.json`: slabs, rebate, std deduction, surcharge thresholds
  (+ special-rate cap), cess, capital-gain rates & exemption, set-off matrix,
  carry-forward years, due dates, form-mapping hints, section citations per
  rule, `status: "verified" | "tbc"`.
- Engine: `compute(state, rules)` → immutable result + trace tree. No DOM, no
  I/O, no `Date.now()` inside calculations; testable with `node --test`.
- Rounding: follow statutory rounding (s.288A/288B nearest ₹10) once verified
  for the 2025 Act (`tbc` in rules); until then compute in paise and display
  round-to-rupee for readability. Parity tolerance vs OnesuQ floats: ₹1.

### ADR-07 — Import adapters normalise to one leg model
Same field names as `onesuq/tax/tradebook.py` `NORMALIZED_HEADERS`
(`trade_id, symbol, trade_date, side, quantity, price, segment, series, expiry,
strike, option_type, charges`) and the same alias table. OnesuQ report import
reads `data/tax/itr_<fy>.json` (`TaxReport.to_dict()` + `schedule_hint`).

### ADR-08 — No network, no analytics; explicit optional endpoint
Runtime makes zero requests except when the user triggers Test/Push/Pull to
their own Apps Script URL. A CSP meta tag restricts `connect-src` to
`script.google.com` / `script.googleusercontent.com` (and `'self'` for dev).
No remote fonts/scripts (fonts self-hosted from Dhan's assets).

### ADR-09 — Tests only with `node --test`
No Jest/Vitest dependency. Engine, imports, review checks and state
migrations are ESM modules importable from tests. Fixtures:
`tests/fixtures/` (tradebook CSVs incl. `zerodha_tradebook_sample.csv` copied
from OnesuQ, OnesuQ `itr_*.json` snapshots, boundary vectors).

### ADR-10 — We never file
No portal automation, no ERI, no credential handling for the income-tax
portal in v1. Deliverable is a working paper + exportable JSON; uploading is
the user's manual step.

## 4. Tax engine design (pure modules)

Order of computation (each step records a trace node):

1. **Scope & classify** inputs to the selected tax year; compute heads:
   - Salary: gross − exempt allowances − standard deduction (₹75k new / ₹50k
     old, capped at salary) − professional tax (old only) → head income; TDS
     kept separately.
   - House property: rent − municipal taxes − 30% std deduction − interest;
     × ownership share; loss capped at ₹2 L for inter-head set-off.
   - Other sources: savings interest (80TTA/TTB cap old), FD/RD, dividend,
     others.
   - Capital gains: from FIFO round-trips — equity STCG (111A), equity LTCG
     (112A, aggregate > ₹1.25 L), other LTCG; delivery vs intraday by same-day
     vs delivery classification (`delivery` head from OnesuQ).
   - Business: intraday → speculative; F&O → non-speculative; or manual /
     presumptive (44AD/44ADA).
2. **Set-off**: intra-head rules, inter-head (HP cap), then brought-forward
   losses (oldest first) per `rules.setOff`.
3. **GTI** → Chapter VI-A deductions (old regime only; caps from rules) →
   **total income**.
4. **Tax**: normal-income slab tax; special-rate tax (STCG 20%; LTCG 12.5%
   on gains above exemption); **rebate** computed against slab tax only with
   marginal relief (new regime); **surcharge** with marginal relief; **cess**
   4%.
5. **Net**: total liability − TDS − TCS − advance tax − self-assessment
   = payable/refund.
6. **Compare** old vs new → recommendation (lower total tax; tie → new) and
   saving.
7. **Schedule** advance-tax instalments and indicative 234B/234C.

Everything monetary is paise; rule values in paise in JSON (`"500000000"` for
₹50,00,000 or rupees with a documented ×100 conversion — pick **paise
strings** to avoid float loss).

## 5. Review engine

`review(state, computation, rulesAfterPreview)` → `Finding[]`:
`{ id: "RC-03", severity, title, detail, fieldPath, actions[] }`.
Purely derived, never stored (recomputed each render) except dismissals per
state hash (`state.reviewDismissed[hash] = [ids]`).

## 6. Repo layout (Phase 1 creates it)

```
karsaathi/
  index.html  manifest.webmanifest  sw.js
  assets/
    css/{tokens,base,components,views}.css
    fonts/…                      # self-hosted from Dhan (copied in Phase 1)
    js/
      app.js  router.js  state.js  money.js  sheets.js
      tax/{slabs,rebate,surcharge,capital-gains,business,setoff,compute,
           form-recommender,advance-tax,review,trace}.js
      import/{tradebook,onesuq-report,normalize}.js
      views/{dashboard,income,trades,deductions,taxes,compute,review,export,settings}.js
      ui/{components,format}.js
  rules/ty-2025-26.json  ty-2026-27.json
  apps-script/Code.gs
  tests/*.test.mjs  tests/fixtures/…
  docs/…                        # this set
```

## 7. Security & privacy

- Escape every interpolated value (Dhan's `esc()` pattern); never `innerHTML`
  with imported file contents or sheet data.
- CSP meta: `default-src 'self'; connect-src 'self' https://script.google.com
  https://script.googleusercontent.com; img-src 'self' data:; style-src 'self'
  'unsafe-inline'` (inline styles only if Dhan's pattern requires it).
- Imported files parsed as text/CSV/JSON only; size caps (e.g. 5 MB / 50k
  rows) and clear errors.
- Secrets: sheet URL/token exist only in `localStorage` and in-memory form
  fields; excluded from snapshots, exports, print, sheet payloads.
- PAN optional; masked in UI; excluded from readable Sheet tabs and export
  by default.
- Apps Script: token required, constant payload limit, `LockService`,
  script-owned spreadsheet, no arbitrary ID, read-only `doGet` health message.
- Dependency policy: none (zero npm runtime deps); dev only `node --test`.

## 8. Performance & offline

- Initial payload target < 250 KB (tokens + shell + core modules); views
  lazy-loaded via dynamic `import()`.
- Service worker: cache-first app shell + hashed rules; update prompt on
  new version. Works from `file://` only partially (SW needs http) — GH Pages
  is the target.
- Compute is O(n log n) over trades (FIFO maps) — trivially fast for personal
  volumes; keep everything synchronous.

## 9. Known limits (documented in-app too)

- No portal fetch/e-file; AIS/168 totals entered by hand (v1).
- No PDF parsing of Form 130/16.
- Old-act section citations in UI hints; 2025-Act citations `tbc` until
  verified (rules carry `status`).
- OnesuQ rounding is float-based; our parity tolerance is ₹1.
- Marketing-site REA analysis does not imply product internals (see
  `research.md` limitations).
