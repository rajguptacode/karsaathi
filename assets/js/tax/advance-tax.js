/* Advance-tax instalment schedule. Pure: dates, percentages and the threshold
   all come from rules/. */

const nonNegative = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0);

/**
 * Build the cumulative advance-tax schedule.
 *
 * @param {object} input
 * @param {number} input.totalLiability Tax for the year in paise before taxes paid.
 * @param {number} [input.tds] TDS credit in paise (reduces the advance-tax base).
 * @param {number} [input.tcs] TCS credit in paise (reduces the advance-tax base).
 * @param {number|Array<{date: string, amount: number}>} [input.paid]
 *   A total paid (allocated cumulatively at each due date, capped at that date's
 *   amount) or individual challans allocated by ISO date.
 * @param {object} rules
 * @returns {Array<{due: string, cumPct: number, amount: number, paid: number, balance: number}>}
 *   Instalments are computed on max(0, totalLiability - tds - tcs). `amount` and
 *   `paid` are cumulative; `balance` = amount - paid (negative means paid ahead).
 *   Empty when the base is below the rules threshold.
 */
export function advanceSchedule({ totalLiability, tds = 0, tcs = 0, paid = 0 }, rules) {
  const liability = Math.max(0, nonNegative(totalLiability) - nonNegative(tds) - nonNegative(tcs));
  if (liability < rules.advanceTax.threshold) return [];

  const challans = Array.isArray(paid) ? paid : null;
  const paidTotal = challans ? 0 : nonNegative(paid);

  return rules.advanceTax.instalments.map((instalment) => {
    const amount = Math.round((liability * instalment.cumPct) / 100);
    const paidAtDate = challans
      ? challans.reduce(
          (sum, challan) =>
            sum + (challan && typeof challan.date === "string" && challan.date <= instalment.due ? nonNegative(challan.amount) : 0),
          0
        )
      : Math.min(paidTotal, amount);
    return {
      due: instalment.due,
      cumPct: instalment.cumPct,
      amount,
      paid: paidAtDate,
      balance: amount - paidAtDate
    };
  });
}
