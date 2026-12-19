# Design — look, feel, pages

The design language is a **clean, neutral financial-report UI** (in the spirit
of Quicko): white and light-grey surfaces, near-black slate text, one blue
accent, quiet 1px borders. It exists to be read — numbers, tables and
explanations — not to decorate. No paper texture, no green passbook branding,
no stamps or ornaments; green/red/amber appear only as semantic signals
(refund/payable, positive/negative, warnings and estimates).

## Principles

1. **The number is the hero.** Total tax / refund / regime saving in display
   type; controls secondary.
2. **Calm, not corporate.** Flat surfaces, clear hierarchy, generous
   whitespace — dense enough for a report, never noisy.
3. **One accent, used sparingly.** Blue for primary actions, selection, links
   and focus. Green = refund/positive, red = payable/destructive, amber =
   estimate/warning only.
4. **Honest state.** Empty states say what will appear; every estimate says
   "estimate"; every imported number says where it came from.
5. **Traceable numbers.** A derived figure carries a small "source" affordance
   (e.g. `FY 2026-27 rules · s.202`) that opens the calculation line.
6. **Touch and keyboard equal.** Real inputs, 44px targets, visible focus,
   `prefers-reduced-motion` respected, tabular numerals everywhere money
   changes.

## Tokens (see `assets/css/tokens.css`)

- Fonts: **Hanken Grotesk** (UI + headings, no serif display face) and
  **IBM Plex Mono** (figures, labels, metadata). Self-hosted woff2.
- Light: bg `#f7f8fa`, surface `#ffffff`, surface-2 `#f4f6f9`, ink `#1a1b21`,
  ink-2 `#45464f`, muted `#667085`, line `#e3e7ee`, accent `#0067d6`,
  positive `#0f7a4d`, negative `#b42318`, warning `#b25e09`, focus `#0b63ce`.
  White sidebar with a 3px blue left indicator on the active item.
- Dark: bg `#0f1115`, surface `#161a20`, surface-2 `#1c222b`, ink `#f2f4f7`,
  ink-2 `#cbd2dc`, muted `#98a2b3`, line `#2a323d`, accent `#5aa9ff`,
  positive `#5fd39c`, negative `#ff8a7a`, warning `#f0b45a`, focus `#7bb8ff`.
  Near-black sidebar/bottom nav (`#11151b`).
- Legacy tokens (`--paper`, `--emerald`, `--marigold`, `--terra`, `--stamp`,
  `--hero-*`, etc.) remain only as aliases of the neutral palette; new CSS
  should use the semantic names above.
- Money: always tabular lining figures; Indian digit grouping (lakh/crore).
- App icon (`assets/icons/icon.svg`): blue gradient square, white document,
  blue ₹ mark.

## Information architecture

Bottom / top nav (responsive): **Dashboard · Income · Trades · Deductions ·
Taxes · Compute · Review · Export · Settings**. On mobile, bottom bar with 5
primary destinations (Dashboard, Income, Trades, Compute, Review) and the rest
under "More".

Every screen header shows a **year chip** (`AY 2026-27 · FY 2025-26` or
`TY 2026-27 · Act 2025`) — switching year is a first-class action, colour-coded
subtly to prevent year mix-ups.

## Pages

### 1. Dashboard
- Hero: **net payable / refund** with regime in use; below it a small
  old-vs-new split bar with the saving figure.
- Progress checklist of completeness (profile, income, trades, deductions,
  taxes paid, review) — each opens the section.
- "What's imported" cards: trade report (fy, timestamp, parity ✓/✗), tradebook
  (rows, year), Sheet status.
- Findings count badge (High/Warn/Info).

### 2. Profile & Settings
- Profile: name, age band (`<60 / 60–79 / 80+`), resident status, PAN
  (optional, masked display `ABCDE••••F`), state code optionally.
- Tax year selector, snapshots list (restore/delete), JSON backup
  export/import, reset.
- Google Sheets card: URL + token fields (token masked, never exported),
  Test / Push / Pull, last-synced time, explanation of the readable tabs.
- "How numbers are computed" link; disclaimer block.

