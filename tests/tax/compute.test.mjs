import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { computeTax } from "../../assets/js/tax/compute.js";

const load = (ty) => JSON.parse(readFileSync(new URL(`../../rules/ty-${ty}.json`, import.meta.url), "utf8"));
const RULES = load("2026-27");
const RULES_25 = load("2025-26");
const clone = (value) => JSON.parse(JSON.stringify(value));

test("salary-only: standard deduction per regime, new rebated to nil, old taxed, new recommended", () => {
  const r = computeTax({ salaryIncome: 127500000 }, RULES);
  assert.equal(r.taxYear, "2026-27");
  assert.equal(r.rulesVersion, "ty-2026-27@1");
  assert.deepEqual(r.regimes.new, {
    totalIncome: 120000000,
    standardDeduction: 7500000,
    slabIncome: 120000000,
    deductions: 0,
    deductionsIgnored: [],
    slabTax: 6000000,
    specialTax: 0,
    rebate: 6000000,
    surcharge: 0,
    cess: 0,
    totalLiability: 0,
    effectiveRatePct: 0,
    advanceTaxBase: 0,
    net: 0
  });
  assert.deepEqual(r.regimes.old, {
    totalIncome: 122500000,
    standardDeduction: 5000000,
    slabIncome: 122500000,
    deductions: 0,
    deductionsIgnored: [],
    slabTax: 18000000,
    specialTax: 0,
    rebate: 0,
    surcharge: 0,
    cess: 720000,
    totalLiability: 18720000,
    effectiveRatePct: 15.28,
    advanceTaxBase: 18720000,
    net: 18720000
  });
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 18720000);
});

test("G-04: gross salary + equity STCG -> rebate never offsets special-rate tax", () => {
  const r = computeTax({ salaryIncome: 97500000, stcgEquity: 10000000 }, RULES);
  assert.equal(r.regimes.new.totalIncome, 100000000);
  assert.equal(r.regimes.new.standardDeduction, 7500000);
  assert.equal(r.regimes.new.slabIncome, 90000000);
  assert.equal(r.regimes.new.slabTax, 3000000);
  assert.equal(r.regimes.new.specialTax, 2000000);
  assert.equal(r.regimes.new.rebate, 3000000);
  assert.equal(r.regimes.new.surcharge, 0);
  assert.equal(r.regimes.new.cess, 80000);
  assert.equal(r.regimes.new.totalLiability, 2080000);
  assert.equal(r.regimes.new.effectiveRatePct, 2.08);

  assert.equal(r.regimes.old.standardDeduction, 5000000);
  assert.equal(r.regimes.old.slabIncome, 92500000);
  assert.equal(r.regimes.old.totalIncome, 102500000);
  assert.equal(r.regimes.old.slabTax, 9750000);
  assert.equal(r.regimes.old.rebate, 0);
  assert.equal(r.regimes.old.cess, 470000);
  assert.equal(r.regimes.old.totalLiability, 12220000);
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 10140000);
  assert.equal(r.capitalGains.tax, 2000000);
});

test("G-13: exempt LTCG 1,25,000 + slab income 8,00,000 -> total income includes LTCG before exemption", () => {
  const r = computeTax({ salaryIncome: 87500000, ltcgEquity: 12500000 }, RULES);
  assert.equal(r.capitalGains.exemptionUsed, 12500000);
  assert.equal(r.capitalGains.taxableLtcg, 0);
  assert.equal(r.capitalGains.tax, 0);

  // Total income is 8,00,000 + 1,25,000 = 9,25,000 (exemption only zeroes the tax base).
  assert.equal(r.regimes.new.totalIncome, 92500000);
  assert.equal(r.regimes.new.standardDeduction, 7500000);
  assert.equal(r.regimes.new.slabIncome, 80000000);
  assert.equal(r.regimes.new.slabTax, 2000000);
  assert.equal(r.regimes.new.rebate, 2000000);
  assert.equal(r.regimes.new.totalLiability, 0);

  assert.equal(r.regimes.old.totalIncome, 95000000);
  assert.equal(r.regimes.old.standardDeduction, 5000000);
  assert.equal(r.regimes.old.slabIncome, 82500000);
  assert.equal(r.regimes.old.slabTax, 7750000);
  assert.equal(r.regimes.old.rebate, 0);
  assert.equal(r.regimes.old.cess, 310000);
  assert.equal(r.regimes.old.totalLiability, 8060000);
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 8060000);
});

