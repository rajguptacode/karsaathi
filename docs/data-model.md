# Data model & import contracts

All money is integer **paise** (`₹12,34,567.50` → `123456750`). Dates ISO
`YYYY-MM-DD`. Every document is scoped to one `taxYear` (`"2025-26"` =
AY 2026-27 / Act 1961; `"2026-27"` = TY 2026-27 / Act 2025).

## 1. State (localStorage `ks.state.v1`)

```jsonc
{
  "schemaVersion": 1,
  "activeTaxYear": "2026-27",
  "settings": {
    "profile": {
      "name": "Raj",
      "ageBand": "lt60",              // lt60 | 60to79 | 80plus
      "residentialStatus": "resident",// resident | nonResident (NRI out of v1 calc rules beyond basic)
      "panMasked": "ABCDE••••F"       // optional; never exported by default
    },
    "sheets": {                        // secrets: excluded from snapshots/exports/sheet
      "url": "", "token": "", "lastSyncAt": ""
    },
    "ui": { "theme": "auto" }
  },
  "years": {
    "2026-27": {
      "profileSnapshot": { "ageBand": "lt60", "residentialStatus": "resident" },
      "salary": [
        {
          "id": "sal_1", "employer": "Acme Pvt Ltd", "formType": "130",
          "gross": 180000000, "exemptAllowances": 0,
          "stdDeductionAuto": true, "professionalTax": 0,
          "tds": 15000000, "note": ""
        }
      ],
      "houseProperties": [
        { "id": "hp_1", "kind": "selfOccupied", "rent": 0, "municipalTaxes": 0,
          "interest": 20000000, "ownershipPct": 100 }
      ],
      "otherIncome": [
        { "id": "oi_1", "kind": "savingsInterest", "amount": 1200000, "note": "" },
        { "id": "oi_2", "kind": "fdInterest", "amount": 4500000, "note": "" },
        { "id": "oi_3", "kind": "dividend", "amount": 0, "note": "" }
      ],
      "deductions": [
        { "id": "d_1", "section": "80C", "amount": 15000000, "note": "" }
      ],
      "taxesPaid": {
        "tds": [ { "id": "t_1", "deductor": "Employer", "section": "192", "amount": 15000000 } ],
        "tcs": [],
        "advance": [ { "id": "a_1", "date": "2026-06-15", "amount": 5000000 } ],
        "selfAssessment": 0
      },
      "trades": {
        "source": "report",             // manual | tradebook | report | mixed
        "imports": [ { "id": "imp_1", "kind": "trade-report", "fileName": "itr_2026-27.json",
                       "at": "2026-12-19T10:00:00Z", "rows": 412, "sha256": "…" } ],
        "legs": [],                    // normalized legs when imported from CSV
        "tradeReport": null,           // parsed trade report JSON (for example itr_<fy>.json)
        "manual": {
          "intradayPnl": null, "fnoPnl": null, "fnoTurnover": null,
          "presumptive": { "enabled": false, "scheme": "44ADA", "receipts": null }
        }
      },
      "reconciliation": {              // AIS (AY) / Form 168 (TY) totals typed by user
        "salary": null, "interest": null, "dividend": null, "tds": null, "source": "AIS"
      },
      "broughtForward": {
        "stcl": [], "ltcl": [], "speculative": [], "nonSpeculative": [], "houseProperty": []
        // [{ "year": "2022-23", "amount": 0 }]
      },
      "notes": [],
      "reviewDismissed": {}            // { "<stateHash>": ["RC-14"] }
    }
  }
}
```

Snapshots: `ks.snapshots.v1` → `[{ id, at, reason, state }]` (max 4, oldest
dropped; reason e.g. "before import", "before reset"). Snapshots and JSON
backups strip `settings.sheets` **and** `settings.profile.panMasked`; restoring
a snapshot/importing keeps the current browser's sheets settings and masked
PAN. Only `settings.sheets.url`/`token` and the masked PAN are ever stored —
raw PAN is never persisted.

Import rules:
- Importing legs/report **replaces** `trades.legs` / `trades.tradeReport` for
  that year after a snapshot; duplicate `trade_id`s are reported, not silently
  merged.
- Any import whose file looks like a simulated/paper-trading ledger (file name
  contains `paper` or `state.json`, or rows without real broker identifiers)
  is **rejected** with the simulation notice (FR-25).

## 2. Import contracts

### 2.1 Normalized legs (CSV)

Header:
`trade_id, symbol, trade_date, side, quantity, price, segment, series, expiry, strike, option_type, charges`

- `side` ∈ `BUY|SELL` (case-insensitive); `segment` e.g. `NSE`, `FNO`, `EQ`.
- `trade_date`: `DD-MM-YYYY` or ISO (the sample fixture uses `01-04-2026`);
  parser accepts `DD-MM-YYYY`, `YYYY-MM-DD`, and the `order_execution_time`
  style (`YYYY-MM-DD HH:MM:SS`).
