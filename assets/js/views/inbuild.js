/* "In build" pages — honest placeholders for routes delivered in later phases. */

import { esc, icon, pageHead } from "../ui/components.js";
import { ROUTES, SECONDARY_KEYS } from "../router.js";

const PAGES = {
  income: {
    title: "Income",
    eyebrow: "Salary · house property · other sources",
    iconName: "wallet",
    phase: "Phase 4",
    summary: "Salary rows, house property and other sources will be entered here, with helper chips showing each automatic figure. Nothing from these heads can be recorded yet.",
    points: [
      "Salary per employer, with standard deduction and s.16(ia) hints",
      "House property: 30% standard deduction and a 24(b) interest cap indicator",
      "Other sources: interest, dividend and similar income",
      "Both tax years keep separate income data"
    ],
    note: "The local state store already has empty slots for salary, houseProperties and otherIncome in each year. The entry screens that fill them arrive in Phase 4."
  },
  trades: {
    title: "Trades",
    eyebrow: "OnesuQ report · broker tradebook · manual business",
    iconName: "trend",
    phase: "Phase 3 & 4",
    summary: "Imports arrive in Phase 3 and the trade screens in Phase 4. Imported legs, open lots and manual business values cannot be recorded yet.",
    points: [
      "Broker tradebook CSV import with dedupe and an import log",
      "OnesuQ report import with a parity check against the JS engine",
      "FIFO round-trips: intraday, equity delivery STCG/LTCG, F&O",
      "Manual intraday/F&O and presumptive 44AD/44ADA values when nothing is imported"
    ],
    note: "The dashboard's “What's imported” card will list every imported file with its row count once imports land."
  },
  deductions: {
    title: "Deductions",
    eyebrow: "Old-regime claims · cap meters",
    iconName: "receipt",
    phase: "Phase 4",
    summary: "Deductions will be entered here, grouped into old-regime-only and both-regime claims with cap meters. Deductions are not editable yet.",
    points: [
      "80C, 80CCD(1B), 80D, 80E, 80G and other common claims",
      "Cap meters for each limit (for example ₹1,50,000 for 80C)",
      "Clear old-regime vs new-regime grouping",
      "Nothing here is claimed in the new regime except where the law allows it"
    ],
    note: "The rules files already carry the deduction caps used for these meters. The screens arrive in Phase 4."
  },
  taxes: {
    title: "Taxes paid",
    eyebrow: "TDS · TCS · advance tax · self-assessment",
    iconName: "coins",
    phase: "Phase 4",
    summary: "TDS entries, TCS, advance-tax challans and self-assessment tax will be recorded here with automatic totals. Nothing can be entered yet.",
    points: [
      "TDS entries per deductor with totals",
      "TCS entries",
      "Advance-tax challans against the four instalment dates",
      "Self-assessment tax, with an auto-total of everything paid"
    ],
    note: "The state store already reserves space for tds, tcs, advance and selfAssessment in each year. Entry screens arrive in Phase 4."
  },
  compute: {
    title: "Compute",
    eyebrow: "Old vs new regime · full trace",
    iconName: "percent",
    phase: "Phase 5",
    summary: "The tax engine arrives in Phase 2; this Compute screen — old-vs-new comparison, recommended regime and a trace for every figure — arrives in Phase 5. No tax is computed today.",
    points: [
      "Head-wise income and set-off working",
      "Old-regime deductions applied before slab tax",
      "Slab tax, rebate, surcharge and cess with marginal relief",
      "A trace for every figure and the year/rules version always visible"
    ],
    note: "Until then the dashboard shows — for net payable/refund rather than a made-up number."
  },
  review: {
    title: "Review",
    eyebrow: "Checklist RC-01…RC-20 · reconciliation · form",
    iconName: "shield",
    phase: "Phase 5",
    summary: "The review checklist, AIS/Form 168 reconciliation and ITR form recommendation arrive in Phase 5. There is nothing to review yet.",
    points: [
      "RC-01…RC-20 checks with severity and a jump to the relevant field",
      "AIS (AY 2026-27) / Form 168 (TY 2026-27) reconciliation with diff chips",
      "ITR-1/2/3/4 recommendation with reasons and a “verify against notified form” note",
      "Dismissals remembered per state hash"
    ],
    note: "No recommendation is made today."
  },
  export: {
    title: "Export",
    eyebrow: "Working paper · CSV · Google Sheets bridge",
    iconName: "download",
    phase: "Phase 6",
    summary: "The print working paper, CSV summary, copy-ready figures and the optional Google Sheets bridge arrive in Phase 6. Nothing is exported from here yet.",
    points: [
      "Print working paper with A4 styles",
      "CSV summary and a “figures to copy” table with sources",
      "Optional push/pull to your own Apps Script deployment — token and URL never leave this browser except to that endpoint",
      "“This tool does not file your return.”"
    ],
    note: "A JSON backup is already available today on the Settings page."
  }
};

