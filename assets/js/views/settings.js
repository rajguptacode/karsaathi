/* Settings — Phase 1 functional: profile, tax year summary, appearance, backups, snapshots, reset. */

import { esc, icon, pageHead } from "../ui/components.js";
import { AGE_BANDS, RESIDENTIAL_STATUSES, THEMES, TAX_YEARS, formatDateTime, yearMeta } from "../ui/format.js";

const READ_ONLY_TITLE = "Read-only: saved data is from a newer version of KarSaathi";

function ro(readOnly) {
  return readOnly ? ' disabled title="' + READ_ONLY_TITLE + '"' : "";
}

function options(list, selected) {
  return list.map((o) => '<option value="' + esc(o.id) + '"' + (o.id === selected ? " selected" : "") + ">" + esc(o.label) + "</option>").join("");
}

function profileSection(profile, readOnly) {
  const masked = profile.panMasked;
  const dis = ro(readOnly);
  const panHint = masked
    ? "On file as " + masked + " (stored masked only). Leave blank to keep it."
    : "Optional. Stored masked only (ABCDE••••F), never in full, never in Sheet payloads.";
  return (
    '<form class="panel settings-section" data-form="profile" novalidate>' +
    '<div class="settings-section-head"><h2>Profile</h2><p>Used for age-band slabs and residency rules. Everything stays in this browser.</p></div>' +
    '<div class="field-row">' +
    '<div class="field"><label class="field-label" for="profile-name">Name <span class="optional">optional</span></label>' +
    '<input class="input" id="profile-name" name="name" type="text" maxlength="80" autocomplete="name" placeholder="e.g. Raj" value="' + esc(profile.name) + '"' + dis + ">" +
    '<p class="field-hint">Shown on the dashboard checklist and sidebar. No account is created.</p></div>' +
    '<div class="field"><label class="field-label" for="profile-pan">PAN <span class="optional">optional</span></label>' +
    '<input class="input" id="profile-pan" name="pan" type="text" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDE1234F" aria-describedby="pan-hint pan-error"' + dis + ">" +
    '<p class="field-hint" id="pan-hint">' + esc(panHint) + "</p>" +
    '<p class="field-error" id="pan-error" hidden></p>' +
    (masked
      ? '<label class="check"><input type="checkbox" name="panClear" id="pan-clear"' + dis + '><span class="check-copy">Remove the saved masked PAN</span></label>'
      : "") +
    "</div>" +
    "</div>" +
    '<div class="field-row">' +
    '<div class="field"><label class="field-label" for="profile-age">Age band</label>' +
    '<div class="select-wrap"><select class="input" id="profile-age" name="ageBand"' + dis + ">" + options(AGE_BANDS, profile.ageBand) + "</select>" + icon("chevron-down") + "</div>" +
    '<p class="field-hint">Old-regime exemption limits depend on age.</p></div>' +
    '<div class="field"><label class="field-label" for="profile-residence">Residential status</label>' +
    '<div class="select-wrap"><select class="input" id="profile-residence" name="residentialStatus"' + dis + ">" + options(RESIDENTIAL_STATUSES, profile.residentialStatus) + "</select>" + icon("chevron-down") + "</div>" +
    '<p class="field-hint">Non-resident tax rules are outside v1 scope.</p></div>' +
    "</div>" +
    '<div class="form-actions"><button class="btn btn-primary" type="submit"' + dis + ">" + icon("check") + "Save profile</button></div>" +
    "</form>"
  );
}

function yearSection(activeTaxYear, readOnly) {
  const dis = ro(readOnly);
  return (
    '<section class="panel settings-section" aria-labelledby="tax-year-title">' +
    '<div class="settings-section-head"><h2 id="tax-year-title">Tax year</h2><p>Both years keep separate data. Switch any time from the year chip in the header.</p></div>' +
    '<ul class="year-list">' +
    TAX_YEARS.slice().reverse().map((ty) => {
      const m = yearMeta(ty);
      const isActive = ty === activeTaxYear;
      return (
        '<li class="year-row' + (isActive ? " is-active" : "") + '">' +
        '<div class="year-row-copy"><strong>' + esc(m.title) + "</strong><span>" + esc(m.act) + " · " + esc(m.rulesFile) + "</span></div>" +
        (isActive
          ? '<span class="badge is-positive">' + icon("check") + "Active</span>"
          : '<button class="btn btn-secondary" type="button" data-action="set-year" data-year="' + esc(ty) + '"' + dis + ">" + icon("swap") + "Switch to " + esc(m.short) + "</button>") +
        "</li>"
      );
    }).join("") +
    "</ul>" +
    "</section>"
  );
}

function appearanceSection(theme, readOnly) {
  const dis = ro(readOnly);
  return (
    '<section class="panel settings-section" aria-labelledby="appearance-title">' +
    '<div class="settings-section-head"><h2 id="appearance-title">Appearance</h2><p>Auto follows your device\'s light or dark setting.</p></div>' +
    '<div class="field"><div class="seg" role="radiogroup" aria-labelledby="appearance-title">' +
    THEMES.map((t) => (
      '<label><input type="radio" name="theme" data-form="theme" value="' + esc(t.id) + '"' + (theme === t.id ? " checked" : "") + dis + ">" +
      "<span>" + icon(t.id === "auto" ? "refresh" : t.id === "light" ? "sun" : "moon") + esc(t.label) + "</span></label>"
    )).join("") +
    "</div></div>" +
    "</section>"
  );
}