- **Tradebook column aliases**:
  `symbol←symbol,tradingsymbol,trading_symbol,scrip` ·
  `trade_date←trade_date,date,order_execution_time,execution_time` ·
  `side←trade_type,side,buy_sell,type` · `quantity←quantity,qty` ·
  `price←price,trade_price,avg_price,average_price` ·
  `segment←segment,exchange_segment` · `series←series,instrument` ·
  `trade_id←trade_id,order_id,execution_id` ·
  `expiry←expiry,expiry_date` · `strike←strike,strike_price` ·
  `option_type←option_type,instrument_type,option` ·
  `charges←charges,total_charges,brokerage_charges`.

### 2.2 Trade report JSON — `itr_<fy>.json`

Exported by the owner's trading tool (one file per financial year). Shape
(normalized by the import adapter before saving):

```jsonc
{
  "source": "tradebook", "tradebook_path": "…", "fy": "2026-27",
  "rows_imported": 412, "rows_skipped": 0, "errors": [],
  "fno": { /* HeadSummary: net_pnl, turnover, charges, … */ },
  "speculative": { /* HeadSummary */ },
  "delivery": { /* HeadSummary */ },
  "charges": { /* head → total */ },
  "turnover": { /* head → turnover */ },
  "capital_gains": [ /* CapitalGainRow: gain_type STCG|LTCG, gain, … */ ],
  "trades": [ /* RoundTrip rows */ ],
  "open_lots": 0,
  "estimates": {
    "new": { "regime": "new", "total_income": 0, "business_income": 0, "slab_income": 0,
             "stcg": 0, "ltcg": 0, "slab_tax": 0, "special_tax": 0, "rebate": 0,
             "surcharge": 0, "cess": 0, "total_tax": 0, "effective_rate": 0, "notes": [] },
    "old": { /* … */ },
    "44ad": { /* when applicable */ }
  },
  "recommended": "new", "advance_tax": [ { "quarter": "Q1", "due_date": "…",
    "cumulative_pct": 15, "amount": 0, "paid": 0, "balance": 0 } ],
  "itr_form": "ITR-3", "audit": { /* thresholds / flags */ }, "profile": { /* loaded profile */ },
  "notes": [], "generated_at": "…",
  "schedule_hint": { "ITR_form": "ITR-3", "business_head": "…",
    "capital_gains_schedule": "…", "audit": { /* … */ }, "advance_tax": [ /* … */ ] }
}
```

### 2.3 Paper/simulated ledger guard

- A simulated paper-trading export (for example `state.json` + `trades.csv`
  with `net_pnl`, `mae`, `mfe`) is **not filing data** (FR-25).
- The importer rejects or flags such files and never merges them into real
  trade totals.

## 3. Rules data (`rules/ty-*.json`)

```jsonc
{
  "taxYear": "2026-27",
  "label": "Tax Year 2026-27 · Income-tax Act, 2025",
  "act": "Income-tax Act, 2025",
  "status": "tbc",                        // verified | tbc  (shown as a UI note)
  "currency": "INR", "moneyUnit": "paise",
  "dueDates": { "noAudit": "2027-07-31", "businessNoAudit": "2027-08-31",
                "audit": "2027-10-31", "tp": "2027-11-30", "belated": "2027-12-31", "revised": "2028-03-31" },
  "standardDeduction": { "new": 7500000, "old": 5000000, "capAtSalary": true },
  "newRegimeSlabs": [ { "upto": 40000000, "ratePct": 0 }, { "upto": 80000000, "ratePct": 5 },
    { "upto": 120000000, "ratePct": 10 }, { "upto": 160000000, "ratePct": 15 },
    { "upto": 200000000, "ratePct": 20 }, { "upto": 240000000, "ratePct": 25 },
    { "upto": null, "ratePct": 30 } ],
  "oldRegimeSlabs": { "lt60": [ /* 2.5L/5L/10L */ ], "60to79": [ /* 3L… */ ], "80plus": [ /* 5L… */ ] },
  "rebate": { "new": { "maxIncome": 120000000, "maxRebate": 6000000, "marginalRelief": true },
              "old": { "maxIncome": 50000000, "maxRebate": 1250000, "marginalRelief": false },
              "residentsOnly": true, "slabTaxOnly": true },
  "surcharge": { "new": [ { "above": 500000000, "ratePct": 10 }, { "above": 1000000000, "ratePct": 15 },
                          { "above": 2000000000, "ratePct": 25 } ],
                 "old": [ { "above": 500000000, "ratePct": 10 }, { "above": 1000000000, "ratePct": 15 },
                          { "above": 2000000000, "ratePct": 25 }, { "above": 5000000000, "ratePct": 37 } ],
                 "specialRateCapPct": 15, "marginalRelief": true },
  "cessPct": 4,
  "capitalGains": { "equityStcgPct": 20, "equityLtcgPct": 12.5, "equityLtcgExemption": 12500000,
                    "otherLtcgPct": 12.5, "ltcgHoldingMonths": 12 },
  "deductionCaps": { "80C": 15000000, "80CCD1B": 5000000, "80TTA": 1000000, "80TTB": 5000000,
                     "24bSelfOccupied": 20000000, "80D": 5000000, "80E": null, "80G": null },
  // v1 notes: caps are old-regime-only; 80D is a flat ₹50k cap (the ₹25k self /
  // parents split is a Phase 4 input rule); 80TTB (seniors) vs 80TTA eligibility
  // is checked at input time; null caps (80E/80G) are returned as
  // `deductionsIgnored` so the UI can flag them instead of silently dropping.
  "setOff": { "hpLossInterHeadCap": 20000000, "carryForwardYears": { "stcl": 8, "ltcl": 8,
              "speculative": 4, "nonSpeculative": 8, "houseProperty": 8 } },
  "advanceTax": { "instalments": [ { "due": "2026-06-15", "cumPct": 15 }, { "due": "2026-09-15", "cumPct": 45 },
                 { "due": "2026-12-15", "cumPct": 75 }, { "due": "2027-03-15", "cumPct": 100 } ],
                 "threshold": 1000000 },
  "citations": { "newRegime": "s.202 (Act 2025; old 115BAC)", "rebate": "s.156 (old 87A)",
                 "stdDeduction": "s.19(1) (old 16(ia))", "capitalGains": "s.111A/112A (map tbc)" }
}
```