test("exempt LTCG pushes total income over the 12L rebate threshold", () => {
  // Without LTCG: total income 12,00,000 -> rebate wipes the 60,000 slab tax.
  const base = computeTax({ salaryIncome: 127500000 }, RULES).regimes.new;
  assert.equal(base.totalIncome, 120000000);
  assert.equal(base.rebate, 6000000);
  assert.equal(base.totalLiability, 0);

  // Exempt LTCG 10,000 -> total income 12,10,000; marginal relief caps tax at 10,000 + cess.
  const partial = computeTax({ salaryIncome: 127500000, ltcgEquity: 1000000 }, RULES).regimes.new;
  assert.equal(partial.totalIncome, 121000000);
  assert.equal(partial.slabTax, 6000000);
  assert.equal(partial.specialTax, 0);
  assert.equal(partial.rebate, 5000000);
  assert.equal(partial.cess, 40000);
  assert.equal(partial.totalLiability, 1040000);

  // Exempt LTCG 1,25,000 -> total income 13,25,000, excess 1,25,000 > slab tax 60,000 -> no rebate.
  const full = computeTax({ salaryIncome: 127500000, ltcgEquity: 12500000 }, RULES).regimes.new;
  assert.equal(full.totalIncome, 132500000);
  assert.equal(full.slabTax, 6000000);
  assert.equal(full.specialTax, 0);
  assert.equal(full.rebate, 0);
  assert.equal(full.cess, 240000);
  assert.equal(full.totalLiability, 6240000);
});

test("STCG-only income: both regimes 20% + cess, tie recommends new", () => {
  const r = computeTax({ stcgEquity: 5000000 }, RULES);
  for (const regime of ["new", "old"]) {
    assert.deepEqual(r.regimes[regime], {
      totalIncome: 5000000,
      standardDeduction: 0,
      slabIncome: 0,
      deductions: 0,
      deductionsIgnored: [],
      slabTax: 0,
      specialTax: 1000000,
      rebate: 0,
      surcharge: 0,
      cess: 40000,
      totalLiability: 1040000,
      effectiveRatePct: 20.8,
      advanceTaxBase: 1040000,
      net: 1040000
    });
  }
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 0);
});

test("equity LTCG 3,00,000: total income before exemption, 12.5% above exemption + cess", () => {
  const r = computeTax({ ltcgEquity: 30000000 }, RULES);
  for (const regime of ["new", "old"]) {
    assert.equal(r.regimes[regime].totalIncome, 30000000);
    assert.equal(r.regimes[regime].slabIncome, 0);
    assert.equal(r.regimes[regime].specialTax, 2187500);
    assert.equal(r.regimes[regime].cess, 87500);
    assert.equal(r.regimes[regime].totalLiability, 2275000);
    assert.equal(r.regimes[regime].effectiveRatePct, 7.58);
  }
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 0);
});

test("deductions apply in the old regime only, capped by rules; uncapped keys reported", () => {
  const r = computeTax(
    {
      salaryIncome: 105000000,
      deductions: {
        "80C": 20000000, // cap 1,50,000
        "80CCD1B": 5000000, // cap 50,000
        "80D": 7000000, // cap 50,000
        "80TTA": 2000000, // cap 10,000
        "24b": 25000000, // maps to 24bSelfOccupied, cap 2,00,000
        "80XYZ": 9000000 // unknown cap -> ignored/reported
      }
    },
    RULES
  );
  assert.equal(r.regimes.new.deductions, 0);
  assert.deepEqual(r.regimes.new.deductionsIgnored, []);
  assert.equal(r.regimes.new.standardDeduction, 7500000);
  assert.equal(r.regimes.new.slabIncome, 97500000);
  assert.equal(r.regimes.new.totalIncome, 97500000);
  assert.equal(r.regimes.new.slabTax, 3750000);
  assert.equal(r.regimes.new.rebate, 3750000);
  assert.equal(r.regimes.new.totalLiability, 0);

  assert.equal(r.regimes.old.deductions, 46000000);
  assert.deepEqual(r.regimes.old.deductionsIgnored, [{ section: "80XYZ", claimed: 9000000 }]);
  assert.equal(r.regimes.old.standardDeduction, 5000000);
  assert.equal(r.regimes.old.slabIncome, 54000000);
  assert.equal(r.regimes.old.totalIncome, 54000000);
  assert.equal(r.regimes.old.slabTax, 2050000);
  assert.equal(r.regimes.old.rebate, 0);
  assert.equal(r.regimes.old.cess, 82000);
  assert.equal(r.regimes.old.totalLiability, 2132000);
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 2132000);

  const underCap = computeTax(
    { salaryIncome: 105000000, deductions: { "80C": 5000000 } },
    RULES
  );
  assert.equal(underCap.regimes.old.deductions, 5000000);
  assert.equal(underCap.regimes.new.deductions, 0);
});

