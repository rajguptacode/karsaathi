import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { advanceSchedule } from "../../assets/js/tax/advance-tax.js";
import { computeTax } from "../../assets/js/tax/compute.js";

const load = (ty) => JSON.parse(readFileSync(new URL(`../../rules/ty-${ty}.json`, import.meta.url), "utf8"));
const RULES = load("2026-27");
const RULES_25 = load("2025-26");

test("G-35: liability 1,00,000 with 20,000 paid -> four cumulative instalments on rules dates", () => {
  const rows = advanceSchedule({ totalLiability: 10000000, paid: 2000000 }, RULES);
  assert.deepEqual(rows, [
    { due: "2026-06-15", cumPct: 15, amount: 1500000, paid: 1500000, balance: 0 },
    { due: "2026-09-15", cumPct: 45, amount: 4500000, paid: 2000000, balance: 2500000 },
    { due: "2026-12-15", cumPct: 75, amount: 7500000, paid: 2000000, balance: 5500000 },
    { due: "2027-03-15", cumPct: 100, amount: 10000000, paid: 2000000, balance: 8000000 }
  ]);
});

test("G-36: liability 9,999 is below the 10,000 threshold -> no schedule", () => {
  assert.deepEqual(advanceSchedule({ totalLiability: 999900 }, RULES), []);
  assert.deepEqual(advanceSchedule({ totalLiability: 0 }, RULES), []);
  assert.deepEqual(advanceSchedule({ totalLiability: -5000 }, RULES), []);
});

test("threshold is inclusive and comes from rules", () => {
  const rows = advanceSchedule({ totalLiability: 1000000 }, RULES);
  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.map((r) => r.amount),
    [150000, 450000, 750000, 1000000]
  );
  assert.deepEqual(
    rows.map((r) => r.balance),
    [150000, 450000, 750000, 1000000]
  );
  const higher = { ...RULES, advanceTax: { ...RULES.advanceTax, threshold: 2000000 } };
  assert.deepEqual(advanceSchedule({ totalLiability: 1000000 }, higher), []);
});

test("paid as challans is allocated cumulatively by due date; later dates are ignored", () => {
  const rows = advanceSchedule(
    {
      totalLiability: 10000000,
      paid: [
        { date: "2026-06-15", amount: 1000000 },
        { date: "2026-09-15", amount: 500000 },
        { date: "2027-03-15", amount: 2500000 },
        { date: "2027-03-16", amount: 9999999 },
        { amount: 5000000 },
        null
      ]
    },
    RULES
  );
  assert.deepEqual(
    rows.map((r) => r.paid),
    [1000000, 1500000, 1500000, 4000000]
  );
  assert.deepEqual(
    rows.map((r) => r.balance),
    [500000, 3000000, 6000000, 6000000]
  );
});

test("challans paid ahead of an instalment show a negative balance", () => {
  const rows = advanceSchedule(
    { totalLiability: 10000000, paid: [{ date: "2026-06-15", amount: 5000000 }] },
    RULES
  );
  assert.deepEqual(
    rows.map((r) => [r.amount, r.paid, r.balance]),
    [
      [1500000, 5000000, -3500000],
      [4500000, 5000000, -500000],
      [7500000, 5000000, 2500000],
      [10000000, 5000000, 5000000]
    ]
  );
});

test("a total paid above the liability caps at each instalment's cumulative amount", () => {
  const rows = advanceSchedule({ totalLiability: 10000000, paid: 12000000 }, RULES);
  assert.deepEqual(
    rows.map((r) => [r.paid, r.balance]),
    [
      [1500000, 0],
      [4500000, 0],
      [7500000, 0],
      [10000000, 0]
    ]
  );
  assert.deepEqual(
    advanceSchedule({ totalLiability: 10000000, paid: [] }, RULES).map((r) => r.paid),
    [0, 0, 0, 0]
  );
});

test("instalment amounts round once per date", () => {
  const rows = advanceSchedule({ totalLiability: 1000001 }, RULES);
  assert.deepEqual(
    rows.map((r) => r.amount),
    [150000, 450000, 750001, 1000001]
  );
});

