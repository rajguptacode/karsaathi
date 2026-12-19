import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { slabsFor, slabTax } from "../../assets/js/tax/slabs.js";

const RULES = JSON.parse(readFileSync(new URL("../../rules/ty-2026-27.json", import.meta.url), "utf8"));

test("slabsFor returns the new ladder and old ladders by age band (fresh copies)", () => {
  assert.deepEqual(
    slabsFor("new", "lt60", RULES).map((s) => [s.upto, s.ratePct]),
    [
      [40000000, 0],
      [80000000, 5],
      [120000000, 10],
      [160000000, 15],
      [200000000, 20],
      [240000000, 25],
      [null, 30]
    ]
  );
  assert.deepEqual(
    slabsFor("old", "lt60", RULES).map((s) => [s.upto, s.ratePct]),
    [
      [25000000, 0],
      [50000000, 5],
      [100000000, 20],
      [null, 30]
    ]
  );
  assert.deepEqual(
    slabsFor("old", "60to79", RULES).map((s) => [s.upto, s.ratePct]),
    [
      [30000000, 0],
      [50000000, 5],
      [100000000, 20],
      [null, 30]
    ]
  );
  assert.deepEqual(
    slabsFor("old", "80plus", RULES).map((s) => [s.upto, s.ratePct]),
    [
      [50000000, 0],
      [100000000, 20],
      [null, 30]
    ]
  );
  assert.deepEqual(slabsFor("old", "unknown-band", RULES), slabsFor("old", "lt60", RULES));
  const copy = slabsFor("new", "lt60", RULES);
  copy[0].upto = 1;
  assert.equal(slabsFor("new", "lt60", RULES)[0].upto, 40000000, "rules slabs are not mutated");
});

test("new-regime slab tax at every boundary (integer paise)", () => {
  // 4L nil; then 5% to 8L, 10% to 12L, 15% to 16L, 20% to 20L, 25% to 24L, 30% above.
  assert.equal(slabTax(40000000, "new", "lt60", RULES), 0);
  assert.equal(slabTax(80000000, "new", "lt60", RULES), 2000000); // 4L * 5%
  assert.equal(slabTax(120000000, "new", "lt60", RULES), 6000000); // 20,000 + 40,000
  assert.equal(slabTax(160000000, "new", "lt60", RULES), 12000000);
  assert.equal(slabTax(200000000, "new", "lt60", RULES), 20000000);
  assert.equal(slabTax(240000000, "new", "lt60", RULES), 30000000);
  assert.equal(slabTax(500000000, "new", "lt60", RULES), 108000000); // 3,00,000 + 26L*30%
  assert.equal(slabTax(120000000, "new", "60to79", RULES), 6000000, "new regime ignores age band");
});

test("old-regime slab tax for each age band", () => {
  assert.equal(slabTax(25000000, "old", "lt60", RULES), 0);
  assert.equal(slabTax(50000000, "old", "lt60", RULES), 1250000);
  assert.equal(slabTax(100000000, "old", "lt60", RULES), 11250000);
  assert.equal(slabTax(150000000, "old", "lt60", RULES), 26250000);

  assert.deepEqual(
    slabsFor("old", "60to79", RULES).map((s) => [s.upto, s.ratePct]),
    [
      [30000000, 0],
      [50000000, 5],
      [100000000, 20],
      [null, 30]
    ]
  );
  assert.equal(slabTax(30000000, "old", "60to79", RULES), 0);
  assert.equal(slabTax(50000000, "old", "60to79", RULES), 1000000);
  assert.equal(slabTax(100000000, "old", "60to79", RULES), 11000000);

  assert.equal(slabTax(50000000, "old", "80plus", RULES), 0);
  assert.equal(slabTax(100000000, "old", "80plus", RULES), 10000000);
  assert.equal(slabTax(120000000, "old", "80plus", RULES), 16000000);
});

test("slab tax clamps zero/negative income and non-integers to nil", () => {
  assert.equal(slabTax(0, "new", "lt60", RULES), 0);
  assert.equal(slabTax(-50000000, "new", "lt60", RULES), 0);
  assert.equal(slabTax(1, "new", "lt60", RULES), 0);
  assert.equal(slabTax(undefined, "old", "lt60", RULES), 0);
});

test("slab tax aggregates slices and rounds once at the end", () => {
  // 10 paise above the nil slab at 5% = 0.5 paise, rounded once to 1 paise.
  assert.equal(slabTax(40000010, "new", "lt60", RULES), 1);
  // 9 paise at 5% = 0.45 paise, rounds to 0.
  assert.equal(slabTax(40000009, "new", "lt60", RULES), 0);
  // 25,000,000 paise at 5% = 1,250,000 and 13 paise at 20% = 2.6 -> 1,250,002.6 -> 1,250,003.
  assert.equal(slabTax(50000013, "old", "lt60", RULES), 1250003);
});
