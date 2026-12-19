/* KarSaathi app shell: boots the store, routes hash views and wires delegated events. */

import { store } from "./state.js";
import { SECONDARY_KEYS, parseRoute } from "./router.js";
import {
  AGE_BANDS,
  RESIDENTIAL_STATUSES,
  TAX_YEARS,
  initialsOf,
  labelOf,
  todayISO,
  yearMeta
} from "./ui/format.js";
import {
  clearFieldError,
  confirmDialog,
  download,
  esc,
  fieldError,
  icon,
  toast
} from "./ui/components.js";
import { getCachedRules, loadRules } from "./rules.js";
import * as dashboardView from "./views/dashboard.js";
import * as settingsView from "./views/settings.js";
import * as inbuildView from "./views/inbuild.js";

const VIEWS = { dashboard: dashboardView, settings: settingsView };
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const rulesErrors = new Map();
const rulesLoading = new Set();
const THEME_LABELS = { auto: "Auto", light: "Light", dark: "Dark" };

const media =
  typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

function otherYear(taxYear) {
  return TAX_YEARS.find((ty) => ty !== taxYear) || TAX_YEARS[0];
}

function prefersDark() {
  return Boolean(media && media.matches);
}

function resolveTheme(pref) {
  return pref === "dark" || (pref === "auto" && prefersDark()) ? "dark" : "light";
}

function applyTheme() {
  const pref = store.getState().settings.ui.theme;
  const resolved = resolveTheme(pref);
  document.documentElement.dataset.theme = resolved;
  const nextLabel = resolved === "dark" ? "light" : "dark";
  document.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
    btn.setAttribute("aria-label", "Switch to " + nextLabel + " appearance");
    btn.setAttribute("title", "Switch to " + nextLabel + " appearance");
  });
}

