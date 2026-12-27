import assert from "node:assert/strict";
import { test } from "node:test";
import { type CouponValues, readCoupon } from "./coupon-input.ts";

const base: CouponValues = {
  code: "ｈａｒｕ10", name: "春", kind: "percent", value: "10", maxDiscount: "1,000", minPurchase: "", from: "2027-03-01", to: "2027-03-01", usageLimit: "", perMember: "1", listed: true,
};

test("クーポンの入力を読む", () => {
  const c = readCoupon(base);
  assert.ok(typeof c !== "string");
  assert.equal(c.code, "HARU10");
  assert.equal(c.usageLimit, 0n);
  // 同じ日なら、日本時間のその日いっぱい使える。
  assert.equal(c.startsAt.seconds, BigInt(Date.UTC(2027, 1, 28, 15) / 1000));
  assert.equal(c.endsAt.seconds - c.startsAt.seconds, 86_400n);
});

test("読めない入力は、直し方を返す", () => {
  for (const bad of [{ value: "0" }, { value: "91" }, { perMember: "0" }, { minPurchase: "-1" }, { to: "2027-02-28" }, { from: "" }]) {
    assert.equal(typeof readCoupon({ ...base, ...bad }), "string", JSON.stringify(bad));
  }
});
