import { Carrier } from "@nakamise/contracts/fulfillment/v1/fulfillment_service";
import type { OrderLine, ShopOrder } from "@nakamise/contracts/order/v1/order_service";
import type { Plan, Row } from "./csv.ts";
import { carrierLabels, orderLabel } from "./labels.ts";
import { dateLabel } from "./shared/format.ts";
import { todayInJapan } from "./shipping-input.ts";

export const orderColumns = [
  "注文番号", "運送会社", "送り状の番号", "状態", "注文日時", "発送の期限", "商品名", "種類", "管理番号", "数量", "選んだこと", "単価", "追加の料金", "小計",
  "送料", "値引き", "合計", "お名前", "郵便番号", "都道府県", "市区町村と番地", "建物名と部屋番号", "電話番号",
] as const;
export const requiredOrderColumns = ["注文番号", "運送会社", "送り状の番号"] as const;

export type ShipRequest = { sellerOrderId: string; carrier: Carrier; trackingNumber: string };

/** 注文した日が、日本時間の from から to までに入るか。空なら絞らない。 */
export function placedBetween(o: ShopOrder, from: string, to: string): boolean {
  const day = todayInJapan(Number(o.placedAt?.seconds ?? 0n) * 1000);
  return (!from || day >= from) && (!to || day <= to);
}

/** 同じ商品でも、選んだことが違えば分ける。 */
const partsOf = (l: OrderLine) => (l.customizations.length > 0 ? l.customizations : [{ quantity: l.quantity, answers: [] }]);

/** 商品ごとに1行。注文ごとの額は、足しても合うように最初の行だけに入れる。codes は、種類ごとの管理番号。 */
export const orderRows = (orders: ShopOrder[], codes: Map<string, string>): (string | bigint)[][] => orders.flatMap((o) => {
  const so = o.sellerOrder;
  if (!so) return [];
  const a = o.shippingAddress;
  return so.lines.flatMap((l) => partsOf(l).map((p) => ({ l, p }))).map(({ l, p }, i) => {
    const extra = p.answers.reduce((n, v) => n + v.extraYen, 0n) * p.quantity;
    return [
      o.orderNumber, so.delivery?.carrierName ?? "", so.delivery?.trackingNumber ?? "", orderLabel(so).text, dateLabel(o.placedAt), so.shipBy,
      l.productName, l.skuName, codes.get(l.skuId) ?? "", p.quantity, p.answers.map((v) => `${v.option}: ${v.value}`).join("\n"), l.unitPriceYen, extra, l.unitPriceYen * p.quantity + extra,
      ...(i === 0 ? [so.shippingFeeYen, so.discountYen, so.totalYen] : ["", "", ""]),
      a?.recipientName ?? "", a?.postalCode.replace(/^(\d{3})(\d{4})$/, "$1-$2") ?? "", a?.prefecture ?? "", a?.addressLine1 ?? "", a?.addressLine2 ?? "", a?.phoneNumber ?? "",
    ];
  });
});

const carrierWords: [RegExp, Carrier][] = [
  [/ヤマト|クロネコ/, Carrier.YAMATO], [/佐川/, Carrier.SAGAWA], [/郵便|ゆうパック|レターパック|クリックポスト/, Carrier.JAPAN_POST], [/^(そのほか|その他)$/, Carrier.OTHER],
];

/** 運送会社を入れた行を、発送の登録にする。waiting は、発送を待っている注文。そこにない注文は、済んでいるものとして触らない。 */
export function planShipping(rows: Row[], waiting: ShopOrder[]): Plan<ShipRequest> {
  const plan: Plan<ShipRequest> = { steps: [], troubles: [], same: 0 };
  const seen = new Map<string, { line: number; value: string }>();
  for (const r of rows) {
    const fail = (text: string) => { plan.troubles.push({ line: r.line, text }); };
    const number = (r.get("注文番号") ?? "").normalize("NFKC").toUpperCase();
    const carrierText = (r.get("運送会社") ?? "").normalize("NFKC");
    const typed = (r.get("送り状の番号") ?? "").normalize("NFKC");
    const order = waiting.find((o) => o.orderNumber.toUpperCase() === number)?.sellerOrder;
    if (!carrierText && !typed) { if (!seen.has(number)) plan.same++; continue; }
    if (!order) { if (!number) fail("注文番号がありません"); else plan.same++; continue; }
    if (/^\d(\.\d+)?E\+\d+$/i.test(typed)) { fail("送り状の番号が、表計算ソフトで省略されています。列の書式を「文字列」にして、入れ直してください"); continue; }
    const carrier = carrierWords.find(([word]) => word.test(carrierText))?.[1];
    if (carrier === undefined) { fail("運送会社は、ヤマト運輸、佐川急便、日本郵便、そのほか のどれかを入れてください"); continue; }
    const trackingNumber = typed.replaceAll(/[\s-]/g, "");
    if (!/^[0-9A-Za-z]{0,30}$/.test(trackingNumber)) { fail("送り状の番号は、英数字30文字までで入れてください"); continue; }
    if (!trackingNumber && carrier !== Carrier.OTHER) { fail("送り状の番号がありません。追跡がないときは、運送会社を「そのほか」にしてください"); continue; }
    const value = `${carrierLabels[carrier]} ${trackingNumber || "追跡なし"}`;
    const before = seen.get(number);
    if (before) {
      if (before.value !== value) fail(`同じ注文の${before.line}行目と、送り状が違います。1つの注文は1つの荷物で送ってください`);
      continue;
    }
    seen.set(number, { line: r.line, value });
    plan.steps.push({ title: `${number} ${order.lines[0]?.productName ?? ""}`, note: value, request: { sellerOrderId: order.id, carrier, trackingNumber } });
  }
  return plan;
}