function markNav(routeKey) {
  document.querySelectorAll("[data-route]").forEach((link) => {
    const key = link.getAttribute("data-route");
    const active = key === routeKey || (key === "more" && SECONDARY_KEYS.includes(routeKey));
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function rulesNoteFor(rules) {
  return rules ? rules.rulesVersion + (rules.status === "tbc" ? " · tbc" : "") : "";
}

function updateRulesFooter() {
  const el = document.getElementById("rules-label");
  if (!el) return;
  const ty = store.getState().activeTaxYear;
  const rules = getCachedRules(ty);
  if (rules) {
    el.textContent = "Rules: " + rules.rulesVersion + (rules.status === "tbc" ? " · tbc (not yet verified)" : " · verified");
  } else if (rulesErrors.has(ty)) {
    el.textContent = "Rules: ty-" + ty + ".json could not be loaded";
  } else {
    el.textContent = "Rules: loading ty-" + ty + ".json…";
  }
}

function updateRulesNote() {
  const ty = store.getState().activeTaxYear;
  const rules = getCachedRules(ty);
  const note = rules ? rulesNoteFor(rules) : rulesErrors.has(ty) ? "rules unavailable" : "rules pending";
  document.querySelectorAll("[data-rules-note]").forEach((el) => {
    el.textContent = note;
  });
}

function ensureRules() {
  const ty = store.getState().activeTaxYear;
  if (getCachedRules(ty) || rulesErrors.has(ty) || rulesLoading.has(ty)) return;
  rulesLoading.add(ty);
  loadRules(ty)
    .then(() => {
      if (store.getState().activeTaxYear === ty) {
        updateRulesFooter();
        updateRulesNote();
      }
    })
    .catch((err) => {
      rulesErrors.set(ty, err && err.message ? err.message : "load failed");
      if (store.getState().activeTaxYear === ty) {
        updateRulesFooter();
        updateRulesNote();
      }
    })
    .finally(() => {
      rulesLoading.delete(ty);
    });
}

function renderNotice() {
  const el = document.getElementById("app-notice");
  if (!el) return;
  if (store.loadWarning) {
    el.textContent = store.loadWarning;
    el.hidden = false;
  } else {
    el.textContent = "";
    el.hidden = true;
  }
}

function renderProfileChip(state) {
  const chip = document.getElementById("profile-chip");
  if (!chip) return;
  const profile = state.settings.profile;
  const name = profile.name || "Set up profile";
  const sub = profile.name
    ? labelOf(AGE_BANDS, profile.ageBand) + " · " + labelOf(RESIDENTIAL_STATUSES, profile.residentialStatus)
    : "Name, age band & PAN";
  chip.setAttribute("aria-label", "Open profile settings: " + name);
  chip.innerHTML =
    '<span class="avatar" aria-hidden="true">' + esc(initialsOf(profile.name)) + "</span>" +
    '<span class="profile-meta"><span class="profile-name">' + esc(name) + '</span><span class="profile-sub">' + esc(sub) + "</span></span>" +
    icon("chevron-right");
}

function renderChrome(route, state, meta) {
  document.title = route.label + " · KarSaathi";
  document.querySelectorAll("[data-year-label]").forEach((el) => {
    el.textContent = meta.chip;
  });
  const nextChip = yearMeta(otherYear(state.activeTaxYear)).chip;
  document.querySelectorAll('[data-action="switch-year"]').forEach((btn) => {
    btn.setAttribute("aria-label", "Tax year " + meta.chip + ". Switch to " + nextChip);
  });
  renderProfileChip(state);
  applyTheme();
  updateRulesFooter();
  updateRulesNote();
}

function render() {
  const route = parseRoute(location.hash);
  const state = store.getState();
  const meta = yearMeta(state.activeTaxYear);
  const view = VIEWS[route.key] || inbuildView;
  const ctx = {
    key: route.key,
    rules: getCachedRules(state.activeTaxYear),
    snapshots: store.snapshots(),
    readOnly: store.readOnly
  };
  const main = document.getElementById("main");
  if (!main) return;
  main.innerHTML = view.render(state, ctx);
  markNav(route.key);
  renderChrome(route, state, meta);
  ensureRules();
}

function rerender() {
  const active = document.activeElement;
  const id = active && active.id ? active.id : "";
  render();
  let el = id ? document.getElementById(id) : null;
  if (!el || el.hidden) el = document.querySelector("#main h1");
  if (el && typeof el.focus === "function") el.focus({ preventScroll: true });
}

async function run(fn) {
  try {
    await fn();
  } catch (err) {
    toast(err && err.message ? err.message : "Something went wrong.", "error");
  }
}

function switchYear(taxYear) {
  if (!TAX_YEARS.includes(taxYear)) return;
  store.setActiveYear(taxYear);
  rulesErrors.delete(taxYear); // retry a previously failed rules load for this year
  rerender();
  toast("Switched to " + yearMeta(taxYear).chip + ".", "success", 2600);
}

/* ---------- delegated clicks ---------- */
document.addEventListener("click", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  if (target.closest(".skip-link")) {
    event.preventDefault();
    const main = document.getElementById("main");
    if (main) main.focus();
    return;
  }

  const actionEl = target.closest("[data-action]");
  if (!actionEl) return;
  const action = actionEl.getAttribute("data-action");

  if (action === "switch-year") {
    run(() => switchYear(otherYear(store.getState().activeTaxYear)));
    return;
  }
  if (action === "set-year") {
    run(() => switchYear(actionEl.getAttribute("data-year")));
    return;
  }
  if (action === "toggle-theme") {
    run(() => {
      const pref = store.getState().settings.ui.theme;
      const next = resolveTheme(pref) === "dark" ? "light" : "dark";
      store.updateSettingsUi({ theme: next });
      applyTheme();
      rerender();
      toast("Appearance: " + THEME_LABELS[next] + ".", "success", 2000);
    });
    return;
  }
  if (action === "backup-export") {
    run(() => {
      download("karsaathi-backup-" + todayISO() + ".json", store.exportBackup(), "application/json");
      toast("Backup downloaded. It leaves out Sheet fields and your masked PAN.", "success", 4200);
    });
    return;
  }
  if (action === "backup-import") {
    const input = document.getElementById("backup-file");
    if (input) {
      input.value = "";
      input.click();
    }
    return;
  }
  if (action === "snapshot-take") {
    run(() => {
      store.createSnapshot("Manual snapshot");
      rerender();
      toast("Snapshot saved.", "success", 2600);
    });
    return;
  }
  if (action === "snapshot-restore") {
    run(async () => {
      const id = actionEl.getAttribute("data-id");
      const ok = await confirmDialog({
        title: "Restore this snapshot?",
        message: "Current data is saved to a new snapshot first. Sheet fields and your masked PAN stay as they are now.",
        confirmLabel: "Restore snapshot"
      });
      if (!ok) return;
      store.restoreSnapshot(id);
      applyTheme();
      rerender();
      toast("Snapshot restored.", "success", 2600);
    });
    return;
  }
  if (action === "snapshot-delete") {
    run(async () => {
      const id = actionEl.getAttribute("data-id");
      const ok = await confirmDialog({
        title: "Delete this snapshot?",
        message: "The snapshot is removed from this browser. Your current data is not changed.",
        confirmLabel: "Delete snapshot",
        danger: true
      });
      if (!ok) return;
      const removed = store.deleteSnapshot(id);
      rerender();
      toast(removed ? "Snapshot deleted." : "That snapshot was already gone.", removed ? "success" : "info", 2600);
    });
    return;
  }
  if (action === "reset-year") {
    run(async () => {
      const ty = store.getState().activeTaxYear;
      const meta = yearMeta(ty);
      const ok = await confirmDialog({
        title: "Reset " + meta.short + " data?",
        message: "Clears income, trades, deductions and taxes for " + meta.title + " only. Profile, the other year and snapshots stay. A snapshot is taken first.",
        confirmLabel: "Reset year",
        danger: true
      });
      if (!ok) return;
      store.resetYear(ty);
      rerender();
      toast(meta.short + " data reset. A snapshot holds the previous state.", "success", 4200);
    });
    return;
  }
  if (action === "reset-all") {
    run(async () => {
      const ok = await confirmDialog({
        title: "Reset everything?",
        message: "Clears both tax years and settings in this browser, including Sheet fields and masked PAN. Snapshots stay, and a snapshot is taken first.",
        confirmLabel: "Reset all",
        danger: true
      });
      if (!ok) return;
      store.resetAll();
      applyTheme();
      rerender();
      toast("Everything reset. A snapshot holds the previous state.", "success", 4200);
    });
  }
});

/* ---------- profile form ---------- */
document.addEventListener("submit", (event) => {
  const form = event.target instanceof Element ? event.target.closest('form[data-form="profile"]') : null;
  if (!form) return;
  event.preventDefault();
  run(() => {
    const nameInput = form.elements.namedItem("name");
    const panInput = form.elements.namedItem("pan");
    const clearInput = form.elements.namedItem("panClear");
    const ageInput = form.elements.namedItem("ageBand");
    const statusInput = form.elements.namedItem("residentialStatus");

    const patch = {
      name: nameInput && typeof nameInput.value === "string" ? nameInput.value : "",
      ageBand: ageInput ? ageInput.value : "lt60",
      residentialStatus: statusInput ? statusInput.value : "resident"
    };

    const rawPan = panInput ? panInput.value.replace(/\s+/g, "").toUpperCase() : "";
    if (rawPan) {
      if (!PAN_RE.test(rawPan)) {
        fieldError(panInput, "PAN should be 10 characters: 5 letters, 4 digits, then 1 letter (for example ABCDE1234F).");
        panInput.focus();
        return;
      }
      clearFieldError(panInput);
      patch.pan = rawPan;
    } else if (clearInput && clearInput.checked) {
      clearFieldError(panInput);
      patch.pan = "";
    }

    store.updateProfile(patch);
    rerender();
    toast("Profile saved.", "success", 2600);
  });
});

/* ---------- theme radios + backup file ---------- */
document.addEventListener("change", (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  if (target.matches('input[data-form="theme"]')) {
    run(() => {
      const value = target.value;
      store.updateSettingsUi({ theme: value });
      applyTheme();
      toast("Appearance: " + (THEME_LABELS[value] || value) + ".", "success", 2000);
    });
    return;
  }

  if (target.id === "backup-file") {
    const file = target.files && target.files[0];
    target.value = "";
    if (!file) return;
    run(async () => {
      let text;
      try {
        text = await file.text();
      } catch (e) {
        throw new Error("Could not read that file. Try choosing it again.");
      }
      const ok = await confirmDialog({
        title: "Import this backup?",
        message: "Everything in this browser is replaced by the backup. A snapshot of the current data is taken first; Sheet fields and your masked PAN stay on this device and are never imported.",
        confirmLabel: "Import backup",
        danger: true
      });
      if (!ok) return;
      store.importBackup(text);
      applyTheme();
      rerender();
      toast("Backup imported. A snapshot holds the previous state.", "success", 4200);
    });
  }
});

/* ---------- routing ---------- */
window.addEventListener("hashchange", () => {
  render();
  window.scrollTo(0, 0);
  const main = document.getElementById("main");
  if (main) main.focus({ preventScroll: true });
});

function boot() {
  applyTheme();
  if (media) {
    const onMediaChange = () => {
      if (store.getState().settings.ui.theme === "auto") applyTheme();
    };
    if (typeof media.addEventListener === "function") media.addEventListener("change", onMediaChange);
    else if (typeof media.addListener === "function") media.addListener(onMediaChange);
  }
  renderNotice();
  render();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
