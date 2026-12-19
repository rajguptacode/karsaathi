import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { slabTax } from "../../assets/js/tax/slabs.js";
import { surcharge, surchargeRate } from "../../assets/js/tax/surcharge.js";
import { capitalGainsTax } from "../../assets/js/tax/capital-gains.js";
import { computeTax } from "../../assets/js/tax/compute.js";

const load = (ty) => JSON.parse(readFileSync(new URL(`../../rules/ty-${ty}.json`, import.meta.url), "utf8"));
const RULES = { "2025-26": load("2025-26"), "2026-27": load("2026-27") };
const clone = (value) => JSON.parse(JSON.stringify(value));

test("both rules files load and carry the corrected surcharge thresholds in paise", () => {
  for (const ty of ["2025-26", "2026-27"]) {
    const r = RULES[ty];
    assert.equal(r.taxYear, ty);
    assert.match(r.rulesVersion, new RegExp("^ty-" + ty + "@\\d+$"));
    assert.deepEqual(r.surcharge.new, [
      { above: 500000000, ratePct: 10 }, // > 50 L
      { above: 1000000000, ratePct: 15 }, // > 1 Cr
      { above: 2000000000, ratePct: 25 } // > 2 Cr
    ]);
    assert.deepEqual(r.surcharge.old, [
      { above: 500000000, ratePct: 10 },
      { above: 1000000000, ratePct: 15 },
      { above: 2000000000, ratePct: 25 },
      { above: 5000000000, ratePct: 37 } // > 5 Cr, old regime only
    ]);
    for (const band of [...r.surcharge.new, ...r.surcharge.old]) {
      assert.ok(band.above > r.newRegimeSlabs[r.newRegimeSlabs.length - 2].upto, ty + " band above top slab");
    }
  }
});

test("surcharge thresholds read directly from rules (no scaling): exact boundary and one step above", () => {
  for (const ty of ["2025-26", "2026-27"]) {
    const r = RULES[ty];
    assert.equal(surchargeRate(500000000, "new", r), 0);
    assert.equal(surchargeRate(500000001, "new", r), 10);
    assert.equal(surchargeRate(1000000000, "new", r), 10);
    assert.equal(surchargeRate(1000000001, "new", r), 15);
    assert.equal(surchargeRate(2000000000, "new", r), 15);
    assert.equal(surchargeRate(2000000001, "new", r), 25);
    assert.equal(surchargeRate(500000000, "old", r), 0);
    assert.equal(surchargeRate(5000000000, "old", r), 25);
    assert.equal(surchargeRate(5000000001, "old", r), 37);

    assert.equal(surcharge({ regime: "new", totalIncome: 500000000, slabTax: 108000000, specialTax: 0 }, r), 0);
    assert.equal(
      surcharge({ regime: "new", totalIncome: 500000001, slabTax: 108000000, specialTax: 0 }, r),
      1
    );
  }
});

test("both rules years give identical results for the same input", () => {
  const inputs = [
    { salaryIncome: 120000000 },
    { salaryIncome: 510000000 },
    { salaryIncome: 150000000, stcgEquity: 4000000, ltcgEquity: 20000000, deductions: { "80C": 15000000 } },
    { stcgEquity: 8000000, ltcl: 5000000 }
  ];
  for (const input of inputs) {
    const a = computeTax(input, RULES["2025-26"]);
    const b = computeTax(input, RULES["2026-27"]);
    assert.deepEqual(a.regimes, b.regimes);
    assert.deepEqual(a.capitalGains, b.capitalGains);
    assert.deepEqual(a.taxesPaid, b.taxesPaid);
    assert.deepEqual(a.trace, b.trace);
    assert.equal(a.recommended, b.recommended);
    assert.equal(a.saving, b.saving);
  }
});

