import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { computeTax } from "../../assets/js/tax/compute.js";
import { slabTax } from "../../assets/js/tax/slabs.js";
import { surcharge } from "../../assets/js/tax/surcharge.js";
import { capitalGainsTax } from "../../assets/js/tax/capital-gains.js";
import { advanceSchedule } from "../../assets/js/tax/advance-tax.js";

const RULES = JSON.parse(readFileSync(new URL("../../rules/ty-2026-27.json", import.meta.url), "utf8"));
const clone = (value) => JSON.parse(JSON.stringify(value));

test("NaN, Infinity, fractional, negative and non-safe-integer inputs clamp to zero", () => {
  const badValues = [NaN, Infinity, -Infinity, 1.5, -1, Number.MAX_SAFE_INTEGER + 1, "120000000", null, undefined, 10n];
  for (const bad of badValues) {
    const r = computeTax(
      {
        salaryIncome: bad,
        housePropertyIncome: bad,
        otherIncome: bad,
        stcgEquity: bad,
        ltcgEquity: bad,
        ltcgOther: bad,
        stcl: bad,
        ltcl: bad,
        deductions: { "80C": bad },
        taxesPaid: { tds: bad, tcs: bad, advance: bad, selfAssessment: bad }
      },
      RULES
    );
    for (const regime of ["new", "old"]) {
      assert.equal(r.regimes[regime].totalIncome, 0, String(bad));
      assert.equal(r.regimes[regime].slabTax, 0, String(bad));
      assert.equal(r.regimes[regime].rebate, 0, String(bad));
      assert.equal(r.regimes[regime].surcharge, 0, String(bad));
      assert.equal(r.regimes[regime].cess, 0, String(bad));
      assert.equal(r.regimes[regime].totalLiability, 0, String(bad));
    }
    assert.equal(r.taxesPaid.total, 0, String(bad));
    assert.equal(r.capitalGains.tax, 0, String(bad));
    assert.equal(slabTax(bad, "new", "lt60", RULES), 0, String(bad));
    assert.equal(surcharge({ regime: "new", totalIncome: bad, slabTax: bad, specialTax: bad }, RULES), 0, String(bad));
    assert.equal(capitalGainsTax({ stcgEquity: bad, ltcgEquity: bad, stcl: bad, ltcl: bad }, RULES).tax, 0, String(bad));
    assert.deepEqual(advanceSchedule({ totalLiability: bad }, RULES), [], String(bad));
  }
});

test("negative deductions and negative taxes paid are ignored, not netted", () => {
  const r = computeTax(
    {
      salaryIncome: 105000000,
      deductions: { "80C": -15000000, "80D": -5000000, "24b": -20000000 },
      taxesPaid: { tds: -100, advance: 100 }
    },
    RULES
  );
  assert.equal(r.regimes.old.deductions, 0);
  assert.equal(r.regimes.old.slabIncome, 100000000);
  assert.equal(r.regimes.new.deductions, 0);
  assert.deepEqual(r.taxesPaid, { tds: 0, tcs: 0, advance: 100, selfAssessment: 0, total: 100 });
});

test("empty slab arrays throw; empty surcharge bands and instalments degrade safely", () => {
  const noNewSlabs = clone(RULES);
  noNewSlabs.newRegimeSlabs = [];
  assert.throws(() => computeTax({ salaryIncome: 120000000 }, noNewSlabs), /No slabs in rules for regime new/);

  const noOldSlabs = clone(RULES);
  noOldSlabs.oldRegimeSlabs.lt60 = [];
  assert.throws(() => slabTax(50000000, "old", "lt60", noOldSlabs), /No slabs in rules for regime old/);

  const noBands = clone(RULES);
  noBands.surcharge.new = [];
  assert.equal(computeTax({ salaryIncome: 510000000 }, noBands).regimes.new.surcharge, 0);

  const noInstalments = clone(RULES);
  noInstalments.advanceTax.instalments = [];
  assert.deepEqual(advanceSchedule({ totalLiability: 10000000 }, noInstalments), []);
});

test("missing surcharge.marginalRelief behaves as disabled without crashing", () => {
  const noFlag = clone(RULES);
  delete noFlag.surcharge.marginalRelief;
  assert.equal(
    surcharge({ regime: "new", totalIncome: 510000000, slabTax: 111000000, specialTax: 0 }, noFlag),
    11100000
  );
  // Gross salary 51,75,000 less the 75,000 new-regime standard deduction -> 51,00,000.
  const n = computeTax({ salaryIncome: 517500000 }, noFlag).regimes.new;
  assert.equal(n.surcharge, 11100000);
  assert.equal(n.cess, 4884000);
  assert.equal(n.totalLiability, 126984000);
});
