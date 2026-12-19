/* Rules-as-data loader (browser only). Rule files themselves are static JSON in rules/. */

const cache = new Map();

export async function loadRules(taxYear) {
  if (!/^\d{4}-\d{2}$/.test(String(taxYear))) throw new Error("Unknown tax year.");
  if (cache.has(taxYear)) return cache.get(taxYear);
  const res = await fetch("rules/ty-" + taxYear + ".json");
  if (!res.ok) throw new Error("Rules file ty-" + taxYear + ".json returned HTTP " + res.status + ".");
  const rules = await res.json();
  if (!rules || rules.taxYear !== taxYear) throw new Error("Rules file ty-" + taxYear + ".json does not match " + taxYear + ".");
  cache.set(taxYear, rules);
  return rules;
}

export function getCachedRules(taxYear) {
  return cache.get(taxYear) || null;
}
