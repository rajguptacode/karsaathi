import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rebate } from "../../assets/js/tax/rebate.js";
import { slabTax } from "../../assets/js/tax/slabs.js";
import { computeTax } from "../../assets/js/tax/compute.js";

const RULES = JSON.parse(readFileSync(new URL("../../rules/ty-2026-27.json", import.meta.url), "utf8"));
const clone = (value) => JSON.parse(JSON.stringify(value));

test("rebate is residents-only and slab-tax-only", () => {
  assert.equal(
    rebate({ regime: "new", totalIncome: 120000000, slabTax: 6000000, residentialStatus: "nonResident" }, RULES),
    0
  );
  assert.equal(
    rebate({ regime: "old", totalIncome: 50000000, slabTax: 1250000, residentialStatus: "nonResident" }, RULES),
    0
  );
  assert.equal(
    rebate({ regime: "new", totalIncome: 120000000, slabTax: 6000000, residentialStatus: "resident" }, RULES),
    6000000
  );
});

test("residents-only defaults on (missing key) and only residentsOnly === false allows an NR rebate", () => {
  const missingKey = clone(RULES);
  delete missingKey.rebate.residentsOnly;
  assert.equal(
    rebate({ regime: "new", totalIncome: 120000000, slabTax: 6000000, residentialStatus: "nonResident" }, missingKey),
    0
  );

  const allowed = clone(RULES);
  allowed.rebate.residentsOnly = false;
  assert.equal(
    rebate({ regime: "new", totalIncome: 120000000, slabTax: 6000000, residentialStatus: "nonResident" }, allowed),
    6000000
  );
  const viaCompute = computeTax(
    { salaryIncome: 127500000, residentialStatus: "nonResident" },
    allowed
  );
  assert.equal(viaCompute.regimes.new.totalLiability, 0);
});

test("non-resident senior is forced to the lt60 slabs and gets no rebate", () => {
  const nr = computeTax(
    { salaryIncome: 55000000, ageBand: "80plus", residentialStatus: "nonResident" },
    RULES
  ).regimes.old;
  assert.equal(nr.totalIncome, 50000000);
  assert.equal(nr.slabTax, 1250000); // lt60 slabs: 2.5L nil + 2.5L @ 5% = 12,500
  assert.equal(nr.rebate, 0);
  assert.equal(nr.cess, 50000);
  assert.equal(nr.totalLiability, 1300000);

  const resident = computeTax({ salaryIncome: 55000000, ageBand: "80plus" }, RULES).regimes.old;
  assert.equal(resident.slabTax, 0); // 80plus nil slab up to 5L
  assert.equal(resident.totalLiability, 0);
});

test("new-regime marginal relief just above the threshold", () => {
  // 12,10,000: slab tax 61,500, excess income 10,000 -> rebate 51,500, tax 10,000.
  assert.equal(slabTax(121000000, "new", "lt60", RULES), 6150000);
  const r = rebate({ regime: "new", totalIncome: 121000000, slabTax: 6150000, residentialStatus: "resident" }, RULES);
  assert.equal(r, 5150000);
  // Capped at maxRebate for a large notional tax.
  assert.equal(
    rebate({ regime: "new", totalIncome: 121000000, slabTax: 50000000, residentialStatus: "resident" }, RULES),
    6000000
  );
  // Above the crossover income there is no rebate.
  assert.equal(
    rebate({ regime: "new", totalIncome: 128000000, slabTax: 7200000, residentialStatus: "resident" }, RULES),
    0
  );
});

test("old regime has no marginal relief above its threshold", () => {
  assert.equal(
    rebate({ regime: "old", totalIncome: 50000000, slabTax: 1250000, residentialStatus: "resident" }, RULES),
    1250000
  );
  assert.equal(
    rebate({ regime: "old", totalIncome: 50000100, slabTax: 1250020, residentialStatus: "resident" }, RULES),
    0
  );
});

// ---- Golden cases through computeTax (all amounts paise; inputs are GROSS salary) ----

test("G-01: gross salary 12,75,000 -> new taxable 12,00,000 fully rebated, total 0", () => {
  const n = computeTax({ salaryIncome: 127500000 }, RULES).regimes.new;
  assert.equal(n.standardDeduction, 7500000);
  assert.equal(n.totalIncome, 120000000);
  assert.equal(n.slabIncome, 120000000);
  assert.equal(n.slabTax, 6000000); // 60,000
  assert.equal(n.rebate, 6000000);
  assert.equal(n.cess, 0);
  assert.equal(n.totalLiability, 0);
});

test("G-02: new regime taxable 12,10,000 -> total 10,400", () => {
  const n = computeTax({ salaryIncome: 128500000 }, RULES).regimes.new;
  assert.equal(n.totalIncome, 121000000);
  assert.equal(n.slabTax, 6150000);
  assert.equal(n.rebate, 5150000);
  assert.equal(n.cess, 40000);
  assert.equal(n.totalLiability, 1040000);
});