test("24b and 24bSelfOccupied are grouped and capped once at 2,00,000; 80G/80E are reported as ignored", () => {
  const r = computeTax(
    {
      salaryIncome: 100000000,
      deductions: {
        "24b": 15000000,
        "24bSelfOccupied": 10000000,
        "80G": 3000000,
        "80E": 4000000
      }
    },
    RULES
  );
  // Combined 2,50,000 claim against a single 2,00,000 cap (not 3,50,000 or two caps).
  assert.equal(r.regimes.old.deductions, 20000000);
  assert.deepEqual(r.regimes.old.deductionsIgnored, [
    { section: "80G", claimed: 3000000 },
    { section: "80E", claimed: 4000000 }
  ]);
  assert.equal(r.regimes.old.standardDeduction, 5000000);
  assert.equal(r.regimes.old.slabIncome, 75000000);
  assert.equal(r.regimes.old.totalIncome, 75000000);
  assert.equal(r.regimes.old.slabTax, 6250000);
  assert.equal(r.regimes.old.rebate, 0);
  assert.equal(r.regimes.old.cess, 250000);
  assert.equal(r.regimes.old.totalLiability, 6500000);

  assert.equal(r.regimes.new.deductions, 0);
  assert.deepEqual(r.regimes.new.deductionsIgnored, []);
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 6500000);

  // Under the cap the same canonical key sums both aliases.
  const under = computeTax(
    { salaryIncome: 100000000, deductions: { "24b": 10000000, "24bSelfOccupied": 5000000 } },
    RULES
  );
  assert.equal(under.regimes.old.deductions, 15000000);
  assert.deepEqual(under.regimes.old.deductionsIgnored, []);
});

test("deductions cannot push slab income below zero", () => {
  const r = computeTax(
    { salaryIncome: 10000000, deductions: { "80C": 15000000 } },
    RULES
  );
  assert.equal(r.regimes.old.deductions, 15000000); // allowed by the 80C cap; not limited to income
  assert.equal(r.regimes.old.slabIncome, 0);
  assert.equal(r.regimes.old.slabTax, 0);
  assert.equal(r.regimes.old.totalLiability, 0);

  assert.equal(r.regimes.new.standardDeduction, 7500000);
  assert.equal(r.regimes.new.slabIncome, 2500000);
  assert.equal(r.regimes.new.totalLiability, 0);
});

test("taxes paid: payable, refund, totals and advance-tax base after TDS/TCS", () => {
  const payable = computeTax(
    {
      salaryIncome: 157500000, // new slab income 150000000 after 75,000 standard deduction
      taxesPaid: { tds: 8000000, tcs: 500000, advance: 2000000, selfAssessment: 100000 }
    },
    RULES
  );
  assert.equal(payable.regimes.new.totalLiability, 10920000);
  assert.equal(payable.regimes.new.advanceTaxBase, 2420000); // 10,920,000 - 80,000 - 5,000... in paise
  assert.equal(payable.regimes.old.totalLiability, 28080000);
  assert.equal(payable.regimes.old.advanceTaxBase, 19580000);
  assert.deepEqual(payable.taxesPaid, {
    tds: 8000000,
    tcs: 500000,
    advance: 2000000,
    selfAssessment: 100000,
    total: 10600000
  });
  assert.equal(payable.regimes.new.net, 320000);
  assert.equal(payable.regimes.old.net, 17480000);
  assert.equal(payable.recommended, "new");
  assert.equal(payable.saving, 17160000);

  const refund = computeTax({ salaryIncome: 157500000, taxesPaid: { tds: 12000000 } }, RULES);
  assert.equal(refund.taxesPaid.total, 12000000);
  assert.equal(refund.regimes.new.net, -1080000);
  assert.equal(refund.regimes.new.advanceTaxBase, 0); // TDS exceeds liability
  assert.equal(refund.regimes.old.net, 16080000);
  assert.equal(refund.regimes.old.advanceTaxBase, 16080000);

  assert.equal(computeTax({}, RULES).taxesPaid.total, 0);
});

