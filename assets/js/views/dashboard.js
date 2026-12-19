/* Dashboard — honest Phase 1 preview computed from saved state; no tax engine yet. */

import { esc, icon, pageHead } from "../ui/components.js";
import { formatDateTime, pluralize, yearMeta } from "../ui/format.js";

const len = (v) => (Array.isArray(v) ? v.length : 0);

function hasTrades(year) {
  const t = year.trades || {};
  const m = t.manual || {};
  return (
    len(t.imports) > 0 ||
    len(t.legs) > 0 ||
    t.tradeReport != null ||
    m.intradayPnl != null ||
    m.fnoPnl != null ||
    m.fnoTurnover != null
  );
}

function hasTaxes(year) {
  const t = year.taxesPaid || {};
  return len(t.tds) + len(t.tcs) + len(t.advance) > 0 || (Number.isSafeInteger(t.selfAssessment) && t.selfAssessment !== 0);
}

function recordedInputs(year) {
  const t = year.taxesPaid || {};
  const tr = year.trades || {};
  const m = tr.manual || {};
  let n = len(year.salary) + len(year.houseProperties) + len(year.otherIncome) + len(year.deductions) +
    len(t.tds) + len(t.tcs) + len(t.advance) + len(tr.imports);
  if (Number.isSafeInteger(t.selfAssessment) && t.selfAssessment !== 0) n += 1;
  if (m.intradayPnl != null || m.fnoPnl != null || m.fnoTurnover != null || m.presumptive?.receipts != null) n += 1;
  return n;
}

function checkRow({ href, label, detail, done, upcoming }) {
  const mark = done ? icon("check") : "";
  const state = upcoming ? '<span class="badge">Phase 5</span>' : '<span class="check-state">' + (done ? "Done" : "To do") + icon("chevron-right") + "</span>";
  return (
    '<li><a class="check-row' + (done ? " is-done" : "") + (upcoming ? " is-upcoming" : "") + '" href="' + href + '">' +
    '<span class="check-mark" aria-hidden="true">' + mark + "</span>" +
    '<span class="check-copy"><span class="check-title">' + esc(label) + '</span><span class="check-detail">' + esc(detail) + "</span></span>" +
    state +
    "</a></li>"
  );
}

function hero(state, meta, count, rules) {
  const rulesNote = rules ? rules.rulesVersion + (rules.status === "tbc" ? " · tbc" : "") : "rules pending";
  return (
    '<section class="hero" aria-labelledby="hero-label">' +
    '<div class="hero-top"><p class="hero-label" id="hero-label">' + icon("receipt") + "Net payable / refund · estimate</p>" +
    '<span class="stamp" aria-hidden="true"><strong>Preview</strong>' + esc(meta.short) + "</span></div>" +
    '<p class="hero-amount" aria-label="Not computed yet">—</p>' +
    '<p class="hero-sub">Tax engine arrives in Phase 2 <span class="dot" aria-hidden="true"></span> No tax figure is computed yet</p>' +
    '<div class="hero-stats">' +
    '<div class="hero-stat"><p class="hero-stat-label">Tax year</p><p class="hero-stat-value">' + esc(meta.short) + '</p><p class="hero-stat-note">' + esc(meta.act) + "</p></div>" +
    '<div class="hero-stat"><p class="hero-stat-label">Regime compare</p><p class="hero-stat-value">Phase 2</p><p class="hero-stat-note">Old vs New pending</p></div>' +
    '<div class="hero-stat"><p class="hero-stat-label">Inputs recorded</p><p class="hero-stat-value num">' + esc(String(count)) + '</p><p class="hero-stat-note">Saved in this browser</p></div>' +
    "</div>" +
    '<div class="hero-foot"><span><span data-rules-note>' + esc(rulesNote) + "</span> · estimate only, not advice</span>" +
    '<a href="#/settings">Profile &amp; backups ' + icon("arrow-right") + "</a></div>" +
    "</section>"
  );
}

function regimePanel() {
  return (
    '<section class="panel" aria-labelledby="regime-title">' +
    '<div class="panel-head"><div><h2 id="regime-title">Regime compare</h2><p class="panel-sub">Old vs New for the active year. Both columns stay empty until the engine runs.</p></div></div>' +
    '<div class="compare-grid">' +
    '<div class="compare-col"><p class="mono">Old regime</p><p class="compare-amount">—</p><p class="compare-note">Slab tax, rebate, surcharge and cess will appear here.</p></div>' +
    '<div class="compare-col"><p class="mono">New regime</p><p class="compare-amount">—</p><p class="compare-note">Default regime · s.202 / 115BAC once verified.</p></div>' +
    "</div>" +
    '<p class="panel-note">The tax engine (Phase 2) and Compute screen (Phase 5) will add the recommended regime, the saving amount and a trace for every figure. No recommendation is made today.</p>' +
    "</section>"
  );
}

