import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { surcharge, surchargeRate } from "../../assets/js/tax/surcharge.js";
import { slabTax } from "../../assets/js/tax/slabs.js";
import { computeTax } from "../../assets/js/tax/compute.js";

const RULES = JSON.parse(readFileSync(new URL("../../rules/ty-2026-27.json", import.meta.url), "utf8"));
const clone = (value) => JSON.parse(JSON.stringify(value));

test("surcharge rates change strictly above each threshold (new and old)", () => {
  // New: 10% above 50L, 15% above 1Cr, 25% above 2Cr.
  assert.equal(surchargeRate(500000000, "new", RULES), 0);
  assert.equal(surchargeRate(500000001, "new", RULES), 10);
  assert.equal(surchargeRate(1000000000, "new", RULES), 10);
  assert.equal(surchargeRate(1000000001, "new", RULES), 15);
  assert.equal(surchargeRate(2000000000, "new", RULES), 15);
  assert.equal(surchargeRate(2000000001, "new", RULES), 25);

  // Old adds the 37% band above 5Cr.
  assert.equal(surchargeRate(5000000000, "old", RULES), 25);
  assert.equal(surchargeRate(5000000001, "old", RULES), 37);
  assert.equal(surchargeRate(500000000, "old", RULES), 0);
  assert.equal(surchargeRate(500000001, "old", RULES), 10);
});

test("no surcharge at or below the first threshold", () => {
  assert.equal(surcharge({ regime: "new", totalIncome: 500000000, slabTax: 108000000, specialTax: 0 }, RULES), 0);
  assert.equal(surcharge({ regime: "old", totalIncome: 400000000, slabTax: 100000000, specialTax: 0 }, RULES), 0);
  assert.equal(surcharge({ regime: "new", totalIncome: 0, slabTax: 0, specialTax: 0 }, RULES), 0);
});

test("G-19: new regime income 51,00,000 all slab -> 10% band with marginal relief", () => {
  assert.equal(surchargeRate(510000000, "new", RULES), 10);
  assert.equal(slabTax(510000000, "new", "lt60", RULES), 111000000);
  // Gross 10% is 11,100,000; relief caps tax+surcharge at tax on 50L + 1L.
  assert.equal(
    surcharge({ regime: "new", totalIncome: 510000000, slabTax: 111000000, specialTax: 0 }, RULES),
    7000000
  );
  // Gross salary 51,75,000 less the 75,000 standard deduction -> 51,00,000 total income.
  const n = computeTax({ salaryIncome: 517500000 }, RULES).regimes.new;
  assert.equal(n.totalIncome, 510000000);
  assert.equal(n.slabTax, 111000000);
  assert.equal(n.surcharge, 7000000);
  assert.equal(n.cess, 4720000);
  assert.equal(n.totalLiability, 122720000);
});

test("G-20: new regime income 2,01,00,000 -> 25% band; relief includes the surcharge payable at the 2Cr threshold", () => {
  assert.equal(surchargeRate(2010000000, "new", RULES), 25);
  assert.equal(slabTax(2010000000, "new", "lt60", RULES), 561000000);
  // Tax at 2Cr = 558,000,000 with 15% surcharge = 83,700,000; plus 10,000,000
  // income above 2Cr gives 651,700,000 allowed total, i.e. 90,700,000 surcharge.
  assert.equal(
    surcharge({ regime: "new", totalIncome: 2010000000, slabTax: 561000000, specialTax: 0 }, RULES),
    90700000
  );
  // Gross salary 2,01,75,000 less 75,000 standard deduction -> 2,01,00,000.
  const n = computeTax({ salaryIncome: 2017500000 }, RULES).regimes.new;
  assert.equal(n.totalIncome, 2010000000);
  assert.equal(n.slabTax, 561000000);
  assert.equal(n.surcharge, 90700000);
  assert.equal(n.cess, 26068000);
  assert.equal(n.totalLiability, 677768000);
});

test("G-21: special-rate tax surcharge is capped at 15%", () => {
  // 25% band: 25% on slab tax + 15% (not 25%) on special tax.
  const at25 = surcharge(
    { regime: "new", totalIncome: 3000000000, slabTax: 858000000, specialTax: 20000000 },
    RULES
  );
  assert.equal(at25, 217500000); // 214,500,000 + 3,000,000

  // Old 37% band: 37% on slab tax + 15% cap on special tax.
  const at37 = surcharge(
    { regime: "old", totalIncome: 6000000000, slabTax: 1000000000, specialTax: 100000000 },
    RULES
  );
  assert.equal(at37, 385000000); // 370,000,000 + 15,000,000
});

