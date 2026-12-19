/* Full tax computation for one tax year. Pure: no DOM, no I/O, no clock.
   Inputs are integer paise; every rule value comes from the supplied rules object. */

import { slabTax } from "./slabs.js";
import { rebate } from "./rebate.js";
import { surcharge } from "./surcharge.js";
import { capitalGainsTax } from "./capital-gains.js";

const DEDUCTION_ALIASES = { "24b": "24bSelfOccupied" };

const safe = (value) => (Number.isSafeInteger(value) ? value : 0);
const positive = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0);

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/* Salary head: standard deduction per regime, capped at gross salary unless
   rules.standardDeduction.capAtSalary is false. */
function standardDeductionFor(salaryIncome, regime, rules) {
  const config = rules.standardDeduction || {};
  const allowed = Number.isSafeInteger(config[regime]) && config[regime] > 0 ? config[regime] : 0;
  return config.capAtSalary ? Math.min(positive(salaryIncome), allowed) : allowed;
}

/* v1: every cap in rules.deductionCaps is treated as old-regime-only; the new
   regime gets no Chapter VI-A deductions. Aliases are grouped by their canonical
   cap key and the cap is applied once to the summed claim. Claims with no
   positive cap are reported in `ignored` instead of being silently dropped. */
function deductionsFor(input, rules, regime) {
  if (regime !== "old") return { total: 0, items: [], ignored: [] };
  const caps = rules.deductionCaps || {};
  const grouped = new Map();
  const ignored = [];
  for (const [section, raw] of Object.entries(input.deductions || {})) {
    const claimed = positive(raw);
    if (claimed === 0) continue;
    const capKey = DEDUCTION_ALIASES[section] || section;
    const cap = caps[capKey];
    if (!Number.isSafeInteger(cap) || cap <= 0) {
      ignored.push({ section, claimed });
      continue;
    }
    const entry = grouped.get(capKey) || { cap, claimed: 0 };
    entry.claimed += claimed;
    grouped.set(capKey, entry);
  }
  let total = 0;
  const items = [];
  for (const [section, entry] of grouped) {
    const allowed = Math.min(entry.claimed, entry.cap);
    total += allowed;
    items.push({ section, claimed: entry.claimed, allowed });
  }
  return { total, items, ignored };
}

/**
 * Compute tax under both regimes and recommend the cheaper one.
 *
 * `salaryIncome` is gross salary; the rules standard deduction is applied per
 * regime. `housePropertyIncome` is taken as given: Phase 2a expects the caller
 * to apply the inter-head loss cap. `ageBand` and `residentialStatus` are
 * optional and default to "lt60" / "resident"; any non-resident status other
 * than "resident" (or null/undefined) is treated as non-resident and uses the
 * lt60 old-regime slabs with no rebate. Total income includes net capital gains
 * after set-off but before the equity LTCG exemption. `saving` is old liability
 * minus new liability, so a positive value means the new regime saves tax.
 */
