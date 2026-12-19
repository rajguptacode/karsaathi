/* KarSaathi local-first state store. Pure ES module: inject storage + clock in tests; default
   export `store` uses the browser's localStorage. All mutators validate, commit atomically,
   and take snapshots before destructive actions. Secrets (settings.sheets and
   settings.profile.panMasked) never enter snapshots or backups. */

export const STORAGE_KEY = "ks.state.v1";
export const SNAPSHOT_KEY = "ks.snapshots.v1";
export const SCHEMA_VERSION = 1;
export const MAX_SNAPSHOTS = 4;
export const TAX_YEARS = ["2025-26", "2026-27"];
export const AGE_BANDS = ["lt60", "60to79", "80plus"];
export const RESIDENTIAL_STATUSES = ["resident", "nonResident"];
export const THEMES = ["auto", "light", "dark"];

const TRADE_SOURCES = ["manual", "tradebook", "onesuq-report", "mixed"];
const PRESUMPTIVE_SCHEMES = ["44AD", "44ADA", "44AE"];
const PAN_RAW = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const PAN_MASKED = /^[A-Z]{5}•{4}[A-Z]$/;

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));
const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const moneyOrNull = (v) => (Number.isSafeInteger(v) ? v : null);
const objectsOnly = (v) => (Array.isArray(v) ? clone(v.filter(isPlainObject)) : []);

function emptySheets() {
  return { url: "", token: "", lastSyncAt: "" };
}

function scrubState(source) {
  const copy = clone(source);
  copy.settings.sheets = emptySheets();
  copy.settings.profile.panMasked = "";
  return copy;
}

