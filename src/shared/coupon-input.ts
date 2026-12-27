import type { CouponContent } from "@nakamise/contracts/promotion/v1/promotion_service";
import { count, parseInteger, yen } from "./format.ts";

export type CouponValues = Record<"code" | "name" | "kind" | "value" | "maxDiscount" | "minPurchase" | "from" | "to" | "usageLimit" | "perMember", string> & { listed: boolean };

/** 日本時間の、その日の始まり。days を足すと、その日数だけ後の始まり。 */
function startOf(day: string, days = 0) {
  const ms = Date.parse(`${day}T00:00:00+09:00`);
  return Number.isNaN(ms) ? undefined : { seconds: BigInt(ms / 1000 + days * 86_400), nanos: 0 };
}

/** 入力をクーポンの中身にする。読めなければ、直し方の文を返す。終わりの日は、その日いっぱいまで使える。 */
export function readCoupon(v: CouponValues) {
  const value = parseInteger(v.value);
  const [maxDiscountYen, minPurchaseYen, usageLimit] = [v.maxDiscount, v.minPurchase, v.usageLimit].map((s) => parseInteger(s || "0"));
  const perMemberLimit = parseInteger(v.perMember);
  if (!value || maxDiscountYen === undefined || minPurchaseYen === undefined || usageLimit === undefined || !perMemberLimit) return "値引き、金額、回数は、整数で入力してください";
  if (v.kind === "percent" && value > 90n) return "割合は、1から90までで入力してください";
  const [startsAt, endsAt] = [startOf(v.from), startOf(v.to, 1)];
  if (!startsAt || !endsAt || endsAt.seconds <= startsAt.seconds) return "終わりの日は、始まりの日より後にしてください";
  const off = v.kind === "percent" ? { percent: Number(value), maxDiscountYen } : { amountYen: value };
  return { code: v.code.normalize("NFKC").toUpperCase(), name: v.name, ...off, minPurchaseYen, startsAt, endsAt, usageLimit, perMemberLimit, listed: v.listed };
}

/** 値引きの内容。例: 10%引き（1,000円まで） */
export function discountText(c: CouponContent): string {
  if (c.amountYen > 0n) return `${yen(c.amountYen)}引き`;
  return `${c.percent}%引き${c.maxDiscountYen > 0n ? `（${yen(c.maxDiscountYen)}まで）` : ""}`;
}

export function limitText(c: CouponContent): string {
  return [c.minPurchaseYen > 0n && `${yen(c.minPurchaseYen)}以上の買い物`, `1人${count(c.perMemberLimit)}回`, !c.listed && "コードを知っている人だけ"].filter(Boolean).join("、");
}