test("zero income: every value is zero, tie recommends new", () => {
  const r = computeTax({}, RULES);
  for (const regime of ["new", "old"]) {
    assert.deepEqual(r.regimes[regime], {
      totalIncome: 0,
      standardDeduction: 0,
      slabIncome: 0,
      deductions: 0,
      deductionsIgnored: [],
      slabTax: 0,
      specialTax: 0,
      rebate: 0,
      surcharge: 0,
      cess: 0,
      totalLiability: 0,
      effectiveRatePct: 0,
      advanceTaxBase: 0,
      net: 0
    });
  }
  assert.equal(r.capitalGains.tax, 0);
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 0);
  assert.equal(r.taxesPaid.total, 0);
});

test("result, regimes, capital gains, deductionsIgnored and trace are frozen", () => {
  const r = computeTax({ salaryIncome: 127500000 }, RULES);
  assert.ok(Object.isFrozen(r));
  assert.ok(Object.isFrozen(r.regimes));
  assert.ok(Object.isFrozen(r.regimes.new));
  assert.ok(Object.isFrozen(r.regimes.new.deductionsIgnored));
  assert.ok(Object.isFrozen(r.capitalGains));
  assert.ok(Object.isFrozen(r.capitalGains.carriedForward));
  assert.ok(Object.isFrozen(r.trace));
  assert.ok(Object.isFrozen(r.trace[0]));
  assert.ok(r.trace.length > 0);
  for (const node of r.trace) {
    assert.equal(typeof node.id, "string");
    assert.equal(typeof node.label, "string");
    assert.ok(Number.isSafeInteger(node.value), node.id + " trace value is integer paise");
  }

  const ignored = computeTax(
    { salaryIncome: 100000000, deductions: { "80G": 3000000 } },
    RULES
  );
  assert.ok(Object.isFrozen(ignored.regimes.old.deductionsIgnored));
  assert.ok(Object.isFrozen(ignored.regimes.old.deductionsIgnored[0]));
});

test("negative salary clamps to zero and gets no standard deduction", () => {
  const r = computeTax({ salaryIncome: -5000000 }, RULES);
  for (const regime of ["new", "old"]) {
    assert.equal(r.regimes[regime].totalIncome, 0);
    assert.equal(r.regimes[regime].standardDeduction, 0);
    assert.equal(r.regimes[regime].slabIncome, 0);
    assert.equal(r.regimes[regime].totalLiability, 0);
  }
  assert.equal(r.capitalGains.tax, 0);
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 0);
});

test("house-property loss is accepted as given after the standard deduction (caller caps inter-head)", () => {
  // Gross salary 10,00,000; new: -75,000 std ded -3,00,000 HP = 6,25,000;
  // old: -50,000 std ded -3,00,000 HP = 6,50,000.
  const r = computeTax({ salaryIncome: 100000000, housePropertyIncome: -30000000 }, RULES);
  assert.equal(r.regimes.new.standardDeduction, 7500000);
  assert.equal(r.regimes.new.slabIncome, 62500000);
  assert.equal(r.regimes.new.totalIncome, 62500000);
  assert.equal(r.regimes.new.slabTax, 1125000);
  assert.equal(r.regimes.new.rebate, 1125000);
  assert.equal(r.regimes.new.totalLiability, 0);

  assert.equal(r.regimes.old.standardDeduction, 5000000);
  assert.equal(r.regimes.old.slabIncome, 65000000);
  assert.equal(r.regimes.old.totalIncome, 65000000);
  assert.equal(r.regimes.old.slabTax, 4250000);
  assert.equal(r.regimes.old.rebate, 0);
  assert.equal(r.regimes.old.cess, 170000);
  assert.equal(r.regimes.old.totalLiability, 4420000);
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 4420000);
});