(Values above are illustrative; Phase 2 writes the final files from
`docs/domain.md` and marks unverified items `tbc`.)

## 4. Computed models

```jsonc
// ComputeResult (immutable, returned by tax/compute.js — Phase 2a shape;
// Phase 2b adds heads/setOff/gti and the advance schedule rows)
{
  "taxYear": "2026-27", "rulesVersion": "ty-2026-27@1",
  "capitalGains": {
    "netStcg": 0, "netLtcgEquity": 0, "netLtcgOther": 0,
    "exemptionUsed": 0, "taxableStcg": 0, "taxableLtcg": 0, "tax": 0,
    "carriedForward": { "stcl": 0, "ltcl": 0 }
  },
  "regimes": {
    "new": { "totalIncome": 0, "standardDeduction": 0, "slabIncome": 0,
             "deductions": 0, "deductionsIgnored": [ /* { section, claimed } */ ],
             "slabTax": 0, "specialTax": 0, "rebate": 0, "surcharge": 0,
             "cess": 0, "totalLiability": 0, "effectiveRatePct": 0,
             "advanceTaxBase": 0, "net": 0 },
    "old": { /* … */ }
  },
  "recommended": "new", "saving": 0,
  "taxesPaid": { "tds": 0, "tcs": 0, "advance": 0, "selfAssessment": 0, "total": 0 },
  "trace": [ /* { id, label, value } */ ]
}

// `totalIncome` includes net capital gains after set-off but before the
// ₹1.25 L equity LTCG exemption (so rebate/surcharge thresholds see it).
// `advanceTaxBase` = totalLiability − TDS − TCS (the advance-tax threshold
// and instalments are computed on it). `net` = totalLiability − taxesPaid.total
// per regime (positive = payable, negative = refund). `saving` = old − new.

// Finding (review.js)
{ "id": "RC-10", "severity": "high", "title": "Turnover above audit threshold",
  "detail": "…", "fieldPath": "years.2026-27.trades.tradeReport.turnover.fno", "actions": [] }

// Trace node (trace.js)
{ "id": "t.rebate.new", "label": "Rebate u/s 156", "inputs": { "slabTax": 6000000, "totalIncome": 120000000 },
  "ruleCite": "rules/ty-2026-27.json#rebate.new", "value": 6000000 }
```

## 5. Google Sheets layout

Created/owned by the user's Apps Script; readable tabs are projections:

| Tab | Columns (readable mirror) |
| --- | --- |
| `Profile` | name, ageBand, residentialStatus, taxYear, generatedAt |
| `Income` | head, label, amount (₹, 2 dp), source badge, note |
| `Capital Gains` | type (STCG/LTCG), symbol, buyDate, sellDate, qty, gain, head |
| `Business` | head (F&O/intraday/presumptive), pnl, turnover, charges |
| `Deductions` | section, claimed, allowed, regime |
| `Taxes Paid` | kind (TDS/TCS/advance/self), deductor/date, amount |
| `Summary` | totalIncome new/old, tax new/old, recommended, saving, net |
| `_state` (hidden) | chunk index, chunks, checksum, schemaVersion, savedAt |

Never in the Sheet: script URL, token (checked by the script, stripped before
write), PAN, raw files.

## 6. Versioning & migrations

- `schemaVersion` integer; `state/migrations.js` maps n → n+1, run on load;
  unknown future version → read-only banner + backup prompt.
- Rules carry their own `rulesVersion`; computations display it so a past
  working paper can say which rules produced it.
