# Competitor & system research (19 Dec 2026)

Scope: understand how the Indian DIY / assisted ITR-filing products are built
and what they offer, using REA static analysis of their shipped web artifacts
plus official docs and published pricing. Everything here is from public
frontends, public docs and public pricing pages. We do **not** copy their code
or bypass any auth; findings are for feature/architecture decisions only.

## 1. Method — what REA actually did

Environment: Termux on Android, no Chromium/CDP browser available, so REA's
live-browser tools (`analyze_web_bundle`, `capture_browser_scenario`,
`inspect_web_page`, network capture) could not run. Instead:

1. `curl`-fetched each site's homepage and every JS bundle it references into
   `research/sites/<name>/` (gzip decoded where needed, e.g. ClearTax).
2. Ran `rea.analyze_javascript_application` on each directory
   (`format: directory`, `semantic_analysis: structure-only`) — an **inert**
   parse: inventory, static routes, endpoint candidates, findings, AST
   statistics. Nothing was executed.
3. Read `javascript-routes` and `javascript-facts` views for route/endpoint
   candidates.
4. Quicko's product is a separate app (`accounts.quicko.com`, API host
   `api.silo.quicko.company`); its real system is documented publicly at
   `developer.quicko.com` (Mintlify), including **OpenAPI specs** which were
   downloaded and summarised with `jq`/python.

### REA result table

| Target | Stack observed | Files / bytes read | JS parsed | AST nodes | Findings | Static routes |
| --- | --- | --- | --- | --- | --- | --- |
| `cleartax.in` (marketing) | Next.js behind CloudFront; assets on `assets1.cleartax-cdn.com`; gzip | 22 / 2.72 MB | 20 | 636,338 | 2,382 | `/`, `/notice-protect` |
| `tax2win.in` | server-rendered HTML + 7 JS chunks; Cloudflare edge | 9 / 0.42 MB | 7 | 79,410 | 217 | none statically |
| `www.taxcare.in` | Next.js (App Router / RSC `self.__next_f`) on CloudFront | 17 / 1.27 MB | 15 | 208,652 | 1,320 | `/`, `/contact` |
| `app.taxcare.in` | Next.js, CloudFront | 22 / 0.85 MB | 20 | 233,624 | 178 | `/home`, `/privacy`, `/terms` |
| `quicko.com` | Framer-hosted static marketing site (`server: Framer`); JS from `framerusercontent.com` | 1 / 0.86 MB | 0 | 0 | 18 | n/a |
| `taxbuddy.com` | 301 → `www.taxbuddy.com`, which did not resolve from this network | not analysed | — | — | — | — |

REA retained-evidence ids from this session (may not survive a restart; the
raw downloads are in `~/research/sites/`):

- taxcare-app `ev_11ae37566f7a73d2fe03a6c147d362609e3bf0b64e7575ee6879460a788b357d`
- cleartax `ev_e010a17110e5bce94c8eef78f020468cad68bf703a06cd244172cb5078269725`
- tax2win `ev_cfb3e6c677007f55a9d79cf09ad17fd69ea2a4169ae6155732eff309909cb250`
- taxcare-web `ev_d73c51bc4f0b9be8460be7f40610423173825beab448a6ec5255fab8a791cba8`
- quicko `ev_0e0e0e32b115b4c3633afa82a3a6eaa2f3e7e1a6b415f978e281400d03121570`

### Honest limitations of the REA pass

- Static, inert parse only; endpoint candidates in minified/polyfill bundles
  are noisy (`javascript-facts kind=endpoint` on taxcare-web returned polyfill
  candidates with low confidence). **Do not treat candidate lists as a complete
  API map** — reachability was not established.
- No runtime observation (no CDP): no network traces, storage keys, source
  maps or live DOM.
- Marketing sites are not the filing app; the real product surface sits behind
  login (`accounts.quicko.com`, `app.taxcare.in/login`).