function importsPanel(year, meta) {
  const imports = Array.isArray(year.trades?.imports) ? year.trades.imports : [];
  const body = imports.length
    ? '<ul class="import-list">' + imports.map((item) => {
        const name = item.fileName || item.name || "Imported file";
        const kind = item.kind === "trade-report" || item.kind === "report" ? "Trade report" : item.kind === "tradebook" ? "Tradebook CSV" : "Import";
        const rows = Number.isFinite(item.rows) ? pluralize(item.rows, "row") : "";
        const when = item.at ? formatDateTime(item.at) : "";
        return (
          '<li class="import-row">' +
          '<span class="import-icon" aria-hidden="true">' + icon("file") + "</span>" +
          '<span class="import-main"><strong>' + esc(name) + "</strong><span>" + esc([kind, rows, when].filter(Boolean).join(" · ")) + "</span></span>" +
          "</li>"
        );
      }).join("") + "</ul>"
    : '<div class="empty is-tight"><span class="empty-icon" aria-hidden="true">' + icon("upload") + "</span>" +
      '<h3>Nothing imported yet</h3><p>Trade report JSON and broker tradebook CSVs arrive in Phase 3. Every imported file will be listed here with its row count.</p></div>';

  return (
    '<section class="panel" aria-labelledby="imports-title">' +
    '<div class="panel-head"><div><h2 id="imports-title">What\'s imported</h2><p class="panel-sub">Files saved against ' + esc(meta.short) + '.</p></div>' +
    '<a class="link-arrow" href="#/trades">Trades ' + icon("arrow-right") + "</a></div>" +
    body +
    "</section>"
  );
}

export function render(state, ctx = {}) {
  const meta = yearMeta(state.activeTaxYear);
  const year = state.years[state.activeTaxYear];
  const profile = state.settings.profile;
  const count = recordedInputs(year);

  const steps = [
    { href: "#/settings", label: "Profile", detail: "Name, age band and residency", done: Boolean(profile.name) },
    { href: "#/income", label: "Income", detail: "Salary, house property, other sources", done: len(year.salary) + len(year.houseProperties) + len(year.otherIncome) > 0 },
    { href: "#/trades", label: "Trades", detail: "Trade report or broker tradebook", done: hasTrades(year) },
    { href: "#/deductions", label: "Deductions", detail: "Old-regime claims (80C, 80D, 24(b)…)", done: len(year.deductions) > 0 },
    { href: "#/taxes", label: "Taxes paid", detail: "TDS, TCS and advance challans", done: hasTaxes(year) }
  ];
  const doneCount = steps.filter((s) => s.done).length;

  const checklist =
    '<section class="panel checklist-panel" aria-labelledby="checklist-title">' +
    '<div class="panel-head"><div><h2 id="checklist-title">Setup checklist</h2><p class="panel-sub">' +
    esc(doneCount + " of " + steps.length + " inputs recorded for " + meta.short + ".") +
    '</p></div><span class="badge' + (doneCount === steps.length ? " is-positive" : "") + '">' + esc(doneCount + "/" + steps.length) + "</span></div>" +
    '<ul class="checklist">' +
    steps.map(checkRow).join("") +
    checkRow({ href: "#/review", label: "Review", detail: "Checklist RC-01…RC-20 and reconciliation", upcoming: true }) +
    "</ul>" +
    '<p class="panel-note">Each step opens its page and says which phase builds it.</p>' +
    "</section>";

  const quickstart = profile.name
    ? ""
    : '<div class="callout quickstart" role="note">' + icon("info") +
      '<div><strong>Start with your profile.</strong> Your name, age band and residency scope the estimate. ' +
      '<a href="#/settings">Open Settings</a></div></div>';

  return (
    '<div class="view view-dashboard">' +
    pageHead({
      eyebrow: "Overview · " + meta.short,
      title: "Dashboard",
      lede: "Your tax year at a glance. Figures stay as placeholders until the tax engine lands in Phase 2.",
      actions: '<a class="btn btn-secondary" href="#/settings">' + icon("settings") + "Profile &amp; backups</a>"
    }) +
    quickstart +
    '<div class="dash-top">' + hero(state, meta, count, ctx.rules) + checklist + "</div>" +
    '<div class="dash-grid">' + regimePanel() + importsPanel(year, meta) + "</div>" +
    "</div>"
  );
}
