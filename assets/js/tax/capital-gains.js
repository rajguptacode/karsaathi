/* Capital gains: same-year set-off, equity LTCG exemption and special-rate tax.
   Inputs and outputs are integer paise. Rates/exemption come from rules/. */

const nonNegative = (value) => (Number.isSafeInteger(value) && value > 0 ? value : 0);

/**
 * Compute capital-gains tax in integer paise.
 *
 * Set-off order: STCL against STCG; LTCL against other LTCG; STCL against other
 * LTCG; LTCL against equity LTCG; STCL against equity LTCG. That consumes the
 * less flexible LTCL against non-exempt gains first and keeps the equity LTCG
 * exemption intact; the exemption is applied after all set-off. `stcl`/`ltcl`
 * are the losses available for set-off this year (current-year or brought-forward).
 */
export function capitalGainsTax({ stcgEquity, ltcgEquity, ltcgOther, stcl, ltcl }, rules) {
  const stcg = nonNegative(stcgEquity);
  let ltcgE = nonNegative(ltcgEquity);
  let ltcgO = nonNegative(ltcgOther);
  let stclLeft = nonNegative(stcl);
  let ltclLeft = nonNegative(ltcl);

  const stclVsStcg = Math.min(stclLeft, stcg);
  stclLeft -= stclVsStcg;
  const netStcg = stcg - stclVsStcg;

  const ltclVsOther = Math.min(ltclLeft, ltcgO);
  ltclLeft -= ltclVsOther;
  ltcgO -= ltclVsOther;

  const stclVsOther = Math.min(stclLeft, ltcgO);
  stclLeft -= stclVsOther;
  ltcgO -= stclVsOther;

  const ltclVsEquity = Math.min(ltclLeft, ltcgE);
  ltclLeft -= ltclVsEquity;
  ltcgE -= ltclVsEquity;

  const stclVsEquity = Math.min(stclLeft, ltcgE);
  stclLeft -= stclVsEquity;
  ltcgE -= stclVsEquity;

  const netLtcgEquity = ltcgE;
  const netLtcgOther = ltcgO;

  const { equityStcgPct, equityLtcgPct, equityLtcgExemption, otherLtcgPct } = rules.capitalGains;
  const exemptionUsed = Math.min(netLtcgEquity, nonNegative(equityLtcgExemption));
  const taxableLtcgEquity = netLtcgEquity - exemptionUsed;
  const taxableStcg = netStcg;
  const taxableLtcg = taxableLtcgEquity + netLtcgOther;

  const tax = Math.round(
    (taxableStcg * equityStcgPct + taxableLtcgEquity * equityLtcgPct + netLtcgOther * otherLtcgPct) / 100
  );

  return {
    netStcg,
    netLtcgEquity,
    netLtcgOther,
    exemptionUsed,
    taxableStcg,
    taxableLtcg,
    tax,
    carriedForward: { stcl: stclLeft, ltcl: ltclLeft }
  };
}
