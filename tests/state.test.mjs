import test from "node:test";
import assert from "node:assert/strict";
import {
  AGE_BANDS,
  MAX_SNAPSHOTS,
  RESIDENTIAL_STATUSES,
  SCHEMA_VERSION,
  SNAPSHOT_KEY,
  STORAGE_KEY,
  TAX_YEARS,
  THEMES,
  createStore,
  defaultState,
  normalizeState,
  parseBackup
} from "../assets/js/state.js";

const SECRET_URL = "https://script.google.com/macros/s/SECRET_URL/exec";
const SECRET_TOKEN = "SECRET_TOKEN_123";
const RAW_PAN = "ABCDE1234F";
const MASKED_PAN = "ABCDE••••F";

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    data,
    writes: [],
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      this.writes.push(key);
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    }
  };
}

// Deterministic injected clock: first call is 2026-12-19T10:00:00.000Z, then +1s each call.
function makeClock() {
  let n = 0;
  return () => new Date(Date.UTC(2026, 11, 19, 10, 0, n++)).toISOString();
}
const stamp = (second) => new Date(Date.UTC(2026, 11, 19, 10, 0, second)).toISOString();

function fresh(seedState) {
  const storage = memoryStorage(seedState ? { [STORAGE_KEY]: JSON.stringify(seedState) } : {});
  const now = makeClock();
  const store = createStore({ storage, now });
  return { storage, store, now };
}

const stored = (storage, key = STORAGE_KEY) => JSON.parse(storage.data.get(key));

function seededState() {
  const s = defaultState();
  s.settings.profile = { name: "Asha", ageBand: "lt60", residentialStatus: "resident", panMasked: MASKED_PAN };
  s.settings.sheets = { url: SECRET_URL, token: SECRET_TOKEN, lastSyncAt: "2026-12-19T09:00:00Z" };
  s.settings.ui.theme = "dark";
  s.years["2026-27"].salary.push({ id: "sal_1", employer: "Acme Pvt Ltd", gross: 180000000 });
  s.years["2025-26"].otherIncome.push({ id: "oi_1", kind: "fdInterest", amount: 4500000, note: "" });
  return s;
}

test("default state has both tax years, schemaVersion 1 and active 2026-27", () => {
  assert.equal(STORAGE_KEY, "ks.state.v1");
  assert.equal(SNAPSHOT_KEY, "ks.snapshots.v1");
  assert.equal(SCHEMA_VERSION, 1);
  assert.equal(MAX_SNAPSHOTS, 4);
  assert.deepEqual(TAX_YEARS, ["2025-26", "2026-27"]);
  assert.deepEqual(AGE_BANDS, ["lt60", "60to79", "80plus"]);
  assert.deepEqual(RESIDENTIAL_STATUSES, ["resident", "nonResident"]);
  assert.deepEqual(THEMES, ["auto", "light", "dark"]);

  const { store, storage } = fresh();
  const state = store.getState();
  assert.deepEqual(state, defaultState());
  assert.equal(state.schemaVersion, 1);
  assert.equal(state.activeTaxYear, "2026-27");
  assert.deepEqual(Object.keys(state.years), ["2025-26", "2026-27"]);
  for (const ty of TAX_YEARS) {
    const y = state.years[ty];
    assert.deepEqual(y.profileSnapshot, { ageBand: "lt60", residentialStatus: "resident" }, ty + " profileSnapshot");
    assert.deepEqual(y.salary, [], ty + " salary");
    assert.deepEqual(y.houseProperties, [], ty + " houseProperties");
    assert.deepEqual(y.otherIncome, [], ty + " otherIncome");
    assert.deepEqual(y.deductions, [], ty + " deductions");
    assert.deepEqual(y.taxesPaid, { tds: [], tcs: [], advance: [], selfAssessment: 0 }, ty + " taxesPaid");
    assert.deepEqual(
      y.trades,
      {
        source: "manual",
        imports: [],
        legs: [],
        onesuqReport: null,
        manual: {
          intradayPnl: null,
          fnoPnl: null,
          fnoTurnover: null,
          presumptive: { enabled: false, scheme: "44ADA", receipts: null }
        }
      },
      ty + " trades"
    );
    assert.deepEqual(y.reconciliation, { salary: null, interest: null, dividend: null, tds: null, source: "AIS" }, ty + " reconciliation");
    assert.deepEqual(y.broughtForward, { stcl: [], ltcl: [], speculative: [], nonSpeculative: [], houseProperty: [] }, ty + " broughtForward");
    assert.deepEqual(y.notes, [], ty + " notes");
    assert.deepEqual(y.reviewDismissed, {}, ty + " reviewDismissed");
  }
  assert.deepEqual(state.settings, {
    profile: { name: "", ageBand: "lt60", residentialStatus: "resident", panMasked: "" },
    sheets: { url: "", token: "", lastSyncAt: "" },
    ui: { theme: "auto" }
  });
  assert.equal(store.getYear("2025-26"), state.years["2025-26"]);
  assert.equal(store.getYear("2026-27"), state.years["2026-27"]);
  assert.equal(store.getYear("1999-00"), null);
  assert.equal(store.getActiveYear(), state.years["2026-27"]);
  assert.equal(store.loadWarning, null);
  assert.equal(store.readOnly, false);
  assert.deepEqual(store.snapshots(), []);
  assert.equal(storage.data.has(STORAGE_KEY), false, "loading a fresh browser does not write state");

  const a = defaultState();
  const b = defaultState();
  a.years["2026-27"].salary.push({ id: "x" });
  assert.deepEqual(b.years["2026-27"].salary, [], "defaultState returns independent objects");
});