test("capital gains set-off flows through compute and losses carry forward", () => {
  const r = computeTax({ stcgEquity: 8000000, ltcl: 5000000 }, RULES);
  assert.equal(r.capitalGains.taxableStcg, 8000000);
  assert.equal(r.capitalGains.taxableLtcg, 0);
  assert.deepEqual(r.capitalGains.carriedForward, { stcl: 0, ltcl: 5000000 });
  for (const regime of ["new", "old"]) {
    assert.equal(r.regimes[regime].totalIncome, 8000000);
    assert.equal(r.regimes[regime].standardDeduction, 0);
    assert.equal(r.regimes[regime].specialTax, 1600000);
    assert.equal(r.regimes[regime].cess, 64000);
    assert.equal(r.regimes[regime].totalLiability, 1664000);
    assert.equal(r.regimes[regime].advanceTaxBase, 1664000);
  }
  assert.equal(r.recommended, "new");
  assert.equal(r.saving, 0);
});

test("surcharge boundary at 50,00,000 total income: exact threshold vs one rupee above", () => {
  // New regime total income 50,00,000 needs gross salary 50,75,000 (75,000 std ded).
  const atNew = computeTax({ salaryIncome: 507500000 }, RULES);
  assert.equal(atNew.regimes.new.totalIncome, 500000000);
  assert.equal(atNew.regimes.new.standardDeduction, 7500000);
  assert.equal(atNew.regimes.new.slabTax, 108000000);
  assert.equal(atNew.regimes.new.surcharge, 0);
  assert.equal(atNew.regimes.new.cess, 4320000);
  assert.equal(atNew.regimes.new.totalLiability, 112320000);
  assert.equal(atNew.regimes.new.effectiveRatePct, 22.46);

  const aboveNew = computeTax({ salaryIncome: 507500100 }, RULES);
  assert.equal(aboveNew.regimes.new.totalIncome, 500000100);
  assert.equal(aboveNew.regimes.new.slabTax, 108000030);
  assert.equal(aboveNew.regimes.new.surcharge, 70); // marginal relief caps tax+surcharge
  assert.equal(aboveNew.regimes.new.cess, 4320004);
  assert.equal(aboveNew.regimes.new.totalLiability, 112320104);

  // Old regime total income 50,00,000 needs gross salary 50,50,000 (50,000 std ded).
  const atOld = computeTax({ salaryIncome: 505000000 }, RULES);
  assert.equal(atOld.regimes.old.totalIncome, 500000000);
  assert.equal(atOld.regimes.old.standardDeduction, 5000000);
  assert.equal(atOld.regimes.old.slabTax, 131250000);
  assert.equal(atOld.regimes.old.surcharge, 0);
  assert.equal(atOld.regimes.old.cess, 5250000);
  assert.equal(atOld.regimes.old.totalLiability, 136500000);

  const aboveOld = computeTax({ salaryIncome: 505000100 }, RULES);
  assert.equal(aboveOld.regimes.old.totalIncome, 500000100);
  assert.equal(aboveOld.regimes.old.slabTax, 131250030);
  assert.equal(aboveOld.regimes.old.surcharge, 70);
  assert.equal(aboveOld.regimes.old.cess, 5250004);
  assert.equal(aboveOld.regimes.old.totalLiability, 136500104);
});

test("both rules years produce the same computation for the same input", () => {
  const input = {
    salaryIncome: 150000000,
    stcgEquity: 4000000,
    ltcgEquity: 20000000,
    deductions: { "80C": 15000000, "80D": 5000000 },
    taxesPaid: { tds: 9000000 }
  };
  const a = computeTax(input, RULES_25);
  const b = computeTax(input, RULES);
  assert.equal(a.taxYear, "2025-26");
  assert.equal(b.taxYear, "2026-27");
  assert.notEqual(a.rulesVersion, b.rulesVersion);
  assert.deepEqual(a.regimes, b.regimes);
  assert.deepEqual(a.capitalGains, b.capitalGains);
  assert.deepEqual(a.taxesPaid, b.taxesPaid);
  assert.deepEqual(a.trace, b.trace);
  assert.equal(a.recommended, b.recommended);
  assert.equal(a.saving, b.saving);
});