test("computation follows rules data, not literals", () => {
  // Slab rate change: 8,00,000 new-regime slab 5% -> 10%.
  const slabRules = clone(RULES["2026-27"]);
  slabRules.newRegimeSlabs[1].ratePct = 10;
  assert.equal(slabTax(80000000, "new", "lt60", RULES["2026-27"]), 2000000);
  assert.equal(slabTax(80000000, "new", "lt60", slabRules), 4000000);

  // Rebate cap change (gross 12,75,000 -> taxable income 12,00,000 in the new regime).
  const noRebateRules = clone(RULES["2026-27"]);
  noRebateRules.rebate.new.maxRebate = 0;
  assert.equal(computeTax({ salaryIncome: 127500000 }, RULES["2026-27"]).regimes.new.totalLiability, 0);
  assert.equal(computeTax({ salaryIncome: 127500000 }, noRebateRules).regimes.new.totalLiability, 6240000);

  // Cess change.
  const zeroCessRules = clone(RULES["2026-27"]);
  zeroCessRules.cessPct = 0;
  assert.equal(computeTax({ salaryIncome: 157500000 }, RULES["2026-27"]).regimes.new.totalLiability, 10920000);
  assert.equal(computeTax({ salaryIncome: 157500000 }, zeroCessRules).regimes.new.totalLiability, 10500000);

  // Standard deduction change.
  const stdRules = clone(RULES["2026-27"]);
  stdRules.standardDeduction.new = 5000000;
  const stdChanged = computeTax({ salaryIncome: 127500000 }, stdRules).regimes.new;
  assert.equal(stdChanged.standardDeduction, 5000000);
  assert.equal(stdChanged.slabIncome, 122500000);
  assert.equal(stdChanged.totalIncome, 122500000);

  // Surcharge band threshold change: a lower 50L threshold applies 10% to the
  // 51,00,000 slab tax once marginal relief no longer binds.
  const lowBandRules = clone(RULES["2026-27"]);
  lowBandRules.surcharge.new[0].above = 400000000;
  const surchargeIncome = computeTax({ salaryIncome: 517500000 }, RULES["2026-27"]).regimes.new;
  assert.equal(surchargeIncome.totalIncome, 510000000);
  assert.equal(surchargeIncome.surcharge, 7000000);
  assert.equal(computeTax({ salaryIncome: 517500000 }, lowBandRules).regimes.new.surcharge, 11100000);

  // Capital-gains rate change.
  const cgRules = clone(RULES["2026-27"]);
  cgRules.capitalGains.equityStcgPct = 10;
  assert.equal(capitalGainsTax({ stcgEquity: 5000000 }, RULES["2026-27"]).tax, 1000000);
  assert.equal(capitalGainsTax({ stcgEquity: 5000000 }, cgRules).tax, 500000);

  // Deduction cap change.
  const capRules = clone(RULES["2026-27"]);
  capRules.deductionCaps["80C"] = 1000000;
  const input = { salaryIncome: 100000000, deductions: { "80C": 5000000 } };
  assert.equal(computeTax(input, RULES["2026-27"]).regimes.old.deductions, 5000000);
  assert.equal(computeTax(input, capRules).regimes.old.deductions, 1000000);

  // Surcharge marginal relief flag.
  const noReliefRules = clone(RULES["2026-27"]);
  noReliefRules.surcharge.marginalRelief = false;
  const surchargeInput = { regime: "new", totalIncome: 510000000, slabTax: 111000000, specialTax: 0 };
  assert.equal(surcharge(surchargeInput, RULES["2026-27"]), 7000000);
  assert.equal(surcharge(surchargeInput, noReliefRules), 11100000);
});

test("assets/js/tax carries no hard-coded rate, cap or threshold literals", () => {
  const dir = new URL("../../assets/js/tax/", import.meta.url);
  const files = readdirSync(dir).filter((name) => name.endsWith(".js"));
  assert.ok(files.length >= 6);
  const forbidden = ["0.2", "0.125", "1250000", "50000000", "120000000", "15000000", "1000000"];
  for (const name of files) {
    const src = readFileSync(new URL(name, dir), "utf8");
    for (const needle of forbidden) {
      assert.ok(!src.includes(needle), name + " must not contain literal " + needle);
    }
    assert.ok(!src.includes("shortcut:"), name + " must not carry a shortcut shim");
  }
});
