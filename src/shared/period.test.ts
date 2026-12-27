import assert from "node:assert/strict";
import { test } from "node:test";
import { niceMax, periodOf } from "./period.ts";

test("期間は日本時間で決め、今日を含む", () => {
  const now = new Date("2026-12-31T16:00:00Z"); // 日本では1月1日
  assert.deepEqual(periodOf("7", now), { from: "2026-12-26", to: "2027-01-01" });
  assert.deepEqual(periodOf("month", now), { from: "2027-01-01", to: "2027-01-01" });
  assert.deepEqual(periodOf("last", now), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(periodOf("x", now), { from: "2026-12-03", to: "2027-01-01" });
});

test("目盛りの上の端", () => {
  assert.deepEqual([0, 10, 11, 4200, 50_000, 60_000].map(niceMax), [10, 10, 20, 5000, 50_000, 100_000]);
});