test("G-03: marginal relief at 12,70,588 and nil at 12,80,000", () => {
  const atCrossover = computeTax({ salaryIncome: 134558800 }, RULES).regimes.new;
  assert.equal(atCrossover.totalIncome, 127058800);
  assert.equal(atCrossover.slabTax, 7058820);
  assert.equal(atCrossover.rebate, 20); // tax + rebate leaves exactly the income over 12L
  assert.equal(atCrossover.cess, 282352);
  assert.equal(atCrossover.totalLiability, 7341152);

  const above = computeTax({ salaryIncome: 135500000 }, RULES).regimes.new;
  assert.equal(above.totalIncome, 128000000);
  assert.equal(above.slabTax, 7200000);
  assert.equal(above.rebate, 0);
  assert.equal(above.cess, 288000);
  assert.equal(above.totalLiability, 7488000);
});

test("G-05: old regime taxable 5,00,000, lt60 -> rebate wipes tax", () => {
  const o = computeTax({ salaryIncome: 55000000 }, RULES).regimes.old;
  assert.equal(o.standardDeduction, 5000000);
  assert.equal(o.slabIncome, 50000000);
  assert.equal(o.slabTax, 1250000);
  assert.equal(o.rebate, 1250000);
  assert.equal(o.totalLiability, 0);
});

test("G-06: old regime taxable 5,00,001 -> no marginal relief, total 13,000.21", () => {
  const o = computeTax({ salaryIncome: 55000100 }, RULES).regimes.old;
  assert.equal(o.slabIncome, 50000100);
  assert.equal(o.slabTax, 1250020); // 12,500 + 20% of 1 rupee
  assert.equal(o.rebate, 0);
  assert.equal(o.cess, 50001);
  assert.equal(o.totalLiability, 1300021);
});

test("G-07: old senior bands at the 5,00,000 exemption limit", () => {
  const senior = computeTax({ salaryIncome: 55000000, ageBand: "60to79" }, RULES).regimes.old;
  assert.equal(senior.slabIncome, 50000000);
  assert.equal(senior.slabTax, 1000000); // 3L nil + 2L * 5%
  assert.equal(senior.rebate, 1000000);
  assert.equal(senior.totalLiability, 0);

  const superSenior = computeTax({ salaryIncome: 55000000, ageBand: "80plus" }, RULES).regimes.old;
  assert.equal(superSenior.slabTax, 0);
  assert.equal(superSenior.rebate, 0);
  assert.equal(superSenior.totalLiability, 0);
});

test("G-07: 80+ just above the 5,00,000 exemption limit is taxed from the first rupee", () => {
  const o = computeTax({ salaryIncome: 55000100, ageBand: "80plus" }, RULES).regimes.old;
  assert.equal(o.slabIncome, 50000100);
  assert.equal(o.slabTax, 20); // 1 rupee * 20%
  assert.equal(o.rebate, 0);
  assert.equal(o.cess, 1);
  assert.equal(o.totalLiability, 21);
});

test("G-08: new-regime 24,00,000 and 24,00,001 boundary", () => {
  const at = computeTax({ salaryIncome: 247500000 }, RULES).regimes.new;
  assert.equal(at.totalIncome, 240000000);
  assert.equal(at.slabTax, 30000000);
  assert.equal(at.cess, 1200000);
  assert.equal(at.totalLiability, 31200000);

  const above = computeTax({ salaryIncome: 247500100 }, RULES).regimes.new;
  assert.equal(above.totalIncome, 240000100);
  assert.equal(above.slabTax, 30000030);
  assert.equal(above.cess, 1200001);
  assert.equal(above.totalLiability, 31200031);
});

test("G-09: non-resident gets no rebate", () => {
  const n = computeTax({ salaryIncome: 127500000, residentialStatus: "nonResident" }, RULES).regimes.new;
  assert.equal(n.totalIncome, 120000000);
  assert.equal(n.rebate, 0);
  assert.equal(n.cess, 240000);
  assert.equal(n.totalLiability, 6240000);

  const o = computeTax({ salaryIncome: 55000000, residentialStatus: "nonResident" }, RULES).regimes.old;
  assert.equal(o.slabIncome, 50000000);
  assert.equal(o.rebate, 0);
  assert.equal(o.cess, 50000);
  assert.equal(o.totalLiability, 1300000);
});

test("rebate threshold boundary: new regime 12,00,001", () => {
  const n = computeTax({ salaryIncome: 127500100 }, RULES).regimes.new;
  assert.equal(n.totalIncome, 120000100);
  assert.equal(n.slabTax, 6000015); // 15% of 1 rupee above 12L
  assert.equal(n.rebate, 5999915); // marginal relief: tax capped at income over 12L
  assert.equal(n.cess, 4);
  assert.equal(n.totalLiability, 104);
});
