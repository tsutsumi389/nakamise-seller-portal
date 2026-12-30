import type { Stock } from "@nakamise/contracts/inventory/v1/inventory_service";
import type { Plan, Row } from "./csv.ts";
import { count, parseInteger } from "./shared/format.ts";

export const stockColumns = ["種類ID", "商品", "管理番号", "実際の数", "注文で確保", "売れる数", "入荷した数", "数えた数", "メモ"] as const;
export const requiredStockColumns = ["管理番号"] as const;

export type StockRequest = { kind: "receive" | "count"; skuId: string; quantity: bigint; note: string; idempotencyKey: string };

/** 入荷した数と数えた数は、空にして渡す。 */
export const stockRows = (stocks: Stock[]): (string | bigint)[][] =>
  stocks.map((s) => [s.skuId, s.name, s.skuCode, s.onHand, s.reserved, s.available, "", "", ""]);

/**
 * 「入荷した数」か「数えた数」を入れた行だけを使う。
 * 書き出した後に売れた分を戻してしまうので、「実際の数」を直しても使わない。
 */
export function planStock(rows: Row[], stocks: Stock[]): Plan<StockRequest> {
  const plan: Plan<StockRequest> = { steps: [], troubles: [], same: 0 };
  const seen = new Map<string, number>();
  for (const r of rows) {
    const fail = (text: string) => { plan.troubles.push({ line: r.line, text }); };
    const [received, counted] = [r.get("入荷した数"), r.get("数えた数")];
    if (!received && !counted) { plan.same++; continue; }
    if (received && counted) { fail("「入荷した数」と「数えた数」は、どちらか片方だけに入れてください"); continue; }
    const id = r.get("種類ID");
    const stock = stocks.find((s) => (id ? s.skuId === id : s.skuCode === r.get("管理番号")));
    if (!stock) { fail("この商品は見つかりません。種類IDか管理番号を確かめてください"); continue; }
    const before = seen.get(stock.skuId);
    if (before) { fail(`同じ商品が${before}行目にもあります`); continue; }
    seen.set(stock.skuId, r.line);
    const quantity = parseInteger(received || counted || "");
    if (quantity === undefined || (received && quantity === 0n)) { fail(received ? "「入荷した数」には1以上の整数を入れてください" : "「数えた数」には0以上の整数を入れてください"); continue; }
    if (counted && quantity < stock.reserved) { fail(`注文で${count(stock.reserved)}点を確保しているので、それより少なくできません`); continue; }
    if (counted && quantity === stock.onHand) { plan.same++; continue; }
    plan.steps.push({
      title: stock.name, note: received ? `入荷: ${count(stock.onHand)} + ${count(quantity)}` : `実際の数: ${count(stock.onHand)} → ${count(quantity)}`,
      request: { kind: received ? "receive" : "count", skuId: stock.skuId, quantity, note: (r.get("メモ") ?? "").slice(0, 500), idempotencyKey: crypto.randomUUID() },
    });
  }
  return plan;
}
