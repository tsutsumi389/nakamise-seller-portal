import assert from "node:assert/strict";
import { test } from "node:test";
import { areaFee, areas, periodProblem, readFees, shipByLabel, todayInJapan } from "./shipping-input.ts";

const area = (name: string) => areas.find((a) => a.name === name) ?? assert.fail(`${name}がありません`);

test("すべての都道府県が、1つの地域に入る", () => {
  const all = areas.flatMap((a) => a.prefectures);
  assert.equal(all.length, 47);
  assert.equal(new Set(all).size, 47);
});

test("地域の送料を読み書きする", () => {
  const input = (values: Record<string, string>) => (a: { name: string }) => values[a.name] ?? "";
  const fees = readFees(input({ 北海道: "1,500", 四国: "９００" }), []);
  assert.equal(fees?.length, 5);
  assert.equal(areaFee(fees ?? [], area("北海道")), "1500");
  assert.equal(areaFee(fees ?? [], area("関東")), "");
  assert.equal(readFees(input({ 北海道: "-1" }), []), undefined);
});

test("地域の中で違う額は、入力しなければ変えない", () => {
  const before = [{ prefecture: "東京都", feeYen: 500n }];
  const kanto = area("関東");
  assert.equal(areaFee(before, kanto), undefined);
  assert.deepEqual(readFees(() => "", before), before);
  assert.equal(readFees((a) => (a === kanto ? "700" : ""), before)?.length, 8);
});

test("休む期間と日付", () => {
  assert.equal(periodProblem([{ firstDate: "2027-01-01", lastDate: "2027-01-01" }]), undefined);
  assert.match(periodProblem([{ firstDate: "2027-01-02", lastDate: "2027-01-01" }]) ?? "", /最後の日/);
  assert.match(periodProblem([{ firstDate: "", lastDate: "2027-01-01" }]) ?? "", /入れて/);
  assert.equal(shipByLabel("2027-01-05"), "1月5日（火）");
  assert.equal(todayInJapan(Date.UTC(2026, 11, 31, 15)), "2027-01-01");
});
