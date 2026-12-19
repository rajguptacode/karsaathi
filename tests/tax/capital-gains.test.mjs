import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { capitalGainsTax } from "../../assets/js/tax/capital-gains.js";

const RULES = JSON.parse(readFileSync(new URL("../../rules/ty-2026-27.json", import.meta.url), "utf8"));

test("G-10: equity STCG 50,000 -> 20% tax", () => {
  const r = capitalGainsTax({ stcgEquity: 5000000 }, RULES);
  assert.equal(r.netStcg, 5000000);
  assert.equal(r.taxableStcg, 5000000);
  assert.equal(r.taxableLtcg, 0);
  assert.equal(r.tax, 1000000); // 10,000
  assert.deepEqual(r.carriedForward, { stcl: 0, ltcl: 0 });
});

test("G-11: equity LTCG 1,25,000 is fully exempt", () => {
  const r = capitalGainsTax({ ltcgEquity: 12500000 }, RULES);
  assert.equal(r.netLtcgEquity, 12500000);
  assert.equal(r.exemptionUsed, 12500000);
  assert.equal(r.taxableLtcg, 0);
  assert.equal(r.tax, 0);
});

test("G-12: equity LTCG 3,00,000 -> 12.5% above the exemption", () => {
  const r = capitalGainsTax({ ltcgEquity: 30000000 }, RULES);
  assert.equal(r.netLtcgEquity, 30000000);
  assert.equal(r.exemptionUsed, 12500000);
  assert.equal(r.taxableLtcg, 17500000);
  assert.equal(r.tax, 2187500); // 21,875
});

test("G-13: equity LTCG 1,25,000 uses the exemption fully", () => {
  const r = capitalGainsTax({ ltcgEquity: 12500000 }, RULES);
  assert.equal(r.exemptionUsed, 12500000);
  assert.equal(r.taxableLtcg, 0);
  assert.equal(r.tax, 0);
});

test("G-14: other-asset LTCG 2,00,000 gets no equity exemption", () => {
  const r = capitalGainsTax({ ltcgOther: 20000000 }, RULES);
  assert.equal(r.netLtcgOther, 20000000);
  assert.equal(r.exemptionUsed, 0);
  assert.equal(r.taxableLtcg, 20000000);
  assert.equal(r.tax, 2500000); // 25,000 at 12.5%
});

test("G-15: STCL 50,000 sets off STCG 80,000", () => {
  const r = capitalGainsTax({ stcgEquity: 8000000, stcl: 5000000 }, RULES);
  assert.equal(r.netStcg, 3000000);
  assert.equal(r.taxableStcg, 3000000);
  assert.equal(r.tax, 600000); // 6,000
  assert.deepEqual(r.carriedForward, { stcl: 0, ltcl: 0 });
});

test("G-16: STCL 50,000 sets off LTCG 2,00,000 before the exemption", () => {
  const r = capitalGainsTax({ ltcgEquity: 20000000, stcl: 5000000 }, RULES);
  assert.equal(r.netLtcgEquity, 15000000);
  assert.equal(r.exemptionUsed, 12500000);
  assert.equal(r.taxableLtcg, 2500000);
  assert.equal(r.tax, 312500); // 3,125 at 12.5%
  assert.deepEqual(r.carriedForward, { stcl: 0, ltcl: 0 });
});

test("G-17: LTCL cannot set off STCG; STCG is taxed and LTCL carried forward", () => {
  const r = capitalGainsTax({ stcgEquity: 8000000, ltcl: 5000000 }, RULES);
  assert.equal(r.netStcg, 8000000);
  assert.equal(r.netLtcgEquity, 0);
  assert.equal(r.netLtcgOther, 0);
  assert.equal(r.tax, 1600000); // 16,000 at 20%
  assert.deepEqual(r.carriedForward, { stcl: 0, ltcl: 5000000 });
});

test("G-18: brought-forward STCL reduces equity LTCG before exemption", () => {
  // Reference vector G-18: LTCG 1,00,000 against a brought-forward STCL of 40,000.
  // Set-off leaves 60,000 of LTCG, fully covered by the 1,25,000 exemption -> nil.
  const r = capitalGainsTax({ ltcgEquity: 10000000, stcl: 4000000 }, RULES);
  assert.equal(r.netLtcgEquity, 6000000);
  assert.equal(r.exemptionUsed, 6000000);
  assert.equal(r.taxableLtcg, 0);
  assert.equal(r.tax, 0);
  assert.deepEqual(r.carriedForward, { stcl: 0, ltcl: 0 });
});

test("reviewer vector: STCL sets off other LTCG before equity LTCG, preserving the equity exemption", () => {
  const r = capitalGainsTax(
    { ltcgEquity: 20000000, ltcgOther: 20000000, stcl: 20000000 },
    RULES
  );
  assert.equal(r.netStcg, 0);
  assert.equal(r.netLtcgEquity, 20000000);
  assert.equal(r.netLtcgOther, 0);
  assert.equal(r.exemptionUsed, 12500000);
  assert.equal(r.taxableLtcg, 7500000);
  assert.equal(r.tax, 937500); // 9,375 at 12.5%
  assert.deepEqual(r.carriedForward, { stcl: 0, ltcl: 0 });
});

