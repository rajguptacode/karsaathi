# Domain notes — Indian income tax as the engine must model it

Researched 19 Dec 2026 from public sources (listed at the end). **Status labels:**
`[confirmed]` = seen on official/primary source or multiple independent
sources; `[tbc]` = to be verified against the notified form/Finance Act
before a release; nothing here is professional advice.

## 1. Two years, two Acts — the thing most tools get wrong right now

| Income period | Name | Governing law | Return |
| --- | --- | --- | --- |
| 1 Apr 2025 – 31 Mar 2026 | **AY 2026-27** (FY 2025-26) | Income-tax Act, **1961** + Rules 1962 | ITR-1…7 (2026 set) `[confirmed]` |
| 1 Apr 2026 – 31 Mar 2027 | **Tax Year 2026-27** (FY 2026-27) | Income-tax Act, **2025** + Rules 2026 (in force 1 Apr 2026) | new ITR forms under Rules 2026, notified before due dates `[confirmed]` |

- Salary paid up to Mar 2026 is TDS under s.192 (1961 Act); salary paid from
  Apr 2026 is under s.392(1) (2025 Act). Credits for the two periods land in
  different statements: **AIS for AY 2026-27** vs **Form 168 for TY 2026-27**
  `[confirmed]`.
- **Form renames (`[confirmed]`, incometaxindia.gov.in FAQ + CBDT transition
  FAQs):** Form 16 → **Form 130**; 16A → **131**; 16B/C/D/E → **132**;
  27D → 133; 24Q → **138**; 26Q → **140**; 27Q → **144**; 27EQ → **143**;
  **26AS → Form 168** (Annual Tax Statement).
- **ITR names unchanged:** ITR-1 (Sahaj), ITR-2, ITR-3, ITR-4 (Sugam), ITR-5/6/7,
  ITR-V, ITR-U `[confirmed]`.
- Section map (1961 → 2025) `[confirmed]`: 115BAC → **202** (new regime);
  87A → **156** (rebate); 16(ia)/16(iii) → **19(1)** table (std deduction /
  professional tax); 26AS → Form 168. Other section mappings (80C etc.) `[tbc]`.
- Return due dates `[confirmed for the transition table]`:
  TY 2026-27 — 31 Jul 2027 (no audit), 31 Aug 2027 (business/profession, no
  audit) `[tbc label]`, 31 Oct 2027 (audit), 30 Nov 2027 (TP cases); belated
  31 Dec 2027; revised 31 Mar 2028 `[tbc]`. For AY 2026-27 the corresponding
  2026 dates applied. **Keep dates in rules data, never hard-coded.**

## 2. Rates — unchanged by Finance Act 2026 for both years `[confirmed]`

### New regime (default; s.115BAC(1A) / s.202)

| Total income | Rate |
| --- | --- |
| up to ₹4,00,000 | Nil |
| ₹4,00,001 – ₹8,00,000 | 5% |
| ₹8,00,001 – ₹12,00,000 | 10% |
| ₹12,00,001 – ₹16,00,000 | 15% |
| ₹16,00,001 – ₹20,00,000 | 20% |
| ₹20,00,001 – ₹24,00,000 | 25% |
| above ₹24,00,000 | 30% |

- Standard deduction ₹75,000 on salary/pension (capped at salary).
- Rebate (s.156 / old 87A): resident individuals, taxable income ≤ ₹12,00,000 →
  rebate up to ₹60,000, **with marginal relief** just above ₹12 L (tax not more
  than income over ₹12 L; the relief stops mattering around taxable income
  ≈ ₹12,70,588). Rebate does **not** apply to special-rate income (equity
  STCG/LTCG etc.) — compute rebate against slab-rate tax only `[confirmed]`.
- Surcharge (new): 10% >₹50 L, 15% >₹1 Cr, 25% >₹2 Cr (capped at 25%); 25%/37%
  bands do not apply to special-rate incomes (capped at 15%) `[confirmed]`.

### Old regime (opted out; Part I-A Para A / 1961 Act)

| Total income | <60 / HUF | 60–79 (resident) | 80+ (resident) |
| --- | --- | --- | --- |
| up to ₹2,50,000 | Nil | Nil | Nil |
| ₹2,50,001 – ₹3,00,000 | 5% | Nil | Nil |
| ₹3,00,001 – ₹5,00,000 | 5% | 5% | Nil |
| ₹5,00,001 – ₹10,00,000 | 20% | 20% | 20% |
| above ₹10,00,000 | 30% | 30% | 30% |

- Standard deduction ₹50,000; rebate ≤₹12,500 when taxable income ≤ ₹5 L (no
  marginal relief); surcharge 10% >₹50 L, 15% >₹1 Cr, 25% >₹2 Cr, 37% >₹5 Cr
  `[confirmed]`.
- Deductions that exist **only in the old regime**: 80C (₹1.5 L), 80CCD(1B)
  (₹50k), 80D (₹25k/₹50k + parents), 80E (interest), 80G, 80TTA (₹10k; 80TTB
  ₹50k for seniors), 24(b) self-occupied interest (₹2 L), HRA, professional
  tax. New regime allows: standard deduction, employer NPS 80CCD(2) (14%),
  80JJAA, family pension deduction, etc. `[confirmed]`

### Both regimes

- Health & Education Cess **4%** on (tax + surcharge), after marginal relief.
- Marginal relief also applies around each surcharge threshold `[confirmed]`.

## 3. Capital gains (`[confirmed]` post-23-Jul-2024 regime)

- **Equity shares / equity MF / units with STT**: STCG **20%** (s.111A); LTCG
  (>12 months) **12.5%** on gains above **₹1,25,000** exemption per year
  (s.112A). No indexation; grandfathering of pre-1-Feb-2018 cost for 112A
  applies (out of v1 scope unless a lot needs it).