const MORE_COPY = {
  deductions: "Old-regime claims, cap meters and grouping",
  taxes: "TDS, TCS, advance tax and self-assessment",
  export: "Working paper, CSV and figures to copy",
  settings: "Profile, appearance, backups and snapshots"
};

const MORE_PHASE = { deductions: "Phase 4", taxes: "Phase 4", export: "Phase 6", settings: "Ready" };

function buildPanel(page) {
  return (
    '<section class="panel inbuild-panel" aria-labelledby="inbuild-title">' +
    '<div class="inbuild-head">' +
    '<span class="inbuild-icon" aria-hidden="true">' + icon(page.iconName) + "</span>" +
    '<div class="inbuild-copy">' +
    '<span class="badge inbuild-badge">' + icon("clock") + "In build · " + esc(page.phase) + "</span>" +
    '<h2 id="inbuild-title">' + esc(page.title) + " is not built yet</h2>" +
    "<p>" + esc(page.summary) + "</p>" +
    "</div></div>" +
    '<div class="inbuild-body">' +
    '<h3>What this page will deliver</h3>' +
    '<ul class="inbuild-list">' + page.points.map((p) => "<li>" + icon("check") + "<span>" + esc(p) + "</span></li>").join("") + "</ul>" +
    "</div>" +
    '<div class="inbuild-foot">' +
    '<a class="btn btn-primary" href="#/dashboard">' + icon("home") + "Back to dashboard</a>" +
    '<a class="btn btn-secondary" href="#/settings">' + icon("settings") + "Open Settings</a>" +
    "</div>" +
    "</section>" +
    '<div class="callout inbuild-note" role="note">' + icon("info") +
    "<div>" + esc(page.note) + "</div></div>"
  );
}

function renderMore() {
  const items = SECONDARY_KEYS.map((key) => {
    const route = ROUTES.find((r) => r.key === key);
    if (!route) return "";
    const ready = MORE_PHASE[key] === "Ready";
    return (
      '<li><a class="more-link" href="#/' + esc(key) + '">' +
      '<span class="more-icon" aria-hidden="true">' + icon(route.icon) + "</span>" +
      '<span class="more-copy"><strong>' + esc(route.label) + "</strong><span>" + esc(MORE_COPY[key] || "") + "</span></span>" +
      '<span class="badge' + (ready ? " is-positive" : "") + '">' + esc(MORE_PHASE[key] || "Later") + "</span>" +
      icon("chevron-right") +
      "</a></li>"
    );
  }).join("");

  return (
    '<div class="view view-more">' +
    pageHead({
      eyebrow: "More",
      title: "More sections",
      lede: "Deductions, taxes paid, export and settings live here on small screens. Primary sections stay in the bottom bar."
    }) +
    '<section class="panel more-panel" aria-label="More sections">' +
    '<ul class="more-list">' + items + "</ul>" +
    "</section>" +
    '<div class="callout inbuild-note" role="note">' + icon("info") +
    "<div>Pages marked with a phase are honest placeholders until that phase is built. Nothing on them pretends to work.</div></div>" +
    "</div>"
  );
}

export function render(state, ctx = {}) {
  const key = ctx.key;
  if (key === "more") return renderMore();
  const page = PAGES[key] || PAGES.income;
  return (
    '<div class="view view-inbuild view-' + esc(key || "income") + '">' +
    pageHead({ eyebrow: page.eyebrow, title: page.title, lede: page.summary }) +
    buildPanel(page) +
    "</div>"
  );
}
