/* Surcharge on income tax, with marginal relief around each threshold.
   Rates, thresholds and the special-rate cap come from rules/. */

import { slabTax } from "./slabs.js";

function sortedBands(regime, rules) {
  const source = (rules.surcharge && rules.surcharge[regime]) || [];
  return source
    .filter((band) => band && Number.isFinite(band.above) && Number.isFinite(band.ratePct))
    .map((band) => ({ above: band.above, ratePct: band.ratePct }))
    .sort((a, b) => a.above - b.above);
}

/** Highest surcharge rate (percent) applicable at this total income; 0 below the first band. */
export function surchargeRate(totalIncome, regime, rules) {
  const income = Number.isSafeInteger(totalIncome) ? totalIncome : 0;
  let rate = 0;
  for (const band of sortedBands(regime, rules)) {
    if (income > band.above) rate = band.ratePct;
  }
  return rate;
}

/**
 * Surcharge in integer paise.
 * The full rate applies to slab-rate tax; special-rate tax is capped at
 * rules.surcharge.specialRateCapPct. Marginal relief (when enabled) keeps
 * tax + surcharge within tax and surcharge at the threshold plus income above it,
 * with the special-rate tax held constant.
 */
export function surcharge({ regime, totalIncome, slabTax: slab, specialTax, ageBand = "lt60" }, rules) {
  const income = Number.isSafeInteger(totalIncome) ? Math.max(0, totalIncome) : 0;
  const slabPaise = Number.isSafeInteger(slab) ? Math.max(0, slab) : 0;
  const special = Number.isSafeInteger(specialTax) ? Math.max(0, specialTax) : 0;
  const config = rules.surcharge || {};
  const cap = config.specialRateCapPct;

  if (special > 0 && (typeof cap !== "number" || !Number.isFinite(cap))) {
    throw new TypeError("rules.surcharge.specialRateCapPct must be a finite number when specialTax > 0.");
  }

  const bands = sortedBands(regime, rules);
  let index = -1;
  for (let i = 0; i < bands.length; i++) {
    if (income > bands[i].above) index = i;
  }
  if (index < 0) return 0;

  const rate = bands[index].ratePct;
  const threshold = bands[index].above;
  const previousRate = index === 0 ? 0 : bands[index - 1].ratePct;
  const specialRate = special > 0 ? Math.min(rate, cap) : 0;
  const gross = Math.round((slabPaise * rate + special * specialRate) / 100);

  if (config.marginalRelief !== true) return gross;

  const slabAtThreshold = slabTax(threshold, regime, ageBand, rules);
  const specialAtThresholdRate = special > 0 ? Math.min(previousRate, cap) : 0;
  const surchargeAtThreshold = Math.round(
    (slabAtThreshold * previousRate + special * specialAtThresholdRate) / 100
  );
  const excess = income - threshold;
  const allowed = slabAtThreshold + special + surchargeAtThreshold + excess - (slabPaise + special);
  return Math.max(0, Math.min(gross, allowed));
}