- Useful hard facts: stacks, bundle size/AST scale, public route candidates
  (taxcare app's `/home`, `/privacy`, `/terms`), and that Quicko's ecosystem
  links to 10+ subdomains (`accounts`, `api.silo`, `developer`, `help`, `meet`,
  `it`, `cdn`, `umami` analytics on `quicko.company`).

## 2. Quicko — the one with a real developer platform

Domains seen on quicko.com: `quicko.com` (marketing, Framer),
`accounts.quicko.com` (sign-in/sign-up), `api.silo.quicko.company` (product API
host), `developer.quicko.com` (Mintlify docs), `help.quicko.com`.

### Consumer product (from quicko.com)

- DIY filing + "MEET" expert-assisted filing; AI + WhatsApp filing; portfolio
  tracking; tax-loss harvesting; advance-tax calculator/payment; regime
  analyser; notice protection ("free expert help if you get a notice").
- Claims: 2.2M+ users, 500K+ ITD accounts connected, 15-minute average filing,
  50+ deductions covered.
- **Plans (Single Pass, one-time):** Basic — free, income ≤ ₹12 L, 1 app
  connection, salary + house property + other sources. Essential — ₹999,
  income ≤ ₹24 L, 3 connections, adds capital gains + business/profession.
  Elite — ₹1,499, unlimited income/connections, all sources incl. foreign
  income, all residencies. Some features (e.g. tax-loss harvesting) marked
  "coming soon".
- **Expert (MEET):** salaried ₹2,499, investors ₹3,999, F&O/intraday ₹5,999,
  NRI ₹5,999 (list prices shown struck through).

### Quicko's system as documented on developer.quicko.com

Three products, all API-first:

1. **Quicko Connect** — embed the tax workflow in a channel-partner app:
   - Mobile SDK (Android/iOS, Material 3, themeable), web redirect flow, and
     **Open APIs** for server-side data queries with consent.
   - Event-driven journey: postback (webhook) events + client events; a public
     **Event Directory** and notification types.
   - Affiliate programme with referral attribution.
   - Connect OpenAPI paths: `/authenticate`, `/authorize`, `/oauth/authorize`,
     `/entitlements/user`, `/income-tax/tax-payer`,
     `/income-tax/tax-payer/itr`, `/income-tax/tax-payer/itr/computation-of-tax`,
     `/income-tax/tax-payer/itr/json`, `/advisory/contacts/{id}/orders`,
     `/advisory/contacts/{id}/orders/{order_id}`.
   - Two-tier auth: API-user token (`/authenticate`, `/authorize`) + OAuth for
     end users.
2. **Quicko Integration** — data partners (brokers, HRMS/payroll, banks,
   crypto exchanges) push structured data *into* Quicko for computation,
   reporting and compliance. OpenAPI specs downloaded, path counts:
   broker 16 paths (`domestic-securities-trade-book`, `tradewise-pnl`,
   `holdings`, `financial-instruments`, `open-positions`, `user/balance`,
   `user/details`, `foreign/holdings`, `foreign/tradebook`,
   `foreign/tradewise-settlements`, `foreign/other-incomes`,
   `mutual-funds/orders`, `elss-statement`, …), bank 2, HRMS 2, crypto 1,
   OAuth flow.
3. **Quicko Tools** — embeddable, themeable calculators via iframe (web) or
   WebView (mobile): HRA calculator, TDS calculator, residential-status check
   (directory; "Mintlify-hosted docs").

Docs also publish `llms.txt` / `llms-full.txt` (≈199 KB) — documentation
written to be consumed by agents.

**Takeaway for us:** Quicko is not just a filing site; it is a tax-workflow
API + SDK business. The parts worth borrowing for a personal tool: modular
domain boundaries (identity/consent → data ingestion → computation → ITR JSON →
advisory), "computation-of-tax" and "itr/json" as first-class outputs, and
versioned tax rules. We do not need partners, SDKs, affiliates or OAuth.

## 3. ClearTax (now "Clear")

- Full-stack tax/compliance company (ITR, GST, business, enterprise, SaaS).
  Claims 8M+ registered users, registered ERI. Next.js marketing site.
- **Plans:** free DIY tier; CA-assisted "Basic" ₹2,499 (salary < ₹50 L, one
  house, interest), "Premium" ₹3,999 (adds capital gains, F&O, intraday,
  freelance), "Elite" ₹6,199 (adds foreign income/ESOP/RSU/Schedule FA,
  business), "Luxe" ₹49,997/yr (year-round advisory, advance tax filing,
  HUF evaluation, 3 years' past-return review). Separate LIVE video-call
  filing plans (₹1,999–₹7,999 for salaried; ₹5,999 capital gains; ₹7,999 NRI;
  ₹4,999 presumptive) and business/self-employed plans (₹2,999–₹19,999).
  Crypto plans ₹4,999–₹11,999.
- **Features:** OCR/upload Form 16, AIS/26AS prefill, 80+ broker integrations,
  auto ITR selection, loss set-off, AI + expert double-check, 24h/72h
  guarantees, notice protection with money-back, WhatsApp AI assistant "Neha",
  live chat, mobile apps.
- **REA:** no API surface visible in the marketing bundle; the value is the
  expert-assisted funnel and trust copy ("100% accurate or money back",
  "filed in 24 hours").

## 4. TaxBuddy

- DIY + expert-assisted; AI-assisted uploads, regime compare, mismatch alerts;
  free notice assistance on filed returns; registered ERI; web + Android app.
- **DIY plans (per year, ex-GST):** Salary + 1 HP ₹699; +multiple HP ₹799;
  Business & profession ₹1,599; Capital gains ₹1,999; F&O ₹2,999; Crypto
  ₹2,999; NRI ₹2,999.
- **Expert-assisted (per year, ex-GST):** ₹999 (salary+1 HP), ₹1,099,
  Business ₹2,499, Capital gains ₹2,999, F&O ₹4,499, Crypto ₹4,499, NRI
  ₹4,499, foreign income ₹4,999/RSU ₹7,499, Premium ₹9,999 (high volume,
  balance sheet + P&L ₹1,000 extra, attestation ₹500). Consultation ₹1,499 per
  30-min session. 18% GST extra.
- Site unreachable from our network (301 loop), so no REA artifact. Findings
  from published pages/search.

## 5. Tax2Win

- eCA-assisted first, plus paid DIY. Site on Cloudflare (403 to bare curl,
  works with a mobile UA). 20+ broker integrations, ITR-U support, no
  dedicated mobile app, no live chat (per third-party review).
- **eCA-Assisted (discounted list):** Standard ₹2,314 (₹2,893 list); Multiple
  Form 16 ₹2,743; Business income ₹4,128; Capital gains ₹6,351; NRI ₹9,528;
  Foreign income ₹12,704 — before GST. **DIY:** ₹678 / ₹870 / ₹1,787 by income
  slab (0–5 L, 5–10 L, 10 L+), before taxes. Separate tax-planning service
  ₹1,999 (+₹2,500 with capital gains).
- CA compares 26AS, broker statements, F&O treatment; notice handling usually
  free.

## 6. TaxCare (`taxcare.in`, Overseas Apps Pvt Ltd) — newest, and leaning into the Act 2025 transition

- Registered ERI (Type 1/2/3); data stored in India (AWS Mumbai); ISO 27001;
  English + Hindi; "Shri" AI assistant (English/Hinglish/Hindi); family filing
  (multiple PANs under one login); web + mobile app.
- **Flow:** mobile OTP → connect PAN/Income Tax portal → auto-fetch AIS, TIS,
  Form 26AS or **Form 168** (Tax Year 2026-27) → cross-check every figure
  (source reconciliation, e.g. AIS interest missing from salary certificate) →
  compute old vs new regime → automated **review engine** (errors, missing
  income/TDS, tax-year rules, scrutiny-risk heuristics) → user approves →
  e-file → e-verify reminders (Aadhaar OTP etc.) → refund tracking.
- **Pricing:** income-based, one fee per return: free up to ₹1,00,000; starts
  ₹49; +₹50 per ₹2,50,000 of income; **max ₹1,499**. 25% off first filing.
  No subscription. Expert services priced before booking (panel ICAs).
- Explicitly built around the new law: "ready for the Income-tax Act, 2025 and
  Form 168", Tax Year 2026-27 rules, ITR-1/2/3/4, belated / revised / ITR-U.
- **REA:** Next.js app; only static routes `/home`, `/privacy`, `/terms` in
  the analysed home bundle; marketing site routes `/`, `/contact`. No API
  surface in static bundles.

## 7. Cross-competitor matrix

| Capability | Quicko | ClearTax | TaxBuddy | Tax2Win | TaxCare | **KarSaathi v1** |
| --- | --- | --- | --- | --- | --- | --- |
| Free DIY entry | Yes (≤₹12 L) | Yes (basic) | No | Yes (basic) | Yes (≤₹1 L) | **Yes (personal, free)** |
| Paid DIY | ₹999/₹1,499 | limited | ₹699–₹2,999 | ₹678–₹1,787 | ₹49–₹1,499 | n/a (own use) |
| Expert-assisted | ₹2,499–₹5,999+ | ₹2,499–₹6,199 (+Luxe) | ₹999–₹9,999/yr | ₹2,314–₹12,704 | expert add-on | no (export to CA) |
| Auto-fetch from ITD portal (AIS/26AS/168) | Yes | Yes | Yes | Yes | Yes | **No — paste/enter totals (v1)** |
| Broker/“app connections” | Yes (1/3/∞ by plan) | 80+ | Yes | 20+ | broker statement upload | **Trade report JSON + tradebook CSV** |
| Regime comparison | Yes | Yes | Yes | Yes | Yes | **Yes** |
| Review / mismatch engine | partial | Yes (AI+expert) | mismatch alerts | CA review | Yes (automated) | **Yes (checklist RC-01…)** |
| Loss harvesting / set-off | Yes / automatic | Yes | Yes | CA does | — | **Set-off & carry-forward calc** |
| Advance tax | calculator + payment | Luxe | calculator | — | — | **Schedule estimate** |
| Notice protection | Yes | Yes (paid plans) | Free assistance | Mostly free | Expert service | no |
| Family / multi-PAN | — | — | — | — | Yes | out of v1 (schema ready) |
| AI assistant / WhatsApp | Yes | Yes (Neha) | AI uploads | — | Shri | no |
| Public developer API | **Yes (Connect/Integration/Tools)** | — | — | — | — | no |
| Act 2025 / TY 2026-27 naming | partial | partial | partial | partial | **explicit** | **explicit (130/168, TY 2026-27)** |

## 8. What this means for KarSaathi

Borrow (cheap, high value):

1. **Regime compare is table stakes** — show old vs new side by side, with the
   saving number as the hero.
2. **Import beats typing** — importing the owner's trade report JSON and broker
   tradebooks is our unique "app connection"; no competitor has the user's own
   trading ledger.
3. **A review/mismatch pass before export** is the trust moment (TaxCare, ClearTax
   both sell it). Our deterministic checklist can cover the common errors.
4. **"Nothing is filed until you approve"** — we go further: nothing is filed
   by us at all in v1; export only.
5. **Clear labelling of Act/year** (Form 130, Form 168, TY 2026-27 vs
   AY 2026-27) is a current differentiator and prevents year-mix-up errors.
6. **Privacy story** ("no account, no server, data in your browser/your own
   Sheet") mirrors the local-first reference tracker and is stronger than any competitor's.

Do not copy: partner SDKs/OAuth/affiliates, expert marketplace, payments,
notice-protection promises, portal automation (ERI/consent territory).

## 9. Sources

- Quicko consumer pages: `quicko.com`, `/pricing`, `/personal/for-salaried-individuals`,
  `/personal/for-stock-market-investor-and-trader`, `/meet`, help article on
  plan limits (search-cached, 19 Dec 2026).
- Quicko developer docs: `developer.quicko.com` + `llms.txt`, `llms-full.txt`,
  `connect/openapi.json`, `integration/api-reference/*_openapi.json` (downloaded
  to `~/research/quicko-docs/`).
- ClearTax: `cleartax.in/ca-for-itr-filing`, `/services/prod_itr_af_basic|premium|black|luxury/p`,
  `clear.in/s/pricing` (search results, 19 Dec 2026).
- TaxBuddy: `taxbuddy.com/itr-price`, `calculator.taxbuddy.com/itr-for-salaried-employees`,
  `calculator.taxbuddy.com/ask-a-tax-expert`, third-party pricing reviews
  (TechYorker Sep 2026, indtaxes 29 Nov 2026, finlecture Jun 2026).
- Tax2Win: `tax2win.in/pricing`, `/efile-income-tax-return`, `/plan-tax-file-itr`,
  `/ca-assisted` (search results, 19 Dec 2026).
- TaxCare: `taxcare.in`, `/file-itr`, `/pricing`, `/faq`, `/about`, `/app`,
  `/guides/old-vs-new-tax-regime` (search results, 19 Dec 2026).
- REA artifacts: `~/research/sites/*` (cleartax, tax2win, taxcare-app,
  taxcare-web, quicko, taxbuddy attempt).
