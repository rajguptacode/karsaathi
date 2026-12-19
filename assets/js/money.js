/* Integer paise only. Parsing/formatting happens at the edges; no floats in money math. */

const PLAIN = /^\d+$/;
const GROUPED_PLAIN = /^\d{1,3}(?:,\d{3})+$/;
const GROUPED_INDIAN = /^\d{1,2}(?:,\d{2})*,\d{3}$/;

/** Parse a display string into integer paise, or null if it is not a valid amount. */
export function parseMoney(text) {
  if (typeof text !== "string") return null;
  let s = text.trim();
  if (!s) return null;
  if (/^[-−–+]/.test(s)) return null; // no negative/plus amounts at input
  s = s.replace(/^(?:₹|rs\.?|inr)\s*/i, "");
  s = s.replace(/\s+/g, "");
  if (!s) return null;

  const parts = s.split(".");
  if (parts.length > 2) return null;
  let whole = parts[0];
  const frac = parts[1] == null ? "" : parts[1];
  if (frac && !/^\d{1,2}$/.test(frac)) return null;
  if (!whole) {
    if (!frac) return null; // "." alone
    whole = "0";
  }
  if (whole.includes(",")) {
    if (!GROUPED_PLAIN.test(whole) && !GROUPED_INDIAN.test(whole)) return null;
    whole = whole.replace(/,/g, "");
  } else if (!PLAIN.test(whole)) {
    return null;
  }

  const digits = (whole + frac.padEnd(2, "0")).replace(/^0+(?=\d)/, "");
  const paise = Number(digits);
  return Number.isSafeInteger(paise) ? paise : null;
}

function groupIndian(digits) {
  if (digits.length <= 3) return digits;
  const tail = digits.slice(-3);
  let rest = digits.slice(0, -3);
  const groups = [];
  while (rest.length > 2) {
    groups.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) groups.unshift(rest);
  return groups.join(",") + "," + tail;
}

/**
 * Display integer paise as ₹ with Indian digit grouping.
 * decimals: 0 (round to rupee) or 2. Omitted → 2 only when paise are non-zero.
 */
export function formatMoney(paise, opts = {}) {
  if (!Number.isSafeInteger(paise)) throw new TypeError("formatMoney expects integer paise");
  const decimals = opts.decimals == null ? (Math.abs(paise) % 100 === 0 ? 0 : 2) : opts.decimals;
  if (decimals !== 0 && decimals !== 2) throw new RangeError("decimals must be 0 or 2");
  const neg = paise < 0;
  const abs = Math.abs(paise);
  if (decimals === 0) {
    const rupees = Math.floor((abs + 50) / 100);
    return (neg ? "−" : "") + "₹" + groupIndian(String(rupees));
  }
  const rupees = Math.trunc(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return (neg ? "−" : "") + "₹" + groupIndian(String(rupees)) + "." + frac;
}
