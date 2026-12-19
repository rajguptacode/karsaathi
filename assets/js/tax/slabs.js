/* Slab ladders and normal-income slab tax. Pure: rates and boundaries come from rules/. */

/** Return the slab ladder for a regime (old regime: by age band). Always a fresh copy. */
export function slabsFor(regime, ageBand, rules) {
  const slabs =
    regime === "new"
      ? rules.newRegimeSlabs
      : (rules.oldRegimeSlabs && (rules.oldRegimeSlabs[ageBand] || rules.oldRegimeSlabs.lt60));
  if (!Array.isArray(slabs) || slabs.length === 0) throw new Error("No slabs in rules for regime " + regime + ".");
  return slabs.map((slab) => ({ upto: slab.upto, ratePct: slab.ratePct }));
}

/**
 * Tax on normal (slab-rate) income in integer paise.
 * Slices are multiplied by their percentage and the aggregate is rounded once.
 */
export function slabTax(normalIncome, regime, ageBand, rules) {
  const income = Number.isSafeInteger(normalIncome) ? Math.max(0, normalIncome) : 0;
  let previous = 0;
  let total = 0;
  for (const slab of slabsFor(regime, ageBand, rules)) {
    if (income <= previous) break;
    const top = slab.upto == null ? income : Math.min(income, slab.upto);
    total += (top - previous) * slab.ratePct;
    if (slab.upto == null || income <= slab.upto) break;
    previous = slab.upto;
  }
  return Math.round(total / 100);
}
