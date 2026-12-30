import assert from "node:assert/strict";
import test from "node:test";
import { create } from "@bufbuild/protobuf";
import { CategorySchema, ProductSchema, ProductStatus } from "@nakamise/contracts/catalog/v1/catalog_service";
import { Carrier } from "@nakamise/contracts/fulfillment/v1/fulfillment_service";
import { StockSchema } from "@nakamise/contracts/inventory/v1/inventory_service";
import { SellerOrderStatus, ShopOrderSchema } from "@nakamise/contracts/order/v1/order_service";
import { CsvError, decode, readTable, toCsv } from "./csv.ts";
import { orderColumns, orderRows, placedBetween, planShipping, requiredOrderColumns } from "./csv-orders.ts";
import { planProducts, productColumns, productRows, requiredProductColumns } from "./csv-products.ts";
import { planStock, requiredStockColumns, stockColumns, stockRows } from "./csv-stock.ts";

const csv = (...lines: string[]) => lines.join("\n");

test("書き出した表を、そのまま読み戻せる", () => {
  const values = ['"藍"、白,赤', "1行目\n2行目", "=1+1", "-5cm", "@home", "普通"];
  const text = toCsv(["a", "b", "c", "d", "e", "f"], [values]);
  assert.ok(text.startsWith("\uFEFFa,b,c,d,e,f\r\n"));
  assert.ok(text.includes("'=1+1,'-5cm,'@home,普通"));
  const [row, ...rest] = readTable(text, ["a"]);
  assert.equal(rest.length, 0);
  assert.deepEqual(["a", "b", "c", "d", "e", "f"].map((c) => row?.get(c)), values);
  assert.equal(row?.get("g"), undefined);
});

test("Shift_JIS、空の行、足りない列、途中で終わるファイル", () => {
  assert.equal(decode(new Uint8Array([0x92, 0x83, 0x2c, 0x31]).buffer), "茶,1");
  assert.equal(decode(new TextEncoder().encode("茶,1").buffer), "茶,1");
  assert.deepEqual(readTable(csv("a,b", "1,2", ",", "", "3"), ["a"]).map((r) => [r.line, r.get("a"), r.get("b")]), [[2, "1", "2"], [5, "3", ""]]);
  assert.throws(() => readTable("a\n1", ["a", "価格"]), new CsvError("「価格」の列がありません。書き出したファイルの1行目を、そのまま残してください。"));
  assert.throws(() => readTable('a\n"1', ["a"]), CsvError);
  assert.throws(() => readTable("", ["a"]), CsvError);
});

const categories = [["c1", "食器", ""], ["c2", "皿", "c1"], ["c3", "布もの", ""], ["c4", "皿", "c3"]].map(([id, name, parentId]) => create(CategorySchema, { id, name, parentId }));
const sku = (id: string, name: string, priceYen: bigint, active = true) => ({ id, code: `code-${id}`, name, priceYen, active });
const product = (id: string, status: ProductStatus, skus: ReturnType<typeof sku>[]) => create(ProductSchema, {
  id, status, skus,
  content: { name: "茶碗", description: "手になじむ\n茶碗", categoryId: "c2", taxCategory: 1, imageUrls: ["https://example.com/a.png", "https://example.com/b.png"], options: [{ name: "のし", kind: 1, choices: [{ name: "内祝い" }] }] },
});
const products = [
  product("p1", ProductStatus.PUBLISHED, [sku("k1", "白", 1800n), sku("k2", "藍", 1980n), sku("k3", "赤", 1n, false)]),
  product("p2", ProductStatus.STOPPED, [sku("k9", "", 500n)]),
];
const planOf = (text: string) => planProducts(readTable(text, requiredProductColumns), products, categories);
const troublesOf = (text: string) => planOf(text).troubles.map((t) => `${t.line} ${t.text}`);

test("直していない商品の表では、何も変わらない", () => {
  const p = planOf(toCsv(productColumns, productRows(products, categories)));
  assert.deepEqual(p, { steps: [], troubles: [], same: 2 });
});