test("mutations persist to ks.state.v1 and reload restores the same state", () => {
  const { storage, store } = fresh();
  store.updateProfile({ name: "Asha", ageBand: "60to79", residentialStatus: "nonResident", pan: RAW_PAN });
  store.updateSettingsUi({ theme: "dark" });
  store.setActiveYear("2025-26");

  const saved = stored(storage);
  assert.equal(saved.schemaVersion, 1);
  assert.equal(saved.activeTaxYear, "2025-26");
  assert.equal(saved.settings.profile.name, "Asha");
  assert.equal(saved.settings.profile.ageBand, "60to79");
  assert.equal(saved.settings.profile.residentialStatus, "nonResident");
  assert.equal(saved.settings.profile.panMasked, MASKED_PAN);
  assert.equal(saved.settings.ui.theme, "dark");
  // updateProfile syncs ageBand/residentialStatus to both years' snapshots; switching years does not rewrite them
  assert.deepEqual(saved.years["2026-27"].profileSnapshot, { ageBand: "60to79", residentialStatus: "nonResident" });
  assert.deepEqual(saved.years["2025-26"].profileSnapshot, { ageBand: "60to79", residentialStatus: "nonResident" });

  const reloaded = createStore({ storage, now: makeClock() });
  assert.equal(reloaded.loadWarning, null);
  assert.equal(reloaded.readOnly, false);
  assert.deepEqual(reloaded.getState(), store.getState());
  assert.equal(reloaded.getState().activeTaxYear, "2025-26");
});

test("corrupt or wrong-shape stored JSON loads defaults, warns and keeps raw under ks.state.corrupt.*", () => {
  const variants = [
    ["invalid JSON", "{not json"],
    ["JSON null", "null"],
    ["JSON array", "[]"],
    ["wrong object shape", JSON.stringify({ schemaVersion: 1, foo: "bar" })]
  ];
  for (const [name, raw] of variants) {
    const storage = memoryStorage({ [STORAGE_KEY]: raw });
    const store = createStore({ storage, now: makeClock() });
    assert.deepEqual(store.getState(), defaultState(), name + ": clean default state");
    assert.match(store.loadWarning, /could not be read/, name + ": warning shown");
    assert.equal(store.readOnly, false, name + ": not read-only");
    const corruptKeys = [...storage.data.keys()].filter((k) => k.startsWith("ks.state.corrupt."));
    assert.equal(corruptKeys.length, 1, name + ": corrupt copy kept");
    assert.match(corruptKeys[0], /^ks\.state\.corrupt\.\d+$/, name + ": corrupt key pattern");
    assert.equal(storage.data.get(corruptKeys[0]), raw, name + ": raw corrupt value preserved");
    assert.equal(storage.data.get(STORAGE_KEY), raw, name + ": original stored value not overwritten by load");
  }
});

test("storage unavailable, blocked or full is handled gracefully without corrupting saved state", () => {
  const nullStore = createStore({ storage: null, now: makeClock() });
  assert.deepEqual(nullStore.getState(), defaultState());
  assert.match(nullStore.loadWarning, /unavailable/i);
  assert.equal(nullStore.readOnly, false);
  const validBackup = fresh().store.exportBackup();
  for (const [label, fn] of [
    ["updateProfile", () => nullStore.updateProfile({ name: "A" })],
    ["updateSettingsUi", () => nullStore.updateSettingsUi({ theme: "dark" })],
    ["setActiveYear", () => nullStore.setActiveYear("2025-26")],
    ["createSnapshot", () => nullStore.createSnapshot("x")],
    ["resetYear", () => nullStore.resetYear("2026-27")],
    ["resetAll", () => nullStore.resetAll()],
    ["importBackup", () => nullStore.importBackup(validBackup)]
  ]) {
    assert.throws(fn, /Local storage is unavailable/, label + " refused without storage");
  }
  assert.deepEqual(nullStore.getState(), defaultState());
  assert.deepEqual(nullStore.snapshots(), []);
  assert.match(nullStore.exportBackup(), /"app": "karsaathi"/, "export still works without storage");

  const blocked = { getItem() { throw new Error("storage blocked by browser"); }, setItem() {}, removeItem() {} };
  const blockedStore = createStore({ storage: blocked, now: makeClock() });
  assert.match(blockedStore.loadWarning, /blocked/i);
  assert.deepEqual(blockedStore.getState(), defaultState());

  // Quota failure on a state write rolls back in-memory state and leaves stored data untouched.
  const { storage, store } = fresh();
  store.updateProfile({ name: "Asha" });
  const before = store.getState();
  const beforeRaw = storage.data.get(STORAGE_KEY);
  const writesBefore = storage.writes.length;
  const originalSet = storage.setItem;
  storage.setItem = (key, value) => {
    if (key === STORAGE_KEY) throw new Error("QuotaExceededError");
    originalSet.call(storage, key, value);
  };
  assert.throws(() => store.updateProfile({ name: "Changed" }), /Could not save to this browser/);
  assert.equal(store.getState(), before, "rollback restores the previous state object");
  assert.equal(storage.data.get(STORAGE_KEY), beforeRaw, "stored state unchanged after failed write");
  assert.equal(storage.writes.length, writesBefore);

  // Quota failure on snapshot writes aborts snapshot/reset without committing state.
  storage.setItem = (key, value) => {
    if (key === SNAPSHOT_KEY) throw new Error("QuotaExceededError");
    originalSet.call(storage, key, value);
  };
  assert.throws(() => store.createSnapshot("x"), /Could not save snapshots/);
  assert.throws(() => store.resetAll(), /Could not save snapshots/);
  storage.setItem = originalSet;
  assert.equal(store.snapshots().length, 0);
  assert.equal(storage.data.has(SNAPSHOT_KEY), false);
  assert.deepEqual(store.getState(), before);
  assert.equal(storage.writes.length, writesBefore);
});