test("G-22: old regime income 5,10,00,000 -> 37% band with marginal relief", () => {
  assert.equal(surchargeRate(5100000000, "old", RULES), 37);
  assert.equal(slabTax(5100000000, "old", "lt60", RULES), 1511250000);
  // At 5Cr: slab tax 1,481,250,000 + 25% surcharge 370,312,500. With 10,00,000
  // income above 5Cr the allowed surcharge is 440,312,500.
  assert.equal(
    surcharge({ regime: "old", totalIncome: 5100000000, slabTax: 1511250000, specialTax: 0 }, RULES),
    440312500
  );
  // Gross salary 5,10,50,000 less the 50,000 old-regime standard deduction.
  const o = computeTax({ salaryIncome: 5105000000 }, RULES).regimes.old;
  assert.equal(o.totalIncome, 5100000000);
  assert.equal(o.slabTax, 1511250000);
  assert.equal(o.surcharge, 440312500);
  assert.equal(o.cess, 78062500);
  assert.equal(o.totalLiability, 2029625000);
});

test("marginal relief across the 1Cr, 2Cr and 5Cr crossings includes surcharge paid at the previous band", () => {
  const at = (income, regime, ageBand) => {
    const slab = slabTax(income, regime, ageBand, RULES);
    return surcharge({ regime, totalIncome: income, slabTax: slab, specialTax: 0, ageBand }, RULES);
  };

  // New, 1Cr crossing (10% -> 15%): 25,800,000 at the threshold; one rupee
  // above adds 100 paise of income and 30 paise of slab tax -> 70 paise surcharge.
  assert.equal(at(1000000000, "new"), 25800000);
  assert.equal(at(1000000100, "new"), 25800070);

  // New, 2Cr crossing (15% -> 25%): 83,700,000 at the threshold; +1 rupee -> +70.
  assert.equal(at(2000000000, "new"), 83700000);
  assert.equal(at(2000000100, "new"), 83700070);

  // Old, 1Cr crossing.
  assert.equal(at(1000000000, "old"), 28125000);
  assert.equal(at(1000000100, "old"), 28125070);

  // Old, 5Cr crossing (25% -> 37%): 370,312,500 at the threshold; +1 rupee -> +70.
  assert.equal(at(5000000000, "old"), 370312500);
  assert.equal(at(5000000100, "old"), 370312570);

  // ageBand reaches slabTax at the threshold: for 80+ the 5Cr slab tax is lower.
  assert.equal(at(5000000100, "old", "80plus"), 370000070);
});

test("marginal relief flag can be turned off in rules (missing flag behaves as disabled)", () => {
  const noRelief = { ...RULES, surcharge: { ...RULES.surcharge, marginalRelief: false } };
  assert.equal(
    surcharge({ regime: "new", totalIncome: 510000000, slabTax: 111000000, specialTax: 0 }, noRelief),
    11100000 // full 10%
  );
  assert.equal(
    surcharge(
      { regime: "new", totalIncome: 3000000000, slabTax: 858000000, specialTax: 20000000 },
      noRelief
    ),
    217500000
  );

  const missingFlag = clone(RULES);
  delete missingFlag.surcharge.marginalRelief;
  assert.equal(
    surcharge({ regime: "new", totalIncome: 510000000, slabTax: 111000000, specialTax: 0 }, missingFlag),
    11100000
  );
});

test("missing specialRateCapPct throws TypeError only when special-rate tax is present", () => {
  const noCap = clone(RULES);
  delete noCap.surcharge.specialRateCapPct;
  assert.throws(
    () =>
      surcharge(
        { regime: "new", totalIncome: 3000000000, slabTax: 858000000, specialTax: 20000000 },
        noCap
      ),
    (error) => error instanceof TypeError && /specialRateCapPct/.test(error.message)
  );
  assert.equal(
    surcharge({ regime: "new", totalIncome: 510000000, slabTax: 111000000, specialTax: 0 }, noCap),
    7000000
  );
  assert.throws(
    () => computeTax({ salaryIncome: 150000000, stcgEquity: 20000000, residentialStatus: "nonResident" }, noCap),
    /specialRateCapPct/
  );
});

test("marginal relief with empty slab arrays surfaces the slabs.js error", () => {
  const noSlabs = clone(RULES);
  noSlabs.newRegimeSlabs = [];
  assert.throws(
    () => surcharge({ regime: "new", totalIncome: 510000000, slabTax: 111000000, specialTax: 0 }, noSlabs),
    /No slabs in rules for regime new/
  );
});