test("商品を変え、種類を足し、新しい商品を登録する", () => {
  const p = planOf(csv(
    "商品ID,種類ID,商品名,カテゴリ,消費税,管理番号,呼び名,価格",
    'p1,k2,茶碗,食器 > 皿,8%,code-k2,藍,"2,200円"', "p1,,,,,code-new,緑,2500",
    ",,湯呑,布もの,10%,y-1,小,1500", ",,湯呑,,,y-2,大,1900",
  ));
  assert.deepEqual(p.troubles, []);
  assert.deepEqual(p.steps.map((s) => [s.title, s.note]), [
    ["茶碗", "消費税: 10% → 8%\n藍の価格: 1,980円 → 2,200円\n種類を追加: 緑 2,500円"], ["湯呑", "新しく登録（2種類）"],
  ]);
  const [change, add] = p.steps.map((s) => s.request);
  // 表にない種類、説明、写真、選択肢は残る。
  assert.deepEqual(change?.skus.map((s) => [s.id, s.priceYen]), [["k1", 1800n], ["k2", 2200n], ["", 2500n]]);
  assert.equal(change?.content.description, "手になじむ\n茶碗");
  assert.equal(change?.content.imageUrls.length, 2);
  assert.equal(change?.content.options[0]?.name, "のし");
  assert.deepEqual([add?.id, add?.content.categoryId, add?.skus.length], ["", "c3", 2]);
});

test("商品の表の間違いを、行ごとに示す", () => {
  const head = "商品ID,種類ID,商品名,カテゴリ,消費税,管理番号,価格\n";
  assert.deepEqual(troublesOf(`${head}px,,茶碗,,,a,1`), ["2 この商品IDの商品はありません。新しい商品なら、商品IDを空にしてください"]);
  assert.deepEqual(troublesOf(`${head}p1,kx,茶碗,食器 > 皿,,a,1`), ["2 この種類IDの種類はありません。新しい種類なら、種類IDを空にしてください"]);
  assert.deepEqual(troublesOf(`${head}p1,k1,茶碗,食器 > 皿,,code-k1,1\np1,k1,茶碗,食器 > 皿,,b,1`), ["3 同じ種類が2行目にもあります"]);
  assert.deepEqual(troublesOf(`${head},,新,皿,,a,1`), ["2 カテゴリ「皿」が2つ以上あります。「親 > 皿」の形で書いてください"]);
  assert.deepEqual(troublesOf(`${head},,新,椀,,a,1`), ["2 カテゴリ「椀」はありません"]);
  assert.deepEqual(troublesOf(`${head},,新,食器,5%,a,1\n,,別,食器,,b,0`), ["2 消費税は 10% か 8% と書いてください", "3 価格は、1円から1億円の整数で入力してください"]);
  assert.deepEqual(troublesOf(`${head},,新,食器,,code-k1,1`), ["2 管理番号「code-k1」は、別の商品で使っています"]);
  assert.deepEqual(troublesOf(`${head},,新,食器,,a,1\n,,別,食器,,a,1`), ["3 管理番号「a」が2行目と重複しています"]);
  assert.deepEqual(troublesOf(`${head},,新,食器,,a,1\n,,新,布もの,,b,1`), ["3 「カテゴリ」が、同じ商品の2行目と違います"]);
  assert.deepEqual(troublesOf(`${head}p2,k9,茶碗,食器 > 皿,,code-k9,501`), ["2 茶碗は、状態が「運営が停止」なので変えられません"]);
});

const stocks = [["k1", "a", 10n, 3n], ["k2", "b", 5n, 0n], ["k3", "c", 0n, 0n]].map(([skuId, skuCode, onHand, reserved]) =>
  create(StockSchema, { skuId: String(skuId), skuCode: String(skuCode), name: `商品${skuCode}`, onHand: BigInt(onHand ?? 0), reserved: BigInt(reserved ?? 0) }));