- **Other assets** (debt MF, gold, property, unlisted): LTCG 12.5% without
  indexation (land/building acquired before 23-Jul-2024 gets a resident-
  individual option of 12.5% no-indexation vs 20% with indexation `[tbc]`
  detail; property at 12.5%)).
- **Intraday equity** = **speculative business income** (ITR-3);
  **F&O (derivatives)** = **non-speculative business income** (ITR-3).
  Expenses/charges are deductible against business income.
- **Turnover for F&O** (tax-audit context): ICAI guidance = sum of absolute
  profits + sum of absolute losses + premium received on sale of options + …
  OnesuQ's `tax/engine.py` already documents a conservative formula — keep its
  numbers as reference and add a unit test before changing.
- **Audit thresholds (s.44AB)** `[confirmed for thresholds, tbc for the 2025-Act
  section numbers]`: ₹1 crore turnover (₹10 crore if cash receipts/payments
  ≤ 5%). **Presumptive:** 44AD turnover ≤ ₹3 crore (≤5% cash);
  44ADA gross receipts ≤ ₹75 L (≤5% cash) — OnesuQ uses ₹3 Cr for 44AD.

## 4. Set-off & carry-forward (v1 must encode)

| Loss | Can set off against | Carry forward | Years |
| --- | --- | --- | --- |
| STCL (equity, STT) | STCG **and** LTCG (any assets) | same | 8 |
| LTCL (equity, STT) | **LTCG only** | same | 8 |
| House property loss | Other heads (except salary) | HP only | 8 (cap ₹2 L/yr current set-off) |
| Speculative business loss (intraday) | Speculative profit only | speculative | 4 |
| Non-speculative business loss (F&O) | Non-spec profit; balance to other heads except salary | non-spec | 8 |
| Other sources loss (e.g. family pension? no) | — | — | — |

(Source: IT Act scheme; carry-forward years are standard; validate each rule
against the 2025 Act's renumbered sections `[tbc]`.)

## 5. Advance tax

- Payable when tax liability (after TDS) ≥ ₹10,000. Instalments:
  15 Jun 15% · 15 Sep 45% · 15 Dec 75% · 15 Mar 100% `[confirmed]`.
- Interest: 234B (default in paying), 234C (deferment) — v1 estimates only,
  clearly labelled.

## 6. Sources we consume (and how)

| Source | What we take | How in v1 |
| --- | --- | --- |
| **OnesuQ `tax/` export** — `data/tax/itr_<fy>.json` + normalized legs | F&O + equity classification, FIFO round trips, charges, turnover, regime estimates | direct import (JSON) |
| **Broker tradebook CSV** (Zerodha style; aliases in `onesuq/tax/tradebook.py`: symbol/tradingsymbol, trade_date/order_execution_time, trade_type/side, quantity, price, segment, series, expiry, strike, option_type, charges) | Real trades → our engine computes FIFO | upload + adapter |
| **Form 130 / Form 16** | salary, exemptions, deductions claimed by employer, TDS | manual fields v1 (no PDF parse) |
| **AIS / TIS (AY 2026-27)** and **Form 168 (TY 2026-27)** | totals for reconciliation (salary, interest, dividend, TDS, TCS) | user enters totals; checklist compares `[v1 manual totals]` |
| **Manual entries** | house property, other income, deductions, TDS/advance challans | forms |
| **Google Sheet** (user-owned) | durable mirror + readable tabs | Apps Script bridge |

> **Safeguard to encode:** OnesuQ **paper-trading** ledger (`data/paper/`) is
> simulated and must **not** be filed as real income. Only real broker
> tradebooks / real P&L enter a return; paper results may only appear in a
> clearly marked "what-if" scenario.

## 7. Open verification list (do before shipping a year's rules)

- [ ] Notified ITR forms + JSON schema for **TY 2026-27** (Names of schedules,
      new form numbers, `Form 130/168` references) — watch incometax.gov.in.
- [ ] 2025-Act section numbers for 80C/80D/80TTA/24(b)/44AD/44ADA/44AB/111A/
      112A/234B/234C (use old numbers in UI hints, new numbers as legal cite).
- [ ] Revised/belated and ITR-U windows for TY 2026-27.
- [ ] Presumptive limits for TY 2026-27 (₹3 Cr / ₹75 L assumption).
- [ ] Equity-vs-MF classification rules (equity-oriented threshold 65%).
- [ ] Dates/slabs as published in Finance Act 2026 for TY 2026-27.

## Sources

- incometaxindia.gov.in: FO TDS certificates Form 130_131_132_133 note (07-03-2026),
  Form 130 FAQs.
- CBDT FAQs on Interplay and Transition to Income-tax Act, 2025 (Nov 2026,
  via crosscheckai.in summary).
- TaxSavvy "New form names for tax year 2026-27" (29 Oct 2026); TaxGuru
  transition articles; startupadvisory.in old→new form mapping.
- crosscheckai.in Finance Act 2026 rates AY 2026-27; taxcaller.com
  FY 2026-27 calculator (section mapping table); oquilia.com Budget 2026-27
  summary; livemint (slabs unchanged for FY 2026-27).
- TaxCare guides (`taxcare.in/guides/old-vs-new-tax-regime`, `taxcare.in/pricing`,
  `/file-itr`) — note TaxCare itself labels FY 2026-27 rate carry-forward as
  provisional pending Finance Act 2026.
- **OnesuQ source:** `onesuq/tax/{itr,fy,engine,report,tradebook,models}.py`,
  `onesuq/tests/fixtures/tax/zerodha_tradebook_sample.csv`.
