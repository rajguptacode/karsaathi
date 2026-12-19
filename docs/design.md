# Design — look, feel, pages

The design language is **inherited from `dhan-money-tracker`** so the two
tools feel like one family: "a well-kept Indian passbook". KarSaathi adds the
metaphor of a **tax file**: ruled paper lines, stamps for verified items,
pencil marks for estimates.

> Reuse the tokens, fonts and component conventions from
> `dhan-money-tracker/DESIGN_SYSTEM.md` and `assets/css/` instead of inventing
> a new system. Copy the CSS custom properties, not the code blindly, and keep
> the same file conventions.

## Principles (from Dhan, restated for tax)

1. **The number is the hero.** Total tax / refund / regime saving in display
   type; controls secondary.
2. **Calm, not corporate.** Paper surfaces, editorial headings, generous
   whitespace — no dashboard neon, no "fintech blue".
3. **One accent, used sparingly.** Marigold = selection/stamps/attention;
   emerald = primary actions and money-in; terracotta = money-out/destructive.
4. **Honest state.** Empty states say what will appear; every estimate says
   "estimate"; every imported number says where it came from.
5. **Traceable numbers.** A derived figure carries a small "source" affordance
   (e.g. `FY 2026-27 rules · s.202`) that opens the calculation line.
6. **Touch and keyboard equal.** Real inputs, 44px targets, visible focus,
   `prefers-reduced-motion` respected, tabular numerals everywhere money
   changes.

## Tokens (reference only — take from Dhan)

- Fonts: **Fraunces** (display/editorial), **Hanken Grotesk** (UI), **IBM Plex
  Mono** (figures, labels, metadata). Self-hosted woff2.
- Light: paper `#f5f0e4`, surface `#fcf9f2`, ink `#17251f`, emerald `#0b5c46`,
  marigold `#d99b38`, terra `#b44b36`, positive `#0b6b4f`, negative `#a9422f`.
- Dark: bg `#0f1814` (rest per Dhan's dark table).
- Money: always tabular lining figures; Indian digit grouping (lakh/crore).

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
- "What's imported" cards: OnesuQ export (fy, timestamp, parity ✓/✗), tradebook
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
- Import card (dropzone for CSV; import OnesuQ report JSON).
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

- Empty trades: "No trades yet. Import OnesuQ's `itr_2026-27.json` or a broker
  tradebook CSV."
- Regime: "New regime saves you ₹12,500 this year."
- Review: "80C is ₹1,80,000 — cap is ₹1,50,000. Reduce by ₹30,000 or it will be
  ignored."

Language: English only in v1 (structure strings for later Hindi/Hinglish).