test("profile snapshots update for both years together; switching active year persists without rewriting snapshots", () => {
  const { storage, store } = fresh();

  assert.throws(() => store.setActiveYear("1999-00"), /Unknown tax year/);
  assert.equal(store.getState().activeTaxYear, "2026-27");

  store.updateProfile({ ageBand: "60to79", residentialStatus: "nonResident" });
  assert.deepEqual(store.getYear("2026-27").profileSnapshot, { ageBand: "60to79", residentialStatus: "nonResident" });
  assert.deepEqual(store.getYear("2025-26").profileSnapshot, { ageBand: "60to79", residentialStatus: "nonResident" });

  store.setActiveYear("2025-26");
  assert.equal(store.getState().activeTaxYear, "2025-26");
  assert.equal(store.getActiveYear(), store.getYear("2025-26"));
  assert.equal(stored(storage).activeTaxYear, "2025-26");
  // Switching years leaves each year's stored snapshot alone
  assert.deepEqual(store.getYear("2026-27").profileSnapshot, { ageBand: "60to79", residentialStatus: "nonResident" });
  assert.deepEqual(store.getYear("2025-26").profileSnapshot, { ageBand: "60to79", residentialStatus: "nonResident" });
  const writesAfterSwitch = storage.writes.length;
  store.setActiveYear("2025-26"); // already active → no-op write
  assert.equal(storage.writes.length, writesAfterSwitch, "re-selecting the active year does not write");

  // Other profile fields live in global settings and don't alter the per-year snapshot
  store.updateProfile({ name: "Asha", pan: RAW_PAN });
  assert.equal(store.getState().settings.profile.name, "Asha");
  assert.equal(store.getState().settings.profile.panMasked, MASKED_PAN);
  assert.deepEqual(store.getYear("2025-26").profileSnapshot, { ageBand: "60to79", residentialStatus: "nonResident" });
  assert.deepEqual(store.getYear("2026-27").profileSnapshot, { ageBand: "60to79", residentialStatus: "nonResident" });

  store.updateProfile({ ageBand: "80plus" });
  assert.deepEqual(store.getYear("2025-26").profileSnapshot, { ageBand: "80plus", residentialStatus: "nonResident" });
  assert.deepEqual(store.getYear("2026-27").profileSnapshot, { ageBand: "80plus", residentialStatus: "nonResident" });
  assert.equal(store.getState().settings.profile.ageBand, "80plus");
});