function snapshotRow(item, readOnly) {
  const dis = ro(readOnly);
  return (
    '<li class="snapshot-row">' +
    '<div class="snapshot-copy"><strong>' + esc(item.reason) + "</strong><span>" + esc(formatDateTime(item.at)) + "</span></div>" +
    '<div class="snapshot-actions">' +
    '<button class="btn btn-secondary" type="button" data-action="snapshot-restore" data-id="' + esc(item.id) + '"' + dis + ">" + icon("refresh") + "Restore</button>" +
    '<button class="btn btn-danger" type="button" data-action="snapshot-delete" data-id="' + esc(item.id) + '" aria-label="Delete snapshot: ' + esc(item.reason) + '"' + dis + ">" + icon("trash") + "Delete</button>" +
    "</div></li>"
  );
}

function backupSection(activeTaxYear, snapshots, readOnly) {
  const m = yearMeta(activeTaxYear);
  const dis = ro(readOnly);
  const list = snapshots.length
    ? '<ul class="snapshot-list">' + snapshots.map((item) => snapshotRow(item, readOnly)).join("") + "</ul>"
    : '<p class="manage-empty">No snapshots yet. One is taken automatically before an import, restore or reset.</p>';
  return (
    '<section class="panel settings-section" aria-labelledby="backup-title">' +
    '<div class="settings-section-head"><h2 id="backup-title">Backups &amp; snapshots</h2><p>A JSON download is your safety net; snapshots cover quick undo in this browser (up to 4, oldest dropped).</p></div>' +
    (readOnly
      ? '<p class="settings-inline-note">This browser copy is read-only because it was saved by a newer version of KarSaathi. Buttons that change data or export are disabled.</p>'
      : "") +
    '<div class="settings-row"><div class="settings-row-copy"><strong>Download JSON backup</strong><span>Profile name, age band, residency, both tax years and appearance. Sheet URL, token and masked PAN are deliberately left out.</span></div>' +
    '<div class="settings-row-action"><button class="btn btn-secondary" type="button" data-action="backup-export"' + dis + ">" + icon("download") + "Download backup</button></div></div>" +
    '<div class="settings-row"><div class="settings-row-copy"><strong>Import a JSON backup</strong><span>Replaces both tax years and settings from the file. A snapshot is taken first; your current browser\'s Sheet URL, token and masked PAN stay on this device.</span></div>' +
    '<div class="settings-row-action"><button class="btn btn-secondary" type="button" data-action="backup-import"' + dis + ">" + icon("upload") + "Choose file</button>" +
    '<input type="file" id="backup-file" accept=".json,application/json" hidden></div></div>' +
    '<div class="snapshot-head"><h3>Snapshots in this browser</h3><button class="btn btn-secondary" type="button" data-action="snapshot-take"' + dis + ">" + icon("copy") + "Take snapshot</button></div>" +
    list +
    '<p class="settings-inline-note">Snapshots never contain your Sheet URL, token or masked PAN. Clearing this browser\'s site data removes state, snapshots and settings together — download a backup first.</p>' +
    '<div class="divider" role="presentation"></div>' +
    '<div class="settings-row"><div class="settings-row-copy"><strong>Reset ' + esc(m.short) + " data</strong><span>Clears income, trades, deductions and taxes for " + esc(m.title) + " only. Profile and snapshots stay. A snapshot is taken first.</span></div>" +
    '<div class="settings-row-action"><button class="btn btn-danger" type="button" data-action="reset-year"' + dis + ">" + icon("refresh") + "Reset year</button></div></div>" +
    '<div class="settings-row"><div class="settings-row-copy"><strong>Reset everything</strong><span>Clears both tax years and settings in this browser, including any saved Sheet fields. Snapshots stay. A snapshot is taken first.</span></div>' +
    '<div class="settings-row-action"><button class="btn btn-danger" type="button" data-action="reset-all"' + dis + ">" + icon("trash") + "Reset all</button></div></div>" +
    "</section>"
  );
}

export function render(state, ctx = {}) {
  const profile = state.settings.profile;
  const snapshots = Array.isArray(ctx.snapshots) ? ctx.snapshots : [];
  const readOnly = Boolean(ctx.readOnly);
  return (
    '<div class="view view-settings">' +
    pageHead({
      eyebrow: "Profile, backups & appearance",
      title: "Settings",
      lede: "Everything is saved in this browser only. No account, no server, no analytics."
    }) +
    '<div class="callout settings-privacy" role="note">' + icon("lock") +
    "<div><strong>Private by construction.</strong> Your data lives in localStorage on this device, and your PAN is stored masked only. The optional Google Sheets bridge arrives in Phase 6 — its Web App URL and token will live only here and never in snapshots or exports.</div></div>" +
    profileSection(profile, readOnly) +
    yearSection(state.activeTaxYear, readOnly) +
    appearanceSection(state.settings.ui.theme, readOnly) +
    backupSection(state.activeTaxYear, snapshots, readOnly) +
    '<section class="panel settings-section" aria-labelledby="sheet-title">' +
    '<div class="settings-section-head"><h2 id="sheet-title">Google Sheets bridge</h2><p>Not built in Phase 1. When it arrives (Phase 6), the Test / Push / Pull controls and masked URL + token fields will live here, pointing only at your own Apps Script deployment.</p></div>' +
    '<p class="manage-empty">Nothing is synced anywhere today.</p>' +
    "</section>" +
    "</div>"
  );
}