### 3. Income
- **Salary**: add one or more employers (name, gross salary, exempt
  allowances, std deduction auto-chip [AUTO], professional tax (old regime),
  TDS). Helper caption: "From Form 130 (TY 2026-27) / Form 16 (AY 2026-27)".
- **House property**: per property — type (self-occupied/let-out), rent,
  municipal taxes, interest, co-owner share; auto 30% std deduction; 24(b) cap
  indicator. Loss cap note.
- **Other sources**: savings interest, FD/RD interest, dividend, others.
- Each row shows a source badge: `AUTO` / `MANUAL` / `IMPORTED`.

### 4. Trades (capital gains + business)
- Import card (dropzone for CSV; import trade report JSON).
- Summary tiles: STCG (111A), LTCG (112A, with ₹1.25 L exemption meter),
  Intraday P&L (speculative), F&O P&L (non-speculative), charges, turnover.
- Tabs: **Rounds** (contract/symbol, buy → sell, qty, days held, charge,
  P&L, head badge), **Open lots** (unmatched), **Import log** (files, rows,
  skipped, errors).
- Per-row trace: `FIFO · 92 days → LTCG` pill.
- Paper-ledger import attempts show a blocking banner: "Simulated trades are
  not income for filing."

### 5. Deductions
- Grouped by regime eligibility: **Both** (std deduction auto, employer NPS
  80CCD(2)) · **Old regime only** (80C, 80CCD(1B), 80D, 80TTA/TTB, 80E, 80G,
  24(b) overflow). When new regime is selected, old-only fields collapse with
  "Not available in the new regime".
- Cap meter per section (amount used / cap), over-cap = High finding.

### 6. Taxes paid
- TDS entries (deductor, section, amount), TCS, advance-tax challans
  (date + amount), self-assessment.
- Auto-sum vs computed liability bar: paid / due / refund.

### 7. Compute
- **Regime compare card**: two columns (Old / New) — taxable income, slab
  tax, rebate, surcharge, cess, total; saving callout; "Recommended" stamp.
- Detail accordion per head (salary, HP, other, CG, business split, GTI,
  deductions, total income) — every line opens the trace popover.
- Special-rate block visually separated (STCG 20%, LTCG 12.5% with exemption,
  rebate restriction note).
- Advance-tax schedule table (due date, %, cumulative) when business income
  exists or liability ≥ ₹10k.

### 8. Review
- Findings list sorted High → Warn → Info; each card: title, why, the input
  card link, the fix action.
- "All clear" state: a stamp-like "No open findings" with list of checks run
  and the year/rules version.
- AIS/Form 168 reconciliation block (enter totals → diff chips).

### 9. Export
- Working paper preview (print stylesheet, A4), JSON backup, CSV
  (head-wise), "figures to copy" table for portal entry.
- Explicit line: "This tool does not file your return."

## Components (build once, reuse)

- `NumberHero` (display figure + label + delta)
- `MoneyInput` (paise-backed text input, Indian grouping, no float)
- `SourceBadge` (`AUTO` / `MANUAL` / `IMPORTED` / `ESTIMATE`)
- `TracePopover` (inputs → rule citation → result)
- `RegimeCompare`
- `FindingCard` (severity, message, link)
- `CapMeter`
- `YearChip`
- `SheetCard` (sync status)
- `EmptyState`

## Motion

Almost none by design: short fades ≤150 ms on tab switch and finding reveal;
numbers may animate once on landing (count-up ≤400 ms) only when
`prefers-reduced-motion: no-preference`. No parallax, no confetti.

## Copy tone

Plain, short, Hinglish-friendly English; avoid jargon without a gloss. Use
"you" and "estimate". Examples:

- Empty trades: "No trades yet. Import a trade report JSON (for example
  `itr_2026-27.json`) or a broker tradebook CSV."
- Regime: "New regime saves you ₹12,500 this year."
- Review: "80C is ₹1,80,000 — cap is ₹1,50,000. Reduce by ₹30,000 or it will be
  ignored."

Language: English only in v1 (structure strings for later Hindi/Hinglish).
