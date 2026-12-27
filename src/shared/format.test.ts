import assert from "node:assert/strict";
import test from "node:test";
import { parseInteger, parsePercent, percent, yen } from "./format.ts";

test("整数を読み取る", () => {
  assert.equal(parseInteger("1,200"), 1200n);
  assert.equal(parseInteger(" １２ "), 12n);
  assert.equal(parseInteger("0"), 0n);
  for (const s of ["", "-1", "1.5", "abc", "1e3"]) assert.equal(parseInteger(s), undefined, s);
});

test("百分率を読み取る", () => {
  assert.equal(parsePercent("10"), 1000);
  assert.equal(parsePercent("8.25"), 825);
  assert.equal(parsePercent("100"), 10_000);
  for (const s of ["", "100.01", "-1", "1.234", "x"]) assert.equal(parsePercent(s), undefined, s);
});

test("表示を整える", () => {
  assert.equal(yen(1234567n), "1,234,567円");
  assert.equal(percent(825), "8.25%");
});
