/* Hash router (relative, works under any subpath). Pure module: no DOM. */

export const ROUTES = Object.freeze([
  { key: "dashboard", label: "Dashboard", icon: "home", group: "primary" },
  { key: "income", label: "Income", icon: "wallet", group: "primary" },
  { key: "trades", label: "Trades", icon: "trend", group: "primary" },
  { key: "deductions", label: "Deductions", icon: "receipt", group: "secondary" },
  { key: "taxes", label: "Taxes paid", icon: "coins", group: "secondary" },
  { key: "compute", label: "Compute", icon: "percent", group: "primary" },
  { key: "review", label: "Review", icon: "shield", group: "primary" },
  { key: "export", label: "Export", icon: "download", group: "secondary" },
  { key: "settings", label: "Settings", icon: "settings", group: "secondary" }
]);

export const SECONDARY_KEYS = Object.freeze(ROUTES.filter((r) => r.group === "secondary").map((r) => r.key));

export function parseRoute(hash) {
  const raw = String(hash || "").replace(/^#\/?/, "");
  const key = raw.split("?")[0].split("/").filter(Boolean)[0] || "dashboard";
  if (key === "more") return { key: "more", label: "More" };
  const route = ROUTES.find((r) => r.key === key);
  return route ? { key: route.key, label: route.label } : { key: "dashboard", label: "Dashboard" };
}
