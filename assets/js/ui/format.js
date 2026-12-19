/* Pure display helpers: labels and formatting only. No state, no I/O. */

export const YEAR_META = Object.freeze({
  "2025-26": {
    taxYear: "2025-26",
    chip: "AY 2026-27 · FY 2025-26",
    short: "AY 2026-27",
    title: "AY 2026-27 (FY 2025-26)",
    act: "Income-tax Act, 1961",
    rulesFile: "rules/ty-2025-26.json"
  },
  "2026-27": {
    taxYear: "2026-27",
    chip: "TY 2026-27 · Act 2025",
    short: "TY 2026-27",
    title: "Tax Year 2026-27 (FY 2026-27)",
    act: "Income-tax Act, 2025",
    rulesFile: "rules/ty-2026-27.json"
  }
});

export const TAX_YEARS = Object.freeze(Object.keys(YEAR_META));

export const AGE_BANDS = Object.freeze([
  { id: "lt60", label: "Under 60" },
  { id: "60to79", label: "60–79 (senior)" },
  { id: "80plus", label: "80+ (super senior)" }
]);

export const RESIDENTIAL_STATUSES = Object.freeze([
  { id: "resident", label: "Resident" },
  { id: "nonResident", label: "Non-resident" }
]);

export const THEMES = Object.freeze([
  { id: "auto", label: "Auto" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" }
]);

export function yearMeta(taxYear) {
  return YEAR_META[taxYear] || YEAR_META["2026-27"];
}

export function labelOf(options, id) {
  const found = options.find((o) => o.id === id);
  return found ? found.label : "";
}

export function pluralize(count, singular, plural = singular + "s") {
  return count + " " + (count === 1 ? singular : plural);
}

export function initialsOf(name) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "K";
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join("");
}

export function formatDateTime(iso) {
  const d = new Date(String(iso || ""));
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
