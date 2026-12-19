/* Rebate on slab-rate tax (residents only by default). Special-rate tax is
   deliberately out of scope: the caller passes only the slab tax, per the rules'
   slabTaxOnly flag. */

/**
 * Rebate in integer paise for the given regime.
 * Non-residents get no rebate unless rules.rebate.residentsOnly is explicitly false.
 * New regime: full rebate within the threshold, then marginal relief (capped at maxRebate).
 * Old regime: full rebate within the threshold only (no marginal relief).
 */
export function rebate({ regime, totalIncome, slabTax, residentialStatus }, rules) {
  const config = rules.rebate && rules.rebate[regime];
  if (!config) return 0;
  if (rules.rebate.residentsOnly !== false && residentialStatus !== "resident") return 0;

  const income = Number.isSafeInteger(totalIncome) ? Math.max(0, totalIncome) : 0;
  const tax = Number.isSafeInteger(slabTax) ? Math.max(0, slabTax) : 0;
  if (income <= config.maxIncome) return Math.min(tax, config.maxRebate);
  if (!config.marginalRelief) return 0;

  const excess = income - config.maxIncome;
  return Math.min(Math.max(0, tax - excess), config.maxRebate);
}