test("在庫の表は、数を入れた行だけを使う", () => {
  assert.deepEqual(planStock(readTable(toCsv(stockColumns, stockRows(stocks)), requiredStockColumns), stocks), { steps: [], troubles: [], same: 3 });
  const p = planStock(readTable(csv("管理番号,実際の数,入荷した数,数えた数,メモ", "a,999,１２,,春の分", "b,,,0,", "c,,,0,"), requiredStockColumns), stocks);
  assert.deepEqual(p.troubles, []);
  assert.equal(p.same, 1);
  assert.deepEqual(p.steps.map((s) => [s.note, s.request.kind, s.request.skuId, s.request.quantity, s.request.note]), [["入荷: 10 + 12", "receive", "k1", 12n, "春の分"], ["実際の数: 5 → 0", "count", "k2", 0n, ""]]);
  const bad = planStock(readTable(csv("管理番号,入荷した数,数えた数", "a,1,1", "x,1,", "a,,2", "b,0,", "b,1,", "c,,x"), requiredStockColumns), stocks);
  assert.deepEqual(bad.troubles.map((t) => t.line), [2, 3, 4, 5, 6, 7]);
  assert.equal(bad.steps.length, 0);
});

const order = (id: string, orderNumber: string, day: string) => create(ShopOrderSchema, {
  orderNumber, placedAt: { seconds: BigInt(Date.parse(`${day}T15:00:00Z`) / 1000) },
  shippingAddress: { recipientName: "見本 花子", postalCode: "1110032", prefecture: "東京都", addressLine1: "浅草1-1", phoneNumber: "0300000000" },
  sellerOrder: {
    id, status: SellerOrderStatus.CONFIRMED, shipBy: "2026-12-30", shippingFeeYen: 500n, totalYen: 8800n,
    lines: [
      { skuId: "k1", productName: "茶碗", unitPriceYen: 1000n, quantity: 3n, optionsYen: 1300n, amountYen: 4300n, customizations: [{ quantity: 2n, answers: [{ option: "名入れ", value: "太郎", extraYen: 500n }, { option: "のし", value: "内祝い" }] }, { quantity: 1n, answers: [{ option: "包装", value: "箱", extraYen: 300n }] }] },
      { skuId: "k2", productName: "皿", unitPriceYen: 4000n, quantity: 1n, amountYen: 4000n },
    ],
  },
});

test("注文の表は、選んだことごとに分け、額を足すと合う", () => {
  const rows = readTable(toCsv(orderColumns, orderRows([order("o1", "ABC-1", "2026-12-25")], new Map([["k1", "a"]]))), requiredOrderColumns);
  assert.deepEqual(rows.map((r) => ["管理番号", "数量", "選んだこと", "追加の料金", "小計", "合計"].map((c) => r.get(c))), [
    ["a", "2", "名入れ: 太郎\nのし: 内祝い", "1000", "3000", "8800"], ["a", "1", "包装: 箱", "300", "1300", ""], ["", "1", "", "0", "4000", ""],
  ]);
  assert.equal(rows[0]?.get("郵便番号"), "111-0032");
  const o = order("o1", "ABC-1", "2026-12-25"); // 日本時間では26日
  assert.deepEqual([placedBetween(o, "2026-12-26", "2026-12-26"), placedBetween(o, "", "2026-12-25"), placedBetween(o, "2026-12-27", "")], [true, false, false]);
});

test("送り状の番号を入れた注文だけを、発送にする", () => {
  const waiting = [order("o1", "ABC-1", "2026-12-25"), order("o2", "ABC-2", "2026-12-25"), order("o3", "ABC-3", "2026-12-25")];
  const plan = (...lines: string[]) => planShipping(readTable(csv("注文番号,運送会社,送り状の番号", ...lines), requiredOrderColumns), waiting);
  const p = plan("ABC-1,ヤマト,1234-5678-9012", "ABC-1,,", "abc-2,その他,", "ABC-2,その他,", "ABC-3,,", "ABC-9,佐川急便,1");
  assert.deepEqual(p.troubles, []);
  assert.equal(p.same, 2);
  assert.deepEqual(p.steps.map((s) => s.request), [
    { sellerOrderId: "o1", carrier: Carrier.YAMATO, trackingNumber: "123456789012" }, { sellerOrderId: "o2", carrier: Carrier.OTHER, trackingNumber: "" },
  ]);
  const bad = plan("ABC-1,日本郵便,1.23457E+11", "ABC-1,飛脚,1", "ABC-1,,1", "ABC-1,佐川急便,", "ABC-1,佐川急便,あ", "ABC-2,佐川急便,1", "ABC-2,佐川急便,2");
  assert.deepEqual(bad.troubles.map((t) => t.line), [2, 3, 4, 5, 6, 8]);
});