test("resetYear resets only that year after taking a snapshot; resetAll resets everything", () => {
  const seed = seededState();
  seed.settings.profile.ageBand = "60to79";
  seed.settings.profile.residentialStatus = "nonResident";
  seed.years["2025-26"].salary.push({ id: "sal_25", gross: 500000 });
  const { storage, store } = fresh(seed);

  assert.throws(() => store.resetYear("1999-00"), /Unknown tax year/);
  assert.equal(store.snapshots().length, 0);

  store.resetYear("2026-27");
  assert.equal(store.getYear("2026-27").salary.length, 0);
  assert.equal(store.getYear("2026-27").otherIncome.length, 0);
  assert.deepEqual(store.getYear("2026-27").profileSnapshot, { ageBand: "60to79", residentialStatus: "nonResident" });
  assert.equal(store.getYear("2025-26").salary.length, 1, "other year's data survives resetYear");
  assert.equal(store.getYear("2025-26").otherIncome.length, 1);
  assert.equal(store.getState().settings.profile.name, "Asha");
  assert.equal(store.getState().settings.profile.panMasked, MASKED_PAN);
  const snaps = store.snapshots();
  assert.equal(snaps.length, 1);
  assert.equal(snaps[0].reason, "Before resetting 2026-27");
  assert.equal(snaps[0].state.years["2026-27"].salary[0].id, "sal_1");
  assert.ok(!storage.data.get(SNAPSHOT_KEY).includes(SECRET_TOKEN), "reset snapshot is scrubbed");

  const seededAgain = fresh(seededState());
  seededAgain.store.createSnapshot("earlier");
  seededAgain.store.resetAll();
  assert.deepEqual(seededAgain.store.getState(), defaultState());
  const allSnaps = seededAgain.store.snapshots();
  assert.equal(allSnaps.length, 2, "snapshots stay after resetAll");
  assert.equal(allSnaps[0].reason, "Before resetting everything");
  assert.equal(allSnaps[1].reason, "earlier");
  assert.equal(allSnaps[0].state.years["2026-27"].salary.length, 1);
  assert.equal(allSnaps[0].state.settings.profile.name, "Asha");
  assert.deepEqual(allSnaps[0].state.settings.sheets, { url: "", token: "", lastSyncAt: "" });
  assert.equal(allSnaps[0].state.settings.profile.panMasked, "");
});

test("profile validation rejects bad enums/PAN atomically; valid PAN is stored masked only", () => {
  const { storage, store } = fresh();
  const stateJSON = () => JSON.stringify(store.getState());
  const base = stateJSON();
  const writes = storage.writes.length;

  for (const bad of ["senior", "", null, 60, "LT60"]) {
    assert.throws(() => store.updateProfile({ ageBand: bad }), /Unknown age band/, "ageBand " + JSON.stringify(bad));
  }
  for (const bad of ["nri", "NON_RESIDENT", "", null, false]) {
    assert.throws(() => store.updateProfile({ residentialStatus: bad }), /Unknown residential status/, "residentialStatus " + JSON.stringify(bad));
  }
  for (const bad of [123, null, {}, ["Asha"]]) {
    assert.throws(() => store.updateProfile({ name: bad }), /Name must be text/, "name " + JSON.stringify(bad));
  }
  assert.throws(() => store.updateProfile({ name: "x".repeat(81) }), /too long/);
  assert.throws(() => store.updateProfile(null), /must be an object/);
  assert.throws(() => store.updateProfile([]), /must be an object/);
  for (const bad of ["ABCDE1234", "ABCDE12345", "ABCD1234F", "abcde1234", "ABCDE••••F", "ABCDE1234FF", "12345ABCDE"]) {
    assert.throws(() => store.updateProfile({ pan: bad }), /PAN should be 10 characters/, "pan " + bad);
  }
  for (const bad of [12345, null, {}, true]) {
    assert.throws(() => store.updateProfile({ pan: bad }), /PAN must be text/, "pan " + JSON.stringify(bad));
  }
  // A valid field alongside an invalid one must not be applied (atomic rejection)
  assert.throws(() => store.updateProfile({ name: "Valid", ageBand: "senior" }), /Unknown age band/);
  assert.throws(() => store.updateProfile({ name: "Valid", pan: "BAD" }), /PAN should be 10 characters/);
  assert.equal(stateJSON(), base, "rejected profile updates leave state unchanged");
  assert.equal(storage.writes.length, writes, "rejected profile updates never persist");

  store.updateProfile({ pan: "  abcde 1234f " });
  assert.equal(store.getState().settings.profile.panMasked, MASKED_PAN);
  for (const text of [stateJSON(), storage.data.get(STORAGE_KEY), store.exportBackup()]) {
    assert.ok(!text.includes(RAW_PAN), "raw PAN must never be persisted, snapshotted or exported");
  }
  store.createSnapshot("pan check");
  assert.ok(!storage.data.get(SNAPSHOT_KEY).includes(RAW_PAN), "raw PAN never enters snapshots");
  assert.ok(!storage.data.get(SNAPSHOT_KEY).includes(MASKED_PAN), "snapshots strip masked PAN value");
  assert.ok(!store.exportBackup().includes(MASKED_PAN), "backups strip masked PAN value");
  assert.equal(store.getState().settings.profile.panMasked, MASKED_PAN, "live state keeps masked PAN");

  store.updateProfile({ pan: "   " });
  assert.equal(store.getState().settings.profile.panMasked, "", "blank PAN clears the mask");

  const rawSeed = defaultState();
  rawSeed.settings.profile.panMasked = RAW_PAN;
  const rawLoaded = fresh(rawSeed);
  assert.equal(rawLoaded.store.getState().settings.profile.panMasked, "", "raw PAN in stored panMasked is dropped on load");
  assert.equal(rawLoaded.store.loadWarning, null);

  const maskedSeed = defaultState();
  maskedSeed.settings.profile.panMasked = MASKED_PAN;
  const maskedLoaded = fresh(maskedSeed);
  assert.equal(maskedLoaded.store.getState().settings.profile.panMasked, MASKED_PAN, "valid mask survives reload");
});