export function computeTax(input, rules) {
  if (!rules || typeof rules !== "object") throw new TypeError("computeTax needs a rules object.");
  const data = input || {};
  const rawStatus = data.residentialStatus;
  const residentialStatus =
    rawStatus === undefined || rawStatus === null || rawStatus === "resident" ? "resident" : "nonResident";
  const ageBand =
    residentialStatus === "nonResident"
      ? "lt60"
      : rules.oldRegimeSlabs && rules.oldRegimeSlabs[data.ageBand]
        ? data.ageBand
        : "lt60";

  const salaryIncome = positive(data.salaryIncome);
  const otherNormalIncome =
    safe(data.housePropertyIncome) +
    safe(data.otherIncome) +
    safe(data.speculativeIncome) +
    safe(data.nonSpeculativeIncome);

  const capitalGains = capitalGainsTax(data, rules);
  const netCapitalGains =
    capitalGains.netStcg + capitalGains.netLtcgEquity + capitalGains.netLtcgOther;

  const paid = data.taxesPaid || {};
  const taxesPaid = {
    tds: positive(paid.tds),
    tcs: positive(paid.tcs),
    advance: positive(paid.advance),
    selfAssessment: positive(paid.selfAssessment)
  };
  taxesPaid.total = taxesPaid.tds + taxesPaid.tcs + taxesPaid.advance + taxesPaid.selfAssessment;

  const regimeResult = (regime) => {
    const deductions = deductionsFor(data, rules, regime);
    const standardDeduction = standardDeductionFor(salaryIncome, regime, rules);
    const normalIncome = Math.max(0, salaryIncome - standardDeduction) + otherNormalIncome;
    const slabIncome = Math.max(0, normalIncome - deductions.total);
    const totalIncome = slabIncome + netCapitalGains;
    const slab = slabTax(slabIncome, regime, ageBand, rules);
    const rebateAmount = rebate({ regime, totalIncome, slabTax: slab, residentialStatus }, rules);
    const slabAfterRebate = Math.max(0, slab - rebateAmount);
    const surchargeAmount = surcharge(
      { regime, totalIncome, slabTax: slabAfterRebate, specialTax: capitalGains.tax, ageBand },
      rules
    );
    const cess = Math.round(((slabAfterRebate + capitalGains.tax + surchargeAmount) * rules.cessPct) / 100);
    const totalLiability = slabAfterRebate + capitalGains.tax + surchargeAmount + cess;
    const effectiveRatePct =
      totalIncome > 0 ? Math.round((totalLiability / totalIncome) * 10000) / 100 : 0;
    const advanceTaxBase = Math.max(0, totalLiability - taxesPaid.tds - taxesPaid.tcs);
    return {
      totalIncome,
      standardDeduction,
      slabIncome,
      deductions: deductions.total,
      deductionsIgnored: deductions.ignored,
      slabTax: slab,
      specialTax: capitalGains.tax,
      rebate: rebateAmount,
      surcharge: surchargeAmount,
      cess,
      totalLiability,
      effectiveRatePct,
      advanceTaxBase,
      net: totalLiability - taxesPaid.total
    };
  };

  const regimes = { new: regimeResult("new"), old: regimeResult("old") };
  const recommended = regimes.old.totalLiability < regimes.new.totalLiability ? "old" : "new";
  const saving = regimes.old.totalLiability - regimes.new.totalLiability;

  const trace = [
    { id: "salaryIncome", label: "Salary (gross)", value: salaryIncome },
    { id: "capitalGains.net", label: "Net capital gains", value: netCapitalGains },
    { id: "capitalGains.tax", label: "Capital-gains tax", value: capitalGains.tax },
    { id: "capitalGains.exemptionUsed", label: "Equity LTCG exemption used", value: capitalGains.exemptionUsed },
    ...["new", "old"].flatMap((regime) => [
      { id: "regime." + regime + ".standardDeduction", label: regime + " standard deduction", value: regimes[regime].standardDeduction },
      { id: "regime." + regime + ".deductions", label: regime + " deductions", value: regimes[regime].deductions },
      { id: "regime." + regime + ".totalIncome", label: regime + " total income", value: regimes[regime].totalIncome },
      { id: "regime." + regime + ".slabTax", label: regime + " slab tax", value: regimes[regime].slabTax },
      { id: "regime." + regime + ".rebate", label: regime + " rebate", value: regimes[regime].rebate },
      { id: "regime." + regime + ".surcharge", label: regime + " surcharge", value: regimes[regime].surcharge },
      { id: "regime." + regime + ".cess", label: regime + " cess", value: regimes[regime].cess },
      { id: "regime." + regime + ".totalLiability", label: regime + " total liability", value: regimes[regime].totalLiability },
      { id: "regime." + regime + ".advanceTaxBase", label: regime + " advance-tax base", value: regimes[regime].advanceTaxBase }
    ])
  ];

  return deepFreeze({
    taxYear: rules.taxYear,
    rulesVersion: rules.rulesVersion,
    capitalGains,
    regimes,
    recommended,
    saving,
    taxesPaid,
    trace
  });
}
