/** 分析の期間の選び方。 */
export const periods = [
  { id: "7", text: "7日間" },
  { id: "30", text: "30日間" },
  { id: "90", text: "90日間" },
  { id: "month", text: "今月" },
  { id: "last", text: "先月" },
] as const;

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** 日本時間の期間。どちらの日も含む。知らない選び方なら30日間。 */
export function periodOf(id: string, now: Date): { from: string; to: string } {
  const jst = now.getTime() + 9 * 3_600_000;
  const t = new Date(jst);
  if (id === "month") return { from: day(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1)), to: day(jst) };
  if (id === "last") return { from: day(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1)), to: day(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 0)) };
  const days = id === "7" || id === "90" ? Number(id) : 30;
  return { from: day(jst - (days - 1) * 86_400_000), to: day(jst) };
}

/** 目盛りの上の端。1、2、5 に0を付けた、きりのよい数にする。 */
export function niceMax(max: number): number {
  if (max <= 10) return 10;
  const unit = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 5, 10].find((n) => n * unit >= max) ?? 10) * unit;
}