test("normalizeState rejects wrong shape/version and sanitizes stored fields", () => {
  assert.deepEqual(normalizeState(defaultState()), defaultState());
  assert.throws(() => normalizeState(null), /must be an object/);
  assert.throws(() => normalizeState([]), /must be an object/);
  assert.throws(() => normalizeState({ ...defaultState(), schemaVersion: 2 }), /Unsupported schemaVersion 2/);
  assert.throws(() => normalizeState({ schemaVersion: 1 }), /Not a KarSaathi state/);

  const raw = defaultState();
  raw.settings.profile = { name: 42, ageBand: "alien", residentialStatus: "martian", panMasked: RAW_PAN };
  raw.settings.sheets = { url: 123, token: null, lastSyncAt: {} };
  raw.settings.ui = { theme: "neon" };
  raw.activeTaxYear = "1999-00";
  raw.years["2026-27"].salary = "not an array";
  raw.years["2099-00"] = { salary: [] };
  const n = normalizeState(raw);
  assert.deepEqual(n.settings.profile, { name: "", ageBand: "lt60", residentialStatus: "resident", panMasked: "" });
  assert.deepEqual(n.settings.sheets, { url: "", token: "", lastSyncAt: "" });
  assert.equal(n.settings.ui.theme, "auto");
  assert.equal(n.activeTaxYear, "2026-27");
  assert.deepEqual(n.years["2026-27"].salary, []);
  assert.deepEqual(Object.keys(n.years), TAX_YEARS);
  assert.equal(n.years["2099-00"], undefined);
});

test("snapshots scrub secrets and PAN, cap at 4 (oldest dropped), restore and delete work", () => {
  const { storage, store } = fresh(seededState());
  const snapId = store.createSnapshot("  before edit  ");
  assert.equal(typeof snapId, "string");
  const list = store.snapshots();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, snapId);
  assert.equal(list[0].reason, "before edit");
  assert.equal(list[0].at, stamp(0), "snapshot timestamp uses the injected clock");

  const snapRaw = storage.data.get(SNAPSHOT_KEY);
  for (const secret of [SECRET_URL, SECRET_TOKEN, MASKED_PAN, RAW_PAN]) {
    assert.ok(!snapRaw.includes(secret), "snapshot JSON must not contain " + secret);
  }
  assert.deepEqual(list[0].state.settings.sheets, { url: "", token: "", lastSyncAt: "" });
  assert.equal(list[0].state.settings.profile.panMasked, "");
  assert.equal(list[0].state.years["2026-27"].salary.length, 1, "snapshot keeps year data");
  // Live state keeps device secrets and masked PAN
  assert.equal(store.getState().settings.sheets.url, SECRET_URL);
  assert.equal(store.getState().settings.sheets.token, SECRET_TOKEN);
  assert.equal(store.getState().settings.profile.panMasked, MASKED_PAN);

  // Max 4, newest first, oldest dropped
  for (let i = 1; i <= 5; i++) {
    store.createSnapshot("s" + i);
    assert.ok(store.snapshots().length <= MAX_SNAPSHOTS);
  }
  assert.deepEqual(store.snapshots().map((s) => s.reason), ["s5", "s4", "s3", "s2"]);
  assert.equal(stored(storage, SNAPSHOT_KEY).length, 4);
  assert.ok(!stored(storage, SNAPSHOT_KEY).some((s) => s.reason === "s1"), "oldest snapshot dropped");

  // Restoring keeps the current device's sheets + masked PAN and snapshots the pre-restore state
  const seeded = fresh(seededState());
  const keepId = seeded.store.createSnapshot("snap A");
  seeded.store.updateProfile({ name: "Changed", ageBand: "80plus", pan: "ZZZZZ9999Q" });
  assert.equal(seeded.store.getState().settings.profile.panMasked, "ZZZZZ••••Q");
  seeded.store.restoreSnapshot(keepId);
  const restored = seeded.store.getState();
  assert.equal(restored.settings.profile.name, "Asha");
  assert.equal(restored.settings.profile.ageBand, "lt60");
  assert.equal(restored.settings.profile.residentialStatus, "resident");
  assert.deepEqual(restored.years["2026-27"].profileSnapshot, { ageBand: "lt60", residentialStatus: "resident" });
  assert.equal(restored.years["2026-27"].salary.length, 1);
  assert.equal(restored.settings.sheets.url, SECRET_URL, "current sheets URL kept on restore");
  assert.equal(restored.settings.sheets.token, SECRET_TOKEN, "current sheets token kept on restore");
  assert.equal(restored.settings.profile.panMasked, "ZZZZZ••••Q", "current masked PAN kept on restore");
  const afterRestore = seeded.store.snapshots();
  assert.equal(afterRestore.length, 2);
  assert.equal(afterRestore[0].reason, "Before restoring a snapshot");
  assert.equal(afterRestore[0].state.settings.profile.name, "Changed", "pre-restore state snapshotted");
  assert.equal(afterRestore[0].state.settings.profile.panMasked, "");
  assert.deepEqual(afterRestore[0].state.settings.sheets, { url: "", token: "", lastSyncAt: "" });
  assert.equal(afterRestore[1].id, keepId);

  // Restoring at the 4-snapshot cap keeps the new pre-restore snapshot
  const cap = fresh(seededState());
  for (let i = 1; i <= 4; i++) cap.store.createSnapshot("c" + i);
  const oldest = cap.store.snapshots()[3].id;
  cap.store.restoreSnapshot(oldest);
  assert.equal(cap.store.snapshots().length, 4);
  assert.equal(cap.store.snapshots()[0].reason, "Before restoring a snapshot");

  // Unknown restore id throws without side effects
  const beforeBadRestore = JSON.stringify(seeded.store.getState());
  const snapsBeforeBadRestore = JSON.stringify(seeded.store.snapshots());
  assert.throws(() => seeded.store.restoreSnapshot("snap_missing"), /no longer exists/);
  assert.equal(JSON.stringify(seeded.store.getState()), beforeBadRestore);
  assert.equal(JSON.stringify(seeded.store.snapshots()), snapsBeforeBadRestore);

  // Delete removes one snapshot and leaves state alone
  const delId = afterRestore[0].id;
  const stateBeforeDelete = JSON.stringify(seeded.store.getState());
  assert.equal(seeded.store.deleteSnapshot(delId), true);
  assert.equal(seeded.store.snapshots().length, 1);
  assert.ok(!seeded.store.snapshots().some((s) => s.id === delId));
  assert.equal(stored(seeded.storage, SNAPSHOT_KEY).length, 1);
  assert.equal(JSON.stringify(seeded.store.getState()), stateBeforeDelete);
  assert.equal(seeded.store.deleteSnapshot(delId), false, "deleting a gone snapshot returns false");
  assert.equal(seeded.store.deleteSnapshot("never-existed"), false);
});