test("standard deduction is capped at salary and follows rules.standardDeduction", () => {
  // Salary below the standard deduction: deduction is capped at salary.
  const low = computeTax({ salaryIncome: 5000000 }, RULES);
  assert.equal(low.regimes.new.standardDeduction, 5000000);
  assert.equal(low.regimes.new.slabIncome, 0);
  assert.equal(low.regimes.old.standardDeduction, 5000000);
  assert.equal(low.regimes.old.slabIncome, 0);

  const lower = computeTax({ salaryIncome: 1000000 }, RULES);
  assert.equal(lower.regimes.new.standardDeduction, 1000000);
  assert.equal(lower.regimes.old.standardDeduction, 1000000);

  // capAtSalary false uses the full rule value (salary contribution still floors at 0).
  const noCap = clone(RULES);
  noCap.standardDeduction.capAtSalary = false;
  const uncapped = computeTax({ salaryIncome: 1000000 }, noCap);
  assert.equal(uncapped.regimes.new.standardDeduction, 7500000);
  assert.equal(uncapped.regimes.old.standardDeduction, 5000000);
  assert.equal(uncapped.regimes.new.slabIncome, 0);
  assert.equal(uncapped.regimes.new.totalIncome, 0);

  // Rule value change flows through.
  const custom = clone(RULES);
  custom.standardDeduction.new = 10000000;
  const changed = computeTax({ salaryIncome: 127500000 }, custom).regimes.new;
  assert.equal(changed.standardDeduction, 10000000);
  assert.equal(changed.slabIncome, 117500000);
  assert.equal(changed.totalIncome, 117500000);
});

test("non-resident senior is forced to lt60 slabs with no rebate; resident senior keeps 80+ slabs", () => {
  const nr = computeTax(
    { salaryIncome: 55000000, ageBand: "80plus", residentialStatus: "nonResident" },
    RULES
  ).regimes.old;
  assert.equal(nr.totalIncome, 50000000);
  assert.equal(nr.slabTax, 1250000); // lt60: 2.5L nil + 2.5L @ 5%
  assert.equal(nr.rebate, 0);
  assert.equal(nr.totalLiability, 1300000);

  const resident = computeTax({ salaryIncome: 55000000, ageBand: "80plus" }, RULES).regimes.old;
  assert.equal(resident.slabTax, 0);
  assert.equal(resident.rebate, 0);
  assert.equal(resident.totalLiability, 0);
});

test("residential status normalizes unknown values to non-resident; unknown age band to lt60", () => {
  for (const status of [undefined, null, "resident"]) {
    const n = computeTax({ salaryIncome: 127500000, residentialStatus: status }, RULES).regimes.new;
    assert.equal(n.rebate, 6000000, String(status));
    assert.equal(n.totalLiability, 0, String(status));
  }
  for (const status of ["nonResident", "NR", "anything", ""]) {
    const n = computeTax({ salaryIncome: 127500000, residentialStatus: status }, RULES).regimes.new;
    assert.equal(n.rebate, 0, status);
    assert.equal(n.cess, 240000, status);
    assert.equal(n.totalLiability, 6240000, status);
  }

  const unknownBand = computeTax({ salaryIncome: 55000000, ageBand: "unknown" }, RULES).regimes.old;
  assert.equal(unknownBand.slabTax, 1250000);
});

test("input is not mutated and non-integer values are treated as zero", () => {
  const input = {
    salaryIncome: 150000000,
    stcgEquity: 1.5,
    deductions: { "80C": 15000000 },
    taxesPaid: { tds: "100" }
  };
  const snapshot = JSON.stringify(input);
  const r = computeTax(input, RULES);
  assert.equal(JSON.stringify(input), snapshot);
  assert.equal(r.capitalGains.tax, 0);
  assert.equal(r.taxesPaid.total, 0);
  assert.equal(r.regimes.old.deductions, 15000000);
  assert.equal(r.regimes.old.standardDeduction, 5000000);
  assert.equal(r.regimes.new.standardDeduction, 7500000);
  assert.equal(r.regimes.new.slabIncome, 142500000);
});
