import test from "node:test";
import assert from "node:assert/strict";
import { formatMoney, parseMoney } from "../assets/js/money.js";

test("parseMoney accepts plain and symbol-prefixed rupees", () => {
  assert.equal(parseMoney("0"), 0);
  assert.equal(parseMoney("1"), 100);
  assert.equal(parseMoney("₹1"), 100);
  assert.equal(parseMoney("Rs. 1,234"), 123400);
  assert.equal(parseMoney("INR 12.5"), 1250);
  assert.equal(parseMoney("  ₹ 1,000.50 "), 100050);
  assert.equal(parseMoney(".5"), 50);
  assert.equal(parseMoney("0.05"), 5);
  assert.equal(parseMoney("12.3"), 1230);
  assert.equal(parseMoney("1 000"), 100000);
});

test("parseMoney accepts Indian and plain comma grouping", () => {
  assert.equal(parseMoney("1,00,000"), 10000000);
  assert.equal(parseMoney("1,00,00,000.00"), 1000000000);
  assert.equal(parseMoney("12,34,567.89"), 123456789);
  assert.equal(parseMoney("1,234"), 123400);
  assert.equal(parseMoney("12,345,678"), 1234567800);
});

test("parseMoney rejects bad grouping, negatives, extra decimals and junk", () => {
  for (const bad of [
    "", "   ", "-1", "−1", "+1", "1,23", "12,34", "1,2345", "1,00,0", "1.234", "1.2.3",
    "abc", "1e3", "NaN", "Infinity", "₹", "Rs", ".", "1,", "₹-5", "12 34.567", null, undefined, 100
  ]) {
    assert.equal(parseMoney(bad), null, "expected null for " + JSON.stringify(bad));
  }
});

test("parseMoney rejects unsafe integers and keeps paise integers", () => {
  assert.equal(parseMoney("99999999999999999999"), null);
  assert.equal(parseMoney("999999999999999.99"), null);
  const p = parseMoney("99999999.99");
  assert.equal(p, 9999999999);
  assert.ok(Number.isSafeInteger(p));
});

test("formatMoney groups Indian style and defaults decimals by paise", () => {
  assert.equal(formatMoney(0), "₹0");
  assert.equal(formatMoney(100), "₹1");
  assert.equal(formatMoney(100000), "₹1,000");
  assert.equal(formatMoney(10000000), "₹1,00,000");
  // paise non-zero → default 2 decimals; whole-rupee paise → default 0 decimals
  assert.equal(formatMoney(1234567890), "₹1,23,45,678.90");
  assert.equal(formatMoney(123456700), "₹12,34,567");
  assert.equal(formatMoney(1234567890, { decimals: 2 }), "₹1,23,45,678.90");
  assert.equal(formatMoney(12345), "₹123.45");
  assert.equal(formatMoney(5), "₹0.05");
  assert.equal(formatMoney(50), "₹0.50");
});

test("formatMoney handles negatives and explicit decimals", () => {
  assert.equal(formatMoney(-12345), "−₹123.45");
  assert.equal(formatMoney(-12345, { decimals: 0 }), "−₹123");
  assert.equal(formatMoney(-50, { decimals: 0 }), "−₹1");
  assert.equal(formatMoney(150, { decimals: 0 }), "₹2");
  assert.equal(formatMoney(149, { decimals: 0 }), "₹1");
  assert.equal(formatMoney(100050, { decimals: 2 }), "₹1,000.50");
});

test("formatMoney rejects non-integer paise and bad decimals", () => {
  assert.throws(() => formatMoney(1.5), TypeError);
  assert.throws(() => formatMoney("100"), TypeError);
  assert.throws(() => formatMoney(100, { decimals: 1 }), RangeError);
  assert.throws(() => formatMoney(100, { decimals: 3 }), RangeError);
});

test("parse/format round-trip for common values", () => {
  for (const paise of [0, 5, 50, 100, 12345, 100050, 10000000, 123456789, 9999999999]) {
    assert.equal(parseMoney(formatMoney(paise)), paise, "round-trip " + paise);
  }
});