test("exportBackup strips secrets; importBackup round-trips year data and keeps current device's sheets/PAN", () => {
  const a = fresh(seededState());
  a.store.setActiveYear("2025-26");
  const backup = a.store.exportBackup();
  const parsed = JSON.parse(backup);

  assert.deepEqual(Object.keys(parsed).sort(), ["app", "exportedAt", "kind", "schemaVersion", "state"]);
  assert.equal(parsed.app, "karsaathi");
  assert.equal(parsed.kind, "backup");
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.exportedAt, stamp(0), "exportedAt uses the injected clock");
  for (const secret of [SECRET_URL, SECRET_TOKEN, MASKED_PAN, RAW_PAN]) {
    assert.ok(!backup.includes(secret), "backup JSON must not contain " + secret);
  }
  assert.deepEqual(parsed.state.settings.sheets, { url: "", token: "", lastSyncAt: "" });
  assert.equal(parsed.state.settings.profile.panMasked, "");
  assert.equal(parsed.state.settings.profile.name, "Asha");
  assert.equal(parsed.state.settings.ui.theme, "dark");
  assert.equal(parsed.state.activeTaxYear, "2025-26");
  assert.equal(parsed.state.years["2026-27"].salary[0].employer, "Acme Pvt Ltd");
  assert.equal(parsed.state.years["2025-26"].otherIncome[0].id, "oi_1");
  // Export does not mutate the live state or drop device secrets from it
  assert.equal(a.store.getState().settings.sheets.url, SECRET_URL);
  assert.equal(a.store.getState().settings.sheets.token, SECRET_TOKEN);
  assert.equal(a.store.getState().settings.profile.panMasked, MASKED_PAN);

  // Import into B (which has its own data, secrets and an existing snapshot)
  const bSheets = { url: "https://own.example/exec", token: "OWNTOKEN", lastSyncAt: "2026-01-01T00:00:00Z" };
  const bMaskedPan = "ZZZZZ••••Q";
  const bSeed = defaultState();
  bSeed.settings.profile = { name: "B", ageBand: "80plus", residentialStatus: "nonResident", panMasked: bMaskedPan };
  bSeed.settings.sheets = bSheets;
  bSeed.settings.ui.theme = "light";
  bSeed.years["2025-26"].salary.push({ id: "sal_B", gross: 500000 });
  const b = fresh(bSeed);
  b.store.createSnapshot("B existing");
  b.store.importBackup(backup);

  // Import replaces year/profile/theme data from the backup but keeps this device's Sheet fields
  // and masked PAN. The file's own sheets/PAN were stripped by parseBackup.
  const expectedImported = parseBackup(backup);
  expectedImported.settings.sheets = bSheets;
  expectedImported.settings.profile.panMasked = bMaskedPan;
  assert.deepEqual(b.store.getState(), expectedImported);
  assert.deepEqual(b.store.getState().settings.sheets, bSheets);
  assert.equal(b.store.getState().settings.profile.panMasked, bMaskedPan);
  assert.equal(b.store.getState().settings.profile.name, "Asha");
  assert.equal(b.store.getState().settings.profile.ageBand, "lt60");
  assert.equal(b.store.getState().settings.profile.residentialStatus, "resident");
  assert.equal(b.store.getState().settings.ui.theme, "dark");
  assert.equal(b.store.getState().activeTaxYear, "2025-26");
  assert.equal(b.store.getYear("2026-27").salary[0].employer, "Acme Pvt Ltd");
  assert.equal(b.store.getYear("2025-26").otherIncome[0].id, "oi_1");
  assert.equal(b.store.getYear("2025-26").salary.length, 0, "B's old data is replaced");
  const bSnaps = b.store.snapshots();
  assert.equal(bSnaps.length, 2);
  assert.equal(bSnaps[0].reason, "Before importing a backup");
  assert.equal(bSnaps[0].state.settings.profile.name, "B", "pre-import state snapshotted");
  assert.equal(bSnaps[0].state.years["2025-26"].salary[0].id, "sal_B");
  const bStoredState = b.storage.data.get(STORAGE_KEY);
  assert.ok(bStoredState.includes("OWNTOKEN") && bStoredState.includes(bMaskedPan), "current device sheets/PAN stay in live state");
  for (const secret of [SECRET_URL, SECRET_TOKEN, MASKED_PAN, RAW_PAN]) {
    assert.ok(!bStoredState.includes(secret), "imported secrets/PAN never stored in state: " + secret);
  }
  const bStoredSnaps = b.storage.data.get(SNAPSHOT_KEY);
  for (const secret of ["OWNTOKEN", "https://own.example/exec", bMaskedPan, SECRET_URL, SECRET_TOKEN, MASKED_PAN, RAW_PAN]) {
    assert.ok(!bStoredSnaps.includes(secret), "snapshots never contain secrets/PAN: " + secret);
  }

  // A hand-tampered backup carrying secrets must never import those values (fresh store keeps its empty fields)
  const tampered = JSON.parse(backup);
  tampered.state.settings.sheets = { url: "https://evil.example/exec", token: "EVILTOKEN", lastSyncAt: "2026-12-19T00:00:00Z" };
  tampered.state.settings.profile.panMasked = MASKED_PAN;
  const c = fresh();
  c.store.importBackup(JSON.stringify(tampered));
  assert.deepEqual(c.store.getState().settings.sheets, { url: "", token: "", lastSyncAt: "" });
  assert.equal(c.store.getState().settings.profile.panMasked, "");
  for (const raw of [c.storage.data.get(STORAGE_KEY), c.storage.data.get(SNAPSHOT_KEY), c.store.exportBackup()]) {
    assert.ok(!raw.includes("EVILTOKEN"));
    assert.ok(!raw.includes("https://evil.example/exec"));
    assert.ok(!raw.includes(MASKED_PAN));
  }
});

