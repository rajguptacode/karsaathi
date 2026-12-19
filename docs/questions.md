# Open questions for the owner (answer before Phase 1)

Recommended default is first in each row. If you just say "go default", I
start Phase 1 with these.

| # | Question | Options / default | Why it matters |
| --- | --- | --- | --- |
| Q1 | **Repo & app name** | `karsaathi` (working name used in docs) / your choice | Renaming docs later is cheap now, annoying later |
| Q2 | **Push to GitHub?** | Yes → `rajguptacode/karsaathi`, **private** first; make public when v1 works | Repo currently is local only, no remote |
| Q3 | **Hosting/access** | GitHub Pages from `main` (public Pages requires public repo or paid plan; private repo Pages needs Pro) / local-only Termux when private | Public Pages = site is publicly reachable (no personal data in it, but still public). Could also keep repo public with zero user data |
| Q4 | **Which tax year first?** | Both rules files in Phase 1; optimize + test **TY 2026-27 (FY 2026-27, Act 2025)** first, AY 2026-27 right behind | Act 2025 form names (130/168) are newer; `tbc` items need your awareness |
| Q5 | **Do you need official portal-upload ITR JSON in v1?** | **No** — v1 exports working paper (print/PDF), JSON backup, CSV summary, copy-ready figures. Official ITR JSON needs the notified schema + utility validation → later phase | Portal JSON is a big schema; guessing it risks silently wrong filings |
| Q6 | **OnesuQ changes allowed?** | Yes — add only `tests/test_tax.py` (pytest) to pin the tax engine; do **not** change engine/report shape without a separate ask. Alternative: leave OnesuQ untouched and only copy small reference functions | Tests in OnesuQ give us a trustworthy oracle; touching it needs your OK/push rights |
| Q7 | **Where do real tradebooks come from?** | OnesuQ F&O (Zerodha) + Zerodha equity CSV / other broker (Upstox/Groww/Dhan/ICICI)? One real (redacted) sample per broker if you want an adapter | v1 ships Zerodha column aliases + OnesuQ export; other formats may need their own alias maps |
| Q8 | **Google Sheet:** reuse an existing spreadsheet or new one? | **New spreadsheet** created by the Apps Script itself (same as `dhan-money-tracker`); separate script deployment from the tracker | One script = one spreadsheet; sharing one script between tracker and tax tool couples their schemas |
| Q9 | **PAN handling** | Optional, stored only in `localStorage`, masked in UI, excluded from exports/Sheet/snapshots | If you never want PAN in the browser, drop the field entirely |
| Q10 | **Real OnesuQ paper ledger** | Excluded from filing data; if you want, show a clearly-labelled "what-if / simulation" card that never feeds totals | Paper P&L is simulated; filing it would be wrong |
| Q11 | **UI language** | English only v1 (strings kept simple), Hindi/Hinglish later | Matches docs; adding a language layer now is extra work |
| Q12 | **Live demo data in repo?** | Synthetic fixtures only (never real PAN/ABCDE1234F, real tradebook, or real salary) | Public repo hygiene |
| Q13 | **Who is "v1 user": you only, or family?** | One profile per year; household/family members (multi-PAN) later | Family filing changes state shape and navigation |
| Q14 | **Which target is the deadline?** | No deadline — phase-by-phase; ITR filing season for TY 2026-27 (Jul 2027 due date) is the natural finish line | Sets urgency and how much to polish now |

## Assumptions I will proceed on if you don't object

- Single Indian resident individual, salaried + F&O/equity delivery/intraday,
  age < 60 default (age band selectable 60–79 / 80+ anyway).
- No backend, no account, no analytics, no third-party runtime calls.
- Zero npm runtime dependencies; Node's built-in `node --test`; static PWA in
  vanilla ES modules; self-hosted fonts copied from the Dhan design system.
- Money integer paise; dates ISO; local state keys `ks.state.v1` /
  `ks.snapshots.v1`; rules files `rules/ty-2025-26.json`, `rules/ty-2026-27.json`.
- The docs' "Not in scope for v1" list stays out: portal filing, AIS/26AS
  fetch, PDF/OCR, crypto/VDA, NRI/foreign income/DTAA, notices, expert
  marketplace, payments, native apps.
- Disclaimers everywhere: estimate, not advice; verify against notified forms /
  Finance Act / a CA.