test("dates come from the selected year's rules", () => {
  assert.deepEqual(
    advanceSchedule({ totalLiability: 10000000 }, RULES_25).map((r) => r.due),
    ["2025-06-15", "2025-09-15", "2025-12-15", "2026-03-15"]
  );
  assert.deepEqual(
    advanceSchedule({ totalLiability: 10000000 }, RULES_25).map((r) => r.cumPct),
    [15, 45, 75, 100]
  );
});

test("TDS and TCS reduce the advance-tax base before threshold and instalments", () => {
  const withTds = advanceSchedule({ totalLiability: 10000000, tds: 2000000 }, RULES);
  assert.deepEqual(
    withTds.map((r) => r.amount),
    [1200000, 3600000, 6000000, 8000000]
  );

  const withBoth = advanceSchedule({ totalLiability: 10000000, tds: 1000000, tcs: 500000 }, RULES);
  assert.deepEqual(
    withBoth.map((r) => r.amount),
    [1275000, 3825000, 6375000, 8500000]
  );

  // Base 9,000 is below the threshold; base exactly 10,000 gets a schedule.
  assert.deepEqual(advanceSchedule({ totalLiability: 1500000, tds: 400000, tcs: 200000 }, RULES), []);
  const exact = advanceSchedule({ totalLiability: 1500000, tds: 500000 }, RULES);
  assert.deepEqual(
    exact.map((r) => r.amount),
    [150000, 450000, 750000, 1000000]
  );

  // Credits above the liability (or negative credits) are clamped.
  assert.deepEqual(advanceSchedule({ totalLiability: 500000, tds: 1000000 }, RULES), []);
  assert.deepEqual(
    advanceSchedule({ totalLiability: 10000000, tds: -5000000, tcs: -1000 }, RULES),
    advanceSchedule({ totalLiability: 10000000 }, RULES)
  );
});

test("TDS/TCS combine with amount-paid allocation and challans", () => {
  // Base 85,00,000 after 10,000 TDS + 5,000 TCS; 20,000 total paid.
  const rows = advanceSchedule({ totalLiability: 10000000, tds: 1000000, tcs: 500000, paid: 2000000 }, RULES);
  assert.deepEqual(
    rows.map((r) => [r.amount, r.paid, r.balance]),
    [
      [1275000, 1275000, 0],
      [3825000, 2000000, 1825000],
      [6375000, 2000000, 4375000],
      [8500000, 2000000, 6500000]
    ]
  );

  const challans = advanceSchedule(
    {
      totalLiability: 10000000,
      tds: 1000000,
      tcs: 500000,
      paid: [{ date: "2026-06-15", amount: 1275000 }]
    },
    RULES
  );
  assert.deepEqual(
    challans.map((r) => r.paid),
    [1275000, 1275000, 1275000, 1275000]
  );
});

test("computeTax advanceTaxBase feeds the schedule (TDS crosses the threshold)", () => {
  // New-regime liability 20,800; TDS 15,000 leaves 5,800 -> below 10,000.
  const below = computeTax(
    { salaryIncome: 97500000, stcgEquity: 10000000, taxesPaid: { tds: 1500000 } },
    RULES
  );
  assert.equal(below.regimes.new.totalLiability, 2080000);
  assert.equal(below.regimes.new.advanceTaxBase, 580000);
  assert.deepEqual(
    advanceSchedule(
      {
        totalLiability: below.regimes.new.totalLiability,
        tds: below.taxesPaid.tds,
        tcs: below.taxesPaid.tcs
      },
      RULES
    ),
    []
  );

  // TDS 5,000 leaves 15,800 -> schedule on 15,800.
  const above = computeTax(
    { salaryIncome: 97500000, stcgEquity: 10000000, taxesPaid: { tds: 500000 } },
    RULES
  );
  assert.equal(above.regimes.new.advanceTaxBase, 1580000);
  assert.equal(above.regimes.old.advanceTaxBase, 11720000); // 12,220,000 - 500,000
  const rows = advanceSchedule(
    {
      totalLiability: above.regimes.new.totalLiability,
      tds: above.taxesPaid.tds,
      tcs: above.taxesPaid.tcs
    },
    RULES
  );
  assert.deepEqual(
    rows.map((r) => r.amount),
    [237000, 711000, 1185000, 1580000]
  );
});