test("importBackup rejects malformed/wrong-shape/unsupported backups without state or snapshot changes", () => {
  const { storage, store } = fresh();
  store.updateProfile({ name: "Keep", pan: RAW_PAN });
  store.updateSettingsUi({ theme: "dark" });
  store.createSnapshot("existing");
  const beforeState = JSON.stringify(store.getState());
  const beforeStored = storage.data.get(STORAGE_KEY);
  const beforeSnaps = storage.data.get(SNAPSHOT_KEY);
  const beforeWrites = storage.writes.length;
  const wrappedState = { ...defaultState() };

  const cases = [
    ["empty string", "", /empty/],
    ["whitespace only", "   ", /empty/],
    ["invalid JSON", "{not json", /not valid JSON/],
    ["JSON array", "[]", /isn't a KarSaathi backup/],
    ["JSON null", "null", /isn't a KarSaathi backup/],
    ["JSON number", "42", /isn't a KarSaathi backup/],
    ["unrelated object", JSON.stringify({ foo: 1 }), /isn't a KarSaathi backup/],
    ["foreign app wrapper", JSON.stringify({ app: "other", schemaVersion: 1, state: defaultState() }), /isn't a KarSaathi backup/],
    ["missing a tax year (wrapped)", JSON.stringify({ app: "karsaathi", schemaVersion: 1, state: { schemaVersion: 1, settings: {}, years: { "2026-27": {} } } }), /missing tax-year data/],
    ["missing a tax year (raw)", JSON.stringify({ schemaVersion: 1, settings: {}, years: { "2025-26": {} } }), /missing tax-year data/],
    ["unsupported old schema (raw)", JSON.stringify({ schemaVersion: 0, settings: {}, years: { "2025-26": {}, "2026-27": {} } }), /unsupported format/],
    ["future schema (raw)", JSON.stringify({ schemaVersion: 2, settings: {}, years: { "2025-26": {}, "2026-27": {} } }), /newer version/],
    ["future schema (wrapper)", JSON.stringify({ app: "karsaathi", schemaVersion: 2, state: wrappedState }), /newer version/],
    ["future schema (wrapped state)", JSON.stringify({ app: "karsaathi", schemaVersion: 1, state: { ...wrappedState, schemaVersion: 2 } }), /newer version/]
  ];

  for (const [name, text, expected] of cases) {
    assert.throws(() => store.importBackup(text), expected, name);
    assert.equal(JSON.stringify(store.getState()), beforeState, name + ": state unchanged");
    assert.equal(storage.data.get(STORAGE_KEY), beforeStored, name + ": stored state unchanged");
    assert.equal(storage.data.get(SNAPSHOT_KEY), beforeSnaps, name + ": no snapshot added");
    assert.equal(storage.writes.length, beforeWrites, name + ": no writes at all");
  }
  assert.equal(store.snapshots().length, 1);
});

test("regression: wrapped backup missing years fails with a clear validation error, not a TypeError", () => {
  const { storage, store } = fresh();
  store.updateProfile({ name: "Keep" });
  const beforeState = JSON.stringify(store.getState());
  const beforeSnaps = storage.data.get(SNAPSHOT_KEY);
  const wrappedNoYears = JSON.stringify({
    app: "karsaathi",
    schemaVersion: 1,
    state: { schemaVersion: 1, settings: {} }
  });
  assert.throws(
    () => store.importBackup(wrappedNoYears),
    /missing tax-year data/,
    "malformed wrapped backup should use the validation message, not crash"
  );
  assert.equal(JSON.stringify(store.getState()), beforeState);
  assert.equal(storage.data.get(SNAPSHOT_KEY), beforeSnaps);
});

test("future stored schemaVersion loads default read-only: snapshots readable, export/delete/mutators refused, raw untouched", () => {
  const futureRaw = JSON.stringify({ ...defaultState(), schemaVersion: 2, activeTaxYear: "2025-26" });
  const storedSnapshots = [{ id: "snap_future", at: stamp(0), reason: "Existing snapshot", state: defaultState() }];
  const snapshotsRaw = JSON.stringify(storedSnapshots);
  const storage = memoryStorage({ [STORAGE_KEY]: futureRaw, [SNAPSHOT_KEY]: snapshotsRaw });
  const store = createStore({ storage, now: makeClock() });

  assert.equal(store.readOnly, true);
  assert.match(store.loadWarning, /newer version/i);
  assert.match(store.loadWarning, /read-only/i);
  assert.deepEqual(store.getState(), defaultState(), "future data is not parsed as v1; default shown");
  assert.equal(storage.data.get(STORAGE_KEY), futureRaw, "raw future state is not overwritten on load");
  assert.equal(storage.data.get(SNAPSHOT_KEY), snapshotsRaw, "raw snapshots are not overwritten on load");
  assert.deepEqual(store.snapshots(), storedSnapshots, "stored snapshots remain readable in read-only mode");

  const validBackup = fresh().store.exportBackup();
  const writesBefore = storage.writes.length;
  for (const [label, fn] of [
    ["updateProfile", () => store.updateProfile({ name: "A" })],
    ["updateSettingsUi", () => store.updateSettingsUi({ theme: "dark" })],
    ["setActiveYear", () => store.setActiveYear("2025-26")],
    ["createSnapshot", () => store.createSnapshot("x")],
    ["restoreSnapshot", () => store.restoreSnapshot("snap_future")],
    ["deleteSnapshot", () => store.deleteSnapshot("snap_future")],
    ["resetYear", () => store.resetYear("2026-27")],
    ["resetAll", () => store.resetAll()],
    ["importBackup", () => store.importBackup(validBackup)]
  ]) {
    assert.throws(fn, /read-only/i, label + " refused in read-only mode");
  }
  assert.throws(
    () => store.exportBackup(),
    /newer version[\s\S]*before exporting/i,
    "exportBackup refused with a clear newer-version error in read-only mode"
  );
  assert.equal(storage.data.get(STORAGE_KEY), futureRaw, "raw future state still intact after refused writes");
  assert.equal(storage.data.get(SNAPSHOT_KEY), snapshotsRaw, "snapshots untouched after refused delete/mutators");
  assert.equal(storage.writes.length, writesBefore, "no writes at all in read-only mode");
  assert.deepEqual(store.getState(), defaultState());
  assert.deepEqual(store.snapshots(), storedSnapshots);
});

test("theme updates persist, reload and reject unknown values", () => {
  const { storage, store } = fresh();
  for (const theme of THEMES) {
    store.updateSettingsUi({ theme });
    assert.equal(stored(storage).settings.ui.theme, theme);
    assert.equal(store.getState().settings.ui.theme, theme);
  }
  const reloaded = createStore({ storage, now: makeClock() });
  assert.equal(reloaded.getState().settings.ui.theme, THEMES.at(-1));

  const before = JSON.stringify(reloaded.getState());
  const writes = storage.writes.length;
  for (const bad of ["neon", "", null, 1, false, "DARK"]) {
    assert.throws(() => reloaded.updateSettingsUi({ theme: bad }), /Unknown theme/, "theme " + JSON.stringify(bad));
  }
  assert.throws(() => reloaded.updateSettingsUi(null), /must be an object/);
  assert.throws(() => reloaded.updateSettingsUi([]), /must be an object/);
  assert.equal(JSON.stringify(reloaded.getState()), before);
  assert.equal(storage.writes.length, writes, "rejected theme updates never persist");
});