test("STCL spills from STCG to other LTCG before equity LTCG", () => {
  const r = capitalGainsTax(
    { stcgEquity: 2000000, ltcgEquity: 10000000, ltcgOther: 5000000, stcl: 5000000 },
    RULES
  );
  assert.equal(r.netStcg, 0); // 20,000 STCG fully set off; 30,000 STCL left
  assert.equal(r.netLtcgOther, 2000000); // 30,000 STCL against 50,000 other LTCG
  assert.equal(r.netLtcgEquity, 10000000); // equity LTCG untouched
  assert.equal(r.exemptionUsed, 10000000);
  assert.equal(r.taxableLtcg, 2000000);
  assert.equal(r.tax, 250000); // 2,500 on other LTCG
  assert.deepEqual(r.carriedForward, { stcl: 0, ltcl: 0 });
});

test("LTCL sets off other LTCG before equity LTCG and excess is carried forward", () => {
  const r = capitalGainsTax(
    { ltcgEquity: 30000000, ltcgOther: 10000000, ltcl: 15000000 },
    RULES
  );
  assert.equal(r.netLtcgOther, 0); // 10,000 LTCL against other LTCG
  assert.equal(r.netLtcgEquity, 25000000); // remaining 5,000 against equity LTCG
  assert.equal(r.exemptionUsed, 12500000);
  assert.equal(r.taxableLtcg, 12500000);
  assert.equal(r.tax, 1562500); // 15,625 at 12.5%
  assert.deepEqual(r.carriedForward, { stcl: 0, ltcl: 0 });

  const excess = capitalGainsTax({ ltcgEquity: 2000000, ltcl: 5000000 }, RULES);
  assert.equal(excess.netLtcgEquity, 0);
  assert.equal(excess.tax, 0);
  assert.deepEqual(excess.carriedForward, { stcl: 0, ltcl: 3000000 });
});

test("LTCL is applied before STCL against other LTCG, then both against equity LTCG", () => {
  // LTCL 80,000 + STCL 50,000 vs other LTCG 1,00,000 + equity LTCG 1,00,000.
  const r = capitalGainsTax(
    { ltcgEquity: 10000000, ltcgOther: 10000000, ltcl: 8000000, stcl: 5000000 },
    RULES
  );
  assert.equal(r.netLtcgOther, 0); // LTCL 80,000 then STCL 20,000 exhaust other LTCG
  assert.equal(r.netLtcgEquity, 7000000); // remaining STCL 30,000 against equity LTCG
  assert.equal(r.exemptionUsed, 7000000);
  assert.equal(r.taxableLtcg, 0);
  assert.equal(r.tax, 0);
  assert.deepEqual(r.carriedForward, { stcl: 0, ltcl: 0 });
});

test("STCL is carried forward after LTCL absorbs other LTCG and equity LTCG", () => {
  // Equity LTCG 30,000, other LTCG 20,000; LTCL 40,000, STCL 50,000.
  // LTCL takes other 20,000 then 20,000 of equity; STCL takes the remaining 10,000 of equity.
  const r = capitalGainsTax(
    { ltcgEquity: 3000000, ltcgOther: 2000000, ltcl: 4000000, stcl: 5000000 },
    RULES
  );
  assert.equal(r.netLtcgOther, 0);
  assert.equal(r.netLtcgEquity, 0);
  assert.equal(r.tax, 0);
  assert.deepEqual(r.carriedForward, { stcl: 4000000, ltcl: 0 });
});

test("losses larger than every gain are carried forward and taxable values never go negative", () => {
  const r = capitalGainsTax(
    { stcgEquity: 1000000, ltcgEquity: 2000000, ltcgOther: 3000000, stcl: 10000000 },
    RULES
  );
  assert.equal(r.netStcg, 0);
  assert.equal(r.netLtcgEquity, 0);
  assert.equal(r.netLtcgOther, 0);
  assert.equal(r.taxableStcg, 0);
  assert.equal(r.taxableLtcg, 0);
  assert.equal(r.tax, 0);
  assert.deepEqual(r.carriedForward, { stcl: 4000000, ltcl: 0 });
});

test("missing, zero or negative inputs are treated as zero", () => {
  const r = capitalGainsTax(
    { stcgEquity: -5000, ltcgEquity: -1, ltcgOther: 0, stcl: -10, ltcl: undefined },
    RULES
  );
  assert.deepEqual(r, {
    netStcg: 0,
    netLtcgEquity: 0,
    netLtcgOther: 0,
    exemptionUsed: 0,
    taxableStcg: 0,
    taxableLtcg: 0,
    tax: 0,
    carriedForward: { stcl: 0, ltcl: 0 }
  });
  assert.equal(capitalGainsTax({}, RULES).tax, 0);
});

test("special-rate tax aggregates slices and rounds once", () => {
  // 4 paise above the exemption at 12.5% = 0.5 paise -> 1.
  assert.equal(capitalGainsTax({ ltcgEquity: 12500004 }, RULES).tax, 1);
  // 3 paise * 12.5% = 0.375 -> 0.
  assert.equal(capitalGainsTax({ ltcgEquity: 12500003 }, RULES).tax, 0);
  // STCG 3 paise * 20% = 0.6 -> 1.
  assert.equal(capitalGainsTax({ stcgEquity: 3 }, RULES).tax, 1);
});
