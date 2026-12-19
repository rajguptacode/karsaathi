import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRules } from "../assets/js/rules.js";
import { TAX_YEARS } from "../assets/js/state.js";
import { YEAR_META } from "../assets/js/ui/format.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const YEARS = ["2025-26", "2026-27"];
const RULES = Object.fromEntries(
  YEARS.map((ty) => [ty, JSON.parse(readFileSync(path.join(ROOT, "rules", "ty-" + ty + ".json"), "utf8"))])
);

// Expected dates per docs/domain.md §1: AY 2026-27 (tax year 2025-26) due in 2026;
// Tax Year 2026-27 due in 2027.
const EXPECTED = {
  "2025-26": {
    act: "Income-tax Act, 1961",
    dueYear: 2026,
    advanceDates: ["2025-06-15", "2025-09-15", "2025-12-15", "2026-03-15"]
  },
  "2026-27": {
    act: "Income-tax Act, 2025",
    dueYear: 2027,
    advanceDates: ["2026-06-15", "2026-09-15", "2026-12-15", "2027-03-15"]
  }
};

const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isPaise = (v) => Number.isSafeInteger(v) && v >= 0;
const isPct = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
const isIsoDate = (s) => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

function schemaFingerprint(v) {
  if (Array.isArray(v)) {
    const variants = [...new Set(v.map((item) => schemaFingerprint(item)))].sort();
    return "[" + variants.join("|") + "]";
  }
  if (isPlain(v)) {
    return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + schemaFingerprint(v[k])).join(",") + "}";
  }
  return v === null ? "null" : typeof v;
}

function walk(value, at, visit) {
  visit(at, value);
  if (Array.isArray(value)) {
    value.forEach((item, i) => walk(item, at + "[" + i + "]", visit));
  } else if (isPlain(value)) {
    for (const [k, v] of Object.entries(value)) walk(v, at + "." + k, visit);
  }
}

function assertValidSlabs(slabs, label) {
  assert.ok(Array.isArray(slabs) && slabs.length >= 2, label + ": non-empty slab ladder");
  let prevUpto = 0;
  let prevRate = -1;
  slabs.forEach((slab, i) => {
    assert.deepEqual(Object.keys(slab).sort(), ["ratePct", "upto"], label + "[" + i + "]: keys");
    assert.ok(isPct(slab.ratePct), label + "[" + i + "]: ratePct is a number");
    assert.ok(slab.ratePct >= prevRate, label + "[" + i + "]: rates do not decrease");
    prevRate = slab.ratePct;
    if (i === slabs.length - 1) {
      assert.equal(slab.upto, null, label + ": last slab is open-ended");
    } else {
      assert.ok(isPaise(slab.upto) && slab.upto > prevUpto, label + "[" + i + "]: upto is increasing integer paise");
      prevUpto = slab.upto;
    }
  });
  assert.equal(slabs[0].ratePct, 0, label + ": first slab is nil-rated");
  assert.ok(slabs[slabs.length - 1].ratePct > 0, label + ": top slab has a positive rate");
}

test("rules metadata identifies each tax year, act, status and version", () => {
  assert.deepEqual(Object.keys(RULES).sort(), [...TAX_YEARS].sort());
  for (const ty of YEARS) {
    const r = RULES[ty];
    const at = "ty-" + ty + ".json";
    assert.equal(r.taxYear, ty, at + " taxYear");
    assert.equal(typeof r.label, "string", at + " label is text");
    assert.ok(r.label.includes(ty), at + " label mentions tax year");
    assert.equal(r.act, EXPECTED[ty].act, at + " act");
    assert.ok(r.label.includes(r.act), at + " label mentions act");
    assert.ok(["verified", "tbc"].includes(r.status), at + " status is verified|tbc");
    if (r.status === "tbc") {
      assert.equal(typeof r.statusNote, "string", at + " tbc needs a statusNote");
      assert.ok(r.statusNote.trim().length > 0, at + " tbc needs a non-empty statusNote");
    }
    assert.match(r.rulesVersion, new RegExp("^ty-" + ty + "@\\d+$"), at + " rulesVersion");
    assert.equal(r.currency, "INR", at + " currency");
    assert.equal(r.moneyUnit, "paise", at + " moneyUnit");
  }
});

