import { CustomerSegment, type HourOrders } from "@nakamise/contracts/analytics/v1/analytics_service";

/** お客さまの層の呼び名、分け方、次にできること。分け方は API の CustomerSegment と同じ。 */
export const segmentLabels: Record<CustomerSegment, { text: string; rule: string; hint: string }> = {
  [CustomerSegment.UNSPECIFIED]: { text: "", rule: "", hint: "" },
  [CustomerSegment.NEW]: { text: "はじめて", rule: "90日以内に、はじめて買った", hint: "同梱のお便りなどで、2回目のきっかけを作る" },
  [CustomerSegment.REPEAT]: { text: "2回目", rule: "2回買い、最後が90日以内", hint: "合わせて使える商品を増やす" },
  [CustomerSegment.LOYAL]: { text: "常連", rule: "3回以上買い、最後が90日以内", hint: "新しい商品や限定品を用意する" },
  [CustomerSegment.COOLING]: { text: "離れかけ", rule: "最後が91日から180日前", hint: "クーポンや季節の商品で、思い出してもらう" },
  [CustomerSegment.LAPSED]: { text: "離れた", rule: "最後が181日以上前", hint: "はじめに買った商品と、レビューを見直す" },
};

/** 全体に占める割合。1万分の1の単位で、百分率の整数に丸める。 */
export const shareOf = (part: bigint, whole: bigint): number => (whole === 0n ? 0 : Math.round((Number(part) / Number(whole)) * 100) * 100);

export const weekdays = ["月", "火", "水", "木", "金", "土", "日"];
export const slotHours = 3;

/** 曜日ごとに、時刻を3時間ずつまとめた注文の数。 */
export function hourGrid(hours: Pick<HourOrders, "weekday" | "hour" | "orders">[]): number[][] {
  const grid = weekdays.map(() => new Array<number>(24 / slotHours).fill(0));
  for (const h of hours) {
    const row = grid[h.weekday - 1];
    const slot = Math.floor(h.hour / slotHours);
    if (row?.[slot] !== undefined) row[slot] += Number(h.orders);
  }
  return grid;
}