export function defaultYear(profile = {}) {
  return {
    profileSnapshot: {
      ageBand: AGE_BANDS.includes(profile.ageBand) ? profile.ageBand : "lt60",
      residentialStatus: RESIDENTIAL_STATUSES.includes(profile.residentialStatus) ? profile.residentialStatus : "resident"
    },
    salary: [],
    houseProperties: [],
    otherIncome: [],
    deductions: [],
    taxesPaid: { tds: [], tcs: [], advance: [], selfAssessment: 0 },
    trades: {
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
    reconciliation: { salary: null, interest: null, dividend: null, tds: null, source: "AIS" },
    broughtForward: { stcl: [], ltcl: [], speculative: [], nonSpeculative: [], houseProperty: [] },
    notes: [],
    reviewDismissed: {}
  };
}

export function defaultState() {
  const profile = { name: "", ageBand: "lt60", residentialStatus: "resident", panMasked: "" };
  return {
    schemaVersion: SCHEMA_VERSION,
    activeTaxYear: "2026-27",
    settings: { profile, sheets: emptySheets(), ui: { theme: "auto" } },
    years: {
      "2025-26": defaultYear(profile),
      "2026-27": defaultYear(profile)
    }
  };
}

function normalizeYear(raw, profile) {
  const base = defaultYear(profile);
  if (!isPlainObject(raw)) return base;
  const snap = isPlainObject(raw.profileSnapshot) ? raw.profileSnapshot : {};
  const taxes = isPlainObject(raw.taxesPaid) ? raw.taxesPaid : {};
  const trades = isPlainObject(raw.trades) ? raw.trades : {};
  const manual = isPlainObject(trades.manual) ? trades.manual : {};
  const presumptive = isPlainObject(manual.presumptive) ? manual.presumptive : {};
  const rec = isPlainObject(raw.reconciliation) ? raw.reconciliation : {};
  const bf = isPlainObject(raw.broughtForward) ? raw.broughtForward : {};

  return {
    profileSnapshot: {
      ageBand: AGE_BANDS.includes(snap.ageBand) ? snap.ageBand : base.profileSnapshot.ageBand,
      residentialStatus: RESIDENTIAL_STATUSES.includes(snap.residentialStatus) ? snap.residentialStatus : base.profileSnapshot.residentialStatus
    },
    salary: objectsOnly(raw.salary),
    houseProperties: objectsOnly(raw.houseProperties),
    otherIncome: objectsOnly(raw.otherIncome),
    deductions: objectsOnly(raw.deductions),
    taxesPaid: {
      tds: objectsOnly(taxes.tds),
      tcs: objectsOnly(taxes.tcs),
      advance: objectsOnly(taxes.advance),
      selfAssessment: moneyOrNull(taxes.selfAssessment) ?? 0
    },
    trades: {
      source: TRADE_SOURCES.includes(trades.source) ? trades.source : "manual",
      imports: objectsOnly(trades.imports),
      legs: objectsOnly(trades.legs),
      onesuqReport: isPlainObject(trades.onesuqReport) ? clone(trades.onesuqReport) : null,
      manual: {
        intradayPnl: moneyOrNull(manual.intradayPnl),
        fnoPnl: moneyOrNull(manual.fnoPnl),
        fnoTurnover: moneyOrNull(manual.fnoTurnover),
        presumptive: {
          enabled: presumptive.enabled === true,
          scheme: PRESUMPTIVE_SCHEMES.includes(presumptive.scheme) ? presumptive.scheme : "44ADA",
          receipts: moneyOrNull(presumptive.receipts)
        }
      }
    },
    reconciliation: {
      salary: moneyOrNull(rec.salary),
      interest: moneyOrNull(rec.interest),
      dividend: moneyOrNull(rec.dividend),
      tds: moneyOrNull(rec.tds),
      source: text(rec.source, 40) || "AIS"
    },
    broughtForward: {
      stcl: objectsOnly(bf.stcl),
      ltcl: objectsOnly(bf.ltcl),
      speculative: objectsOnly(bf.speculative),
      nonSpeculative: objectsOnly(bf.nonSpeculative),
      houseProperty: objectsOnly(bf.houseProperty)
    },
    notes: Array.isArray(raw.notes) ? clone(raw.notes) : [],
    reviewDismissed: isPlainObject(raw.reviewDismissed) ? clone(raw.reviewDismissed) : {}
  };
}

/** Validate + fill defaults for a current-schema state object. Throws on wrong shape/version. */
export function normalizeState(raw) {
  if (!isPlainObject(raw)) throw new Error("State must be an object.");
  if (raw.schemaVersion !== SCHEMA_VERSION) throw new Error("Unsupported schemaVersion " + raw.schemaVersion + ".");
  if (!isPlainObject(raw.settings) || !isPlainObject(raw.years)) throw new Error("Not a KarSaathi state.");

  const s = raw.settings;
  const p = isPlainObject(s.profile) ? s.profile : {};
  const profile = {
    name: text(p.name, 80).trim(),
    ageBand: AGE_BANDS.includes(p.ageBand) ? p.ageBand : "lt60",
    residentialStatus: RESIDENTIAL_STATUSES.includes(p.residentialStatus) ? p.residentialStatus : "resident",
    panMasked: PAN_MASKED.test(String(p.panMasked || "")) ? String(p.panMasked) : ""
  };
  const sh = isPlainObject(s.sheets) ? s.sheets : {};
  const ui = isPlainObject(s.ui) ? s.ui : {};

  const years = {};
  for (const taxYear of TAX_YEARS) years[taxYear] = normalizeYear(raw.years[taxYear], profile);

  return {
    schemaVersion: SCHEMA_VERSION,
    activeTaxYear: TAX_YEARS.includes(raw.activeTaxYear) ? raw.activeTaxYear : "2026-27",
    settings: {
      profile,
      sheets: { url: text(sh.url, 2048), token: text(sh.token, 512), lastSyncAt: text(sh.lastSyncAt, 40) },
      ui: { theme: THEMES.includes(ui.theme) ? ui.theme : "auto" }
    },
    years
  };
}

/** Validate a backup JSON string, returning a normalized state with secrets stripped. */
export function parseBackup(backupText) {
  if (typeof backupText !== "string" || !backupText.trim()) throw new Error("This file is empty.");
  let raw;
  try {
    raw = JSON.parse(backupText);
  } catch (e) {
    throw new Error("This file is not valid JSON.");
  }
  let candidate;
  if (isPlainObject(raw) && raw.app === "karsaathi" && isPlainObject(raw.state)) {
    candidate = raw.state;
    if (Number.isSafeInteger(raw.schemaVersion) && raw.schemaVersion > SCHEMA_VERSION) {
      throw new Error("This backup was made with a newer version of KarSaathi (schema v" + raw.schemaVersion + "). It can't be imported here.");
    }
  } else if (isPlainObject(raw) && isPlainObject(raw.years) && isPlainObject(raw.settings) && raw.schemaVersion !== undefined) {
    candidate = raw;
  } else {
    throw new Error("This isn't a KarSaathi backup. Choose a JSON file downloaded from Settings → Backups.");
  }
  if (Number.isSafeInteger(candidate.schemaVersion) && candidate.schemaVersion > SCHEMA_VERSION) {
    throw new Error("This backup was made with a newer version of KarSaathi (schema v" + candidate.schemaVersion + "). It can't be imported here.");
  }
  if (candidate.schemaVersion !== SCHEMA_VERSION) {
    throw new Error("This backup has an unsupported format (schemaVersion " + candidate.schemaVersion + ").");
  }
  if (!isPlainObject(candidate.years) || !TAX_YEARS.every((ty) => isPlainObject(candidate.years[ty]))) {
    throw new Error("This backup is missing tax-year data for " + TAX_YEARS.join(" or ") + ".");
  }
  const next = normalizeState(candidate);
  next.settings.sheets = emptySheets(); // never import Sheet URL/token
  next.settings.profile.panMasked = ""; // never import PAN, even masked
  return next;
}

function browserStorage() {
  try {
    if (typeof localStorage === "undefined") return null;
    const probe = "__ks_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch (e) {
    return null;
  }
}

export function createStore({ storage = browserStorage(), now = () => new Date().toISOString() } = {}) {
  let state = defaultState();
  let loadWarning = null;
  let readOnly = false;
  let seq = 0;

  function keepCorruptRaw(raw) {
    try {
      storage.setItem("ks.state.corrupt." + Date.now(), raw);
    } catch (e) {}
  }

  function load() {
    state = defaultState();
    loadWarning = null;
    readOnly = false;
    if (!storage) {
      loadWarning = "Local storage is unavailable in this browser. Changes won't survive a reload — export a backup.";
      return;
    }
    let raw;
    try {
      raw = storage.getItem(STORAGE_KEY);
    } catch (e) {
      loadWarning = "Local storage is blocked by this browser. Changes won't survive a reload.";
      return;
    }
    if (raw == null) return;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      keepCorruptRaw(raw);
      loadWarning = "Saved data could not be read (invalid JSON). A copy was kept in this browser; you are seeing a clean start.";
      return;
    }
    if (!isPlainObject(parsed)) {
      keepCorruptRaw(raw);
      loadWarning = "Saved data could not be read. A copy was kept in this browser; you are seeing a clean start.";
      return;
    }
    if (Number.isSafeInteger(parsed.schemaVersion) && parsed.schemaVersion > SCHEMA_VERSION) {
      readOnly = true;
      loadWarning = "Saved data was written by a newer version of KarSaathi (schema v" + parsed.schemaVersion + "). This browser copy is read-only and left untouched — update the app to open it.";
      return;
    }
    try {
      state = normalizeState(parsed);
    } catch (e) {
      keepCorruptRaw(raw);
      loadWarning = "Saved data could not be read. A copy was kept in this browser; you are seeing a clean start.";
    }
  }

  function assertWritable() {
    if (readOnly) throw new Error("Saved data is from a newer version of KarSaathi, so this copy is read-only.");
    if (!storage) throw new Error("Local storage is unavailable in this browser. Changes can't be saved.");
  }

  function commit(next) {
    assertWritable();
    const prev = state;
    state = next;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      state = prev;
      throw new Error("Could not save to this browser (storage may be full). Export a backup first.");
    }
  }

  function snapshots() {
    if (!storage) return [];
    let list;
    try {
      const raw = storage.getItem(SNAPSHOT_KEY);
      list = raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
    if (!Array.isArray(list)) return [];
    return list
      .filter((s) => isPlainObject(s) && typeof s.id === "string" && typeof s.at === "string" && typeof s.reason === "string" && isPlainObject(s.state))
      .map((s) => ({ id: s.id, at: s.at, reason: s.reason, state: s.state }));
  }

  function writeSnapshots(list) {
    try {
      storage.setItem(SNAPSHOT_KEY, JSON.stringify(list));
    } catch (e) {
      throw new Error("Could not save snapshots in this browser (storage may be full).");
    }
  }

  function makeSnapshotId() {
    seq += 1;
    return "snap_" + Date.now().toString(36) + "_" + seq.toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function createSnapshot(reason) {
    assertWritable();
    const label = (typeof reason === "string" && reason.trim() ? reason.trim() : "Snapshot").slice(0, 120);
    const item = { id: makeSnapshotId(), at: now(), reason: label, state: scrubState(state) };
    const list = snapshots();
    list.unshift(item);
    writeSnapshots(list.slice(0, MAX_SNAPSHOTS));
    return item.id;
  }

  load();

  return {
    getState: () => state,
    getYear: (taxYear) => (TAX_YEARS.includes(taxYear) ? state.years[taxYear] : null),
    getActiveYear: () => state.years[state.activeTaxYear],
    get loadWarning() { return loadWarning; },
    get readOnly() { return readOnly; },
    snapshots,

    setActiveYear(taxYear) {
      if (!TAX_YEARS.includes(taxYear)) throw new Error("Unknown tax year: " + taxYear);
      if (state.activeTaxYear === taxYear) return;
      const next = clone(state);
      next.activeTaxYear = taxYear;
      commit(next);
    },

    updateProfile(patch) {
      assertWritable();
      if (!isPlainObject(patch)) throw new Error("Profile update must be an object.");
      const next = clone(state);
      const profile = next.settings.profile;

      if (patch.name !== undefined) {
        if (typeof patch.name !== "string") throw new Error("Name must be text.");
        if (patch.name.trim().length > 80) throw new Error("Name is too long (80 characters max).");
        profile.name = patch.name.trim();
      }
      if (patch.ageBand !== undefined) {
        if (!AGE_BANDS.includes(patch.ageBand)) throw new Error("Unknown age band: " + patch.ageBand);
        profile.ageBand = patch.ageBand;
      }
      if (patch.residentialStatus !== undefined) {
        if (!RESIDENTIAL_STATUSES.includes(patch.residentialStatus)) throw new Error("Unknown residential status: " + patch.residentialStatus);
        profile.residentialStatus = patch.residentialStatus;
      }
      if (patch.pan !== undefined) {
        if (typeof patch.pan !== "string") throw new Error("PAN must be text.");
        const pan = patch.pan.replace(/\s+/g, "").toUpperCase();
        if (!pan) {
          profile.panMasked = "";
        } else {
          if (!PAN_RAW.test(pan)) throw new Error("PAN should be 10 characters: 5 letters, 4 digits, then 1 letter (for example ABCDE1234F).");
          profile.panMasked = pan.slice(0, 5) + "••••" + pan.slice(9);
        }
      }

      for (const taxYear of TAX_YEARS) {
        next.years[taxYear].profileSnapshot = {
          ageBand: profile.ageBand,
          residentialStatus: profile.residentialStatus
        };
      }
      commit(next);
    },

    updateSettingsUi(patch) {
      assertWritable();
      if (!isPlainObject(patch)) throw new Error("Settings update must be an object.");
      if (patch.theme !== undefined && !THEMES.includes(patch.theme)) throw new Error("Unknown theme: " + patch.theme);
      const next = clone(state);
      if (patch.theme !== undefined) next.settings.ui.theme = patch.theme;
      commit(next);
    },

    createSnapshot,

    restoreSnapshot(id) {
      assertWritable();
      const item = snapshots().find((s) => s.id === id);
      if (!item) throw new Error("That snapshot no longer exists.");
      let restored;
      try {
        restored = normalizeState(Object.assign({}, item.state, { schemaVersion: SCHEMA_VERSION }));
      } catch (e) {
        throw new Error("That snapshot could not be read.");
      }
      restored.settings.sheets = clone(state.settings.sheets); // device secrets stay on this device
      restored.settings.profile.panMasked = state.settings.profile.panMasked; // snapshots never hold PAN
      createSnapshot("Before restoring a snapshot");
      commit(restored);
    },

    deleteSnapshot(id) {
      assertWritable();
      const list = snapshots();
      const kept = list.filter((s) => s.id !== id);
      if (kept.length === list.length) return false;
      if (!storage) return false;
      writeSnapshots(kept);
      return true;
    },

    resetYear(taxYear) {
      assertWritable();
      if (!TAX_YEARS.includes(taxYear)) throw new Error("Unknown tax year: " + taxYear);
      createSnapshot("Before resetting " + taxYear);
      const next = clone(state);
      next.years[taxYear] = defaultYear(next.settings.profile);
      commit(next);
    },

    resetAll() {
      assertWritable();
      createSnapshot("Before resetting everything");
      commit(defaultState());
    },

    exportBackup() {
      if (readOnly) {
        throw new Error("Saved data is from a newer version of KarSaathi. Update the app before exporting.");
      }
      return JSON.stringify({
        app: "karsaathi",
        kind: "backup",
        schemaVersion: SCHEMA_VERSION,
        exportedAt: now(),
        state: scrubState(state)
      }, null, 2);
    },

    importBackup(backupText) {
      assertWritable();
      const next = parseBackup(backupText); // validate before snapshot/change
      next.settings.sheets = clone(state.settings.sheets); // current device's Sheet fields stay here
      next.settings.profile.panMasked = state.settings.profile.panMasked; // current masked PAN stays here
      createSnapshot("Before importing a backup");
      commit(next);
    }
  };
}

/** Browser store used by the app; tests use createStore({ storage, now }). */
export const store = createStore();