test("due dates are valid ISO dates in the right year and chronological", () => {
  for (const ty of YEARS) {
    const r = RULES[ty];
    const y = EXPECTED[ty].dueYear;
    const expected = {
      noAudit: y + "-07-31",
      businessNoAudit: y + "-08-31",
      audit: y + "-10-31",
      tp: y + "-11-30",
      belated: y + "-12-31",
      revised: (y + 1) + "-03-31"
    };
    assert.deepEqual(r.dueDates, expected, "ty-" + ty + " dueDates");
    const dates = Object.values(r.dueDates);
    for (const d of dates) assert.ok(isIsoDate(d), "ty-" + ty + " due date " + d + " is ISO");
    assert.deepEqual([...dates].sort(), dates, "ty-" + ty + " due dates ordered");
  }
});

test("standard deduction, cess and rebate thresholds/caps", () => {
  for (const ty of YEARS) {
    const r = RULES[ty];
    assert.deepEqual(r.standardDeduction, { new: 7500000, old: 5000000, capAtSalary: true }, ty + " standardDeduction");
    assert.equal(r.cessPct, 4, ty + " cessPct");
    assert.deepEqual(
      r.rebate,
      {
        new: { maxIncome: 120000000, maxRebate: 6000000, marginalRelief: true },
        old: { maxIncome: 50000000, maxRebate: 1250000, marginalRelief: false },
        residentsOnly: true,
        slabTaxOnly: true
      },
      ty + " rebate"
    );
  }
});

test("new-regime slabs: 0/5/10/15/20/25/30 at 4L/8L/12L/16L/20L/24L boundaries in paise", () => {
  const expected = [
    { upto: 40000000, ratePct: 0 },
    { upto: 80000000, ratePct: 5 },
    { upto: 120000000, ratePct: 10 },
    { upto: 160000000, ratePct: 15 },
    { upto: 200000000, ratePct: 20 },
    { upto: 240000000, ratePct: 25 },
    { upto: null, ratePct: 30 }
  ];
  for (const ty of YEARS) {
    assert.deepEqual(RULES[ty].newRegimeSlabs, expected, ty + " newRegimeSlabs");
    assertValidSlabs(RULES[ty].newRegimeSlabs, ty + " newRegimeSlabs");
  }
});

test("old-regime slabs keyed by age band with senior/super-senior exemption limits", () => {
  const expected = {
    lt60: [
      { upto: 25000000, ratePct: 0 },
      { upto: 50000000, ratePct: 5 },
      { upto: 100000000, ratePct: 20 },
      { upto: null, ratePct: 30 }
    ],
    "60to79": [
      { upto: 30000000, ratePct: 0 },
      { upto: 50000000, ratePct: 5 },
      { upto: 100000000, ratePct: 20 },
      { upto: null, ratePct: 30 }
    ],
    "80plus": [
      { upto: 50000000, ratePct: 0 },
      { upto: 100000000, ratePct: 20 },
      { upto: null, ratePct: 30 }
    ]
  };
  for (const ty of YEARS) {
    const slabs = RULES[ty].oldRegimeSlabs;
    assert.deepEqual(Object.keys(slabs).sort(), ["60to79", "80plus", "lt60"], ty + " age bands");
    assert.deepEqual(slabs, expected, ty + " oldRegimeSlabs");
    for (const band of Object.keys(expected)) assertValidSlabs(slabs[band], ty + " oldRegimeSlabs." + band);
  }
});

test("surcharge bands, special-rate cap 15% and marginal relief", () => {
  for (const ty of YEARS) {
    const r = RULES[ty];
    assert.deepEqual(
      r.surcharge.new,
      [
        { above: 500000000, ratePct: 10 },
        { above: 1000000000, ratePct: 15 },
        { above: 2000000000, ratePct: 25 }
      ],
      ty + " surcharge.new"
    );
    assert.deepEqual(
      r.surcharge.old,
      [
        { above: 500000000, ratePct: 10 },
        { above: 1000000000, ratePct: 15 },
        { above: 2000000000, ratePct: 25 },
        { above: 5000000000, ratePct: 37 }
      ],
      ty + " surcharge.old"
    );
    assert.equal(r.surcharge.specialRateCapPct, 15, ty + " specialRateCapPct");
    assert.equal(r.surcharge.marginalRelief, true, ty + " surcharge.marginalRelief");
  }
});

