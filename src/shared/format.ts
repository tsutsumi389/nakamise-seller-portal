const number = new Intl.NumberFormat("ja-JP");
const day = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeZone: "Asia/Tokyo" });
const dateTime = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo" });

export const count = (n: bigint | number) => number.format(n);
export const yen = (n: bigint) => `${number.format(n)}円`;
export const dateLabel = (t: { seconds: bigint } | undefined) => (t ? dateTime.format(Number(t.seconds) * 1000) : "");

export const dayLabel = (t: { seconds: bigint } | undefined) => (t ? day.format(Number(t.seconds) * 1000) : "");

/** 1万分の1の単位の率を、百分率で書く。 */
export const percent = (bps: number) => `${number.format(bps / 100)}%`;

/** 0以上の整数だけを通す。全角の数字と、桁区切りのコンマも受け付ける。 */
export function parseInteger(text: string): bigint | undefined {
  const s = text.normalize("NFKC").replaceAll(",", "").trim();
  return /^\d{1,15}$/.test(s) ? BigInt(s) : undefined;
}

/** 百分率を、1万分の1の単位にする。小数は2桁まで。 */
export function parsePercent(text: string): number | undefined {
  const s = text.normalize("NFKC").trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return undefined;
  const bps = Math.round(Number(s) * 100);
  return bps <= 10_000 ? bps : undefined;
}
