import assert from "node:assert/strict";
import test from "node:test";
import { hourGrid, shareOf } from "./customers.ts";

test("割合を整数の百分率に丸める", () => {
  assert.equal(shareOf(1n, 3n), 3300);
  assert.equal(shareOf(2n, 2n), 10_000);
  assert.equal(shareOf(0n, 0n), 0);
});

test("注文を曜日と3時間ごとにまとめる", () => {
  const grid = hourGrid([{ weekday: 1, hour: 0, orders: 1n }, { weekday: 1, hour: 2, orders: 2n }, { weekday: 7, hour: 23, orders: 4n }]);
  assert.deepEqual(grid.map((r) => r.length), [8, 8, 8, 8, 8, 8, 8]);
  assert.equal(grid[0]?.[0], 3);
  assert.equal(grid[6]?.[7], 4);
  assert.equal(grid.flat().reduce((a, b) => a + b), 7);
});