test("capital gains: equity STCG 20%, LTCG 12.5%, 1.25L exemption and 12-month holding", () => {
  const expected = {
    equityStcgPct: 20,
    equityLtcgPct: 12.5,
    equityLtcgExemption: 12500000,
    otherLtcgPct: 12.5,
    ltcgHoldingMonths: 12
  };
  for (const ty of YEARS) assert.deepEqual(RULES[ty].capitalGains, expected, ty + " capitalGains");
});

test("deduction caps, set-off caps and carry-forward years", () => {
  for (const ty of YEARS) {
    const r = RULES[ty];
    assert.deepEqual(
      r.deductionCaps,
      {
        "80C": 15000000,
        "80CCD1B": 5000000,
        "80TTA": 1000000,
        "80TTB": 5000000,
        "24bSelfOccupied": 20000000,
        "80D": 5000000,
        "80E": null,
        "80G": null
      },
      ty + " deductionCaps"
    );
    assert.deepEqual(
      r.setOff,
      {
        hpLossInterHeadCap: 20000000,
        carryForwardYears: { stcl: 8, ltcl: 8, speculative: 4, nonSpeculative: 8, houseProperty: 8 }
      },
      ty + " setOff"
    );
  }
});

test("advance tax: four instalments 15/45/75/100 on the year's dates, threshold 10,000", () => {
  const expectedPct = [15, 45, 75, 100];
  for (const ty of YEARS) {
    const r = RULES[ty];
    const expected = {
      instalments: EXPECTED[ty].advanceDates.map((due, i) => ({ due, cumPct: expectedPct[i] })),
      threshold: 1000000
    };
    assert.deepEqual(r.advanceTax, expected, ty + " advanceTax");
    const dues = r.advanceTax.instalments.map((x) => x.due);
    for (const due of dues) assert.ok(isIsoDate(due), ty + " advance due " + due + " is ISO");
    assert.deepEqual([...dues].sort(), dues, ty + " advance dates ordered");
    const pcts = r.advanceTax.instalments.map((x) => x.cumPct);
    for (let i = 1; i < pcts.length; i++) assert.ok(pcts[i] > pcts[i - 1], ty + " cumulative pct increases");
  }
});

test("citations cover the four regime/rebate/deduction/capital-gains rules", () => {
  for (const ty of YEARS) {
    const citations = RULES[ty].citations;
    assert.ok(isPlain(citations), ty + " citations is an object");
    for (const key of ["newRegime", "rebate", "stdDeduction", "capitalGains"]) {
      assert.equal(typeof citations[key], "string", ty + " citations." + key + " is text");
      assert.ok(citations[key].trim().length > 0, ty + " citations." + key + " is non-empty");
    }
  }
});

test("every money value is integer paise (no floats/strings) and percentages are numbers", () => {
  for (const ty of YEARS) {
    const r = RULES[ty];
    const at = ty + " ";
    const paise = [
      ["standardDeduction.new", r.standardDeduction.new],
      ["standardDeduction.old", r.standardDeduction.old],
      ["rebate.new.maxIncome", r.rebate.new.maxIncome],
      ["rebate.new.maxRebate", r.rebate.new.maxRebate],
      ["rebate.old.maxIncome", r.rebate.old.maxIncome],
      ["rebate.old.maxRebate", r.rebate.old.maxRebate],
      ["capitalGains.equityLtcgExemption", r.capitalGains.equityLtcgExemption],
      ["setOff.hpLossInterHeadCap", r.setOff.hpLossInterHeadCap],
      ["advanceTax.threshold", r.advanceTax.threshold]
    ];
    for (const [name, value] of paise) {
      assert.ok(isPaise(value), at + name + " must be non-negative safe-integer paise, got " + JSON.stringify(value));
    }
    for (const slabs of [r.newRegimeSlabs, ...Object.values(r.oldRegimeSlabs)]) {
      for (const slab of slabs) {
        if (slab.upto !== null) assert.ok(isPaise(slab.upto), at + "slab upto " + slab.upto);
        assert.ok(isPct(slab.ratePct), at + "slab ratePct " + slab.ratePct);
      }
    }
    for (const band of [...r.surcharge.new, ...r.surcharge.old]) {
      assert.ok(isPaise(band.above), at + "surcharge above " + band.above);
      assert.ok(isPct(band.ratePct), at + "surcharge ratePct " + band.ratePct);
    }
    for (const [section, cap] of Object.entries(r.deductionCaps)) {
      if (cap !== null) assert.ok(isPaise(cap), at + "deductionCaps." + section + " paise integer");
    }
    for (const [key, years] of Object.entries(r.setOff.carryForwardYears)) {
      assert.ok(Number.isSafeInteger(years) && years > 0, at + "carryForwardYears." + key + " integer");
    }
    for (const [i, inst] of r.advanceTax.instalments.entries()) {
      assert.ok(isPct(inst.cumPct), at + "instalment " + i + " cumPct is a number");
    }
    for (const [name, value] of [
      ["cessPct", r.cessPct],
      ["surcharge.specialRateCapPct", r.surcharge.specialRateCapPct],
      ["capitalGains.equityStcgPct", r.capitalGains.equityStcgPct],
      ["capitalGains.equityLtcgPct", r.capitalGains.equityLtcgPct],
      ["capitalGains.otherLtcgPct", r.capitalGains.otherLtcgPct],
      ["capitalGains.ltcgHoldingMonths", r.capitalGains.ltcgHoldingMonths]
    ]) {
      assert.ok(isPct(value), at + name + " must be a number, got " + JSON.stringify(value));
    }

    const numericStrings = [];
    walk(r, ty, (where, value) => {
      if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value)) numericStrings.push(where + "=" + value);
    });
    assert.deepEqual(numericStrings, [], "numeric strings must not appear (money/rates are JSON numbers)");
  }
});

test("both rules files share the same schema keys and value types", () => {
  assert.equal(schemaFingerprint(RULES["2025-26"]), schemaFingerprint(RULES["2026-27"]));
});

test("YEAR_META rulesFile paths point at the existing rules files", () => {
  assert.deepEqual(Object.keys(YEAR_META).sort(), [...TAX_YEARS].sort());
  for (const ty of TAX_YEARS) {
    const rel = YEAR_META[ty].rulesFile;
    assert.equal(rel, "rules/ty-" + ty + ".json");
    assert.ok(existsSync(path.join(ROOT, rel)), rel + " exists");
    assert.equal(RULES[ty].taxYear, ty);
  }
});

test("assets/js carries no hard-coded paise-scale rule literals", () => {
  // Rules-as-data: rules/ty-*.json owns the numbers; any paise rule value is >= ₹10,000
  // (>= 1,000,000 paise), so a 6+ digit literal in browser JS signals a hard-coded rule.
  const files = [];
  const walkDir = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) walkDir(full);
      else if (full.endsWith(".js")) files.push(full);
    }
  };
  walkDir(path.join(ROOT, "assets", "js"));
  assert.ok(files.length > 0, "found JS assets");
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    const hits = src.match(/(?<![\w.])\d{6,}(?![\w.])/g) || [];
    assert.deepEqual(hits, [], path.relative(ROOT, file) + " has long numeric literals");
  }
});

test("loadRules fetches relative rules paths, validates taxYear, caches successes and rejects bad responses", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  const respond = (status, body) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  });
  try {
    globalThis.fetch = async (url) => {
      calls.push(url);
      if (url === "rules/ty-2026-27.json") return respond(200, RULES["2026-27"]);
      return respond(404, null);
    };
    const first = await loadRules("2026-27");
    assert.deepEqual(first, RULES["2026-27"]);
    const second = await loadRules("2026-27");
    assert.equal(second, first, "successful rules load is cached");
    assert.deepEqual(calls, ["rules/ty-2026-27.json"], "relative path fetched once");

    await assert.rejects(() => loadRules("2025-26"), /HTTP 404/, "HTTP error rejected");
    await assert.rejects(() => loadRules("not-a-year"), /Unknown tax year/, "bad taxYear rejected before fetch");
    assert.equal(calls.length, 2, "rejected loads are not cached or fetched twice");

    globalThis.fetch = async (url) => {
      calls.push(url);
      return respond(200, RULES["2026-27"]);
    };
    await assert.rejects(() => loadRules("2025-26"), /does not match 2025-26/, "mismatched taxYear rejected");

    globalThis.fetch = async (url) => {
      calls.push(url);
      return respond(200, RULES["2025-26"]);
    };
    const r25 = await loadRules("2025-26");
    assert.equal(r25.taxYear, "2025-26");
    assert.equal(calls.at(-1), "rules/ty-2025-26.json");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
