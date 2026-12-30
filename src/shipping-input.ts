import { parseInteger } from "./shared/format.ts";

/** 運送会社の料金の区切りに合わせた地域。送料は、この単位で入力する。 */
export const areas = [
  { name: "北海道", prefectures: ["北海道"] },
  { name: "北東北", prefectures: ["青森県", "岩手県", "秋田県"] },
  { name: "南東北", prefectures: ["宮城県", "山形県", "福島県"] },
  { name: "関東", prefectures: ["茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県", "山梨県"] },
  { name: "信越", prefectures: ["新潟県", "長野県"] },
  { name: "北陸", prefectures: ["富山県", "石川県", "福井県"] },
  { name: "中部", prefectures: ["岐阜県", "静岡県", "愛知県", "三重県"] },
  { name: "関西", prefectures: ["滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県"] },
  { name: "中国", prefectures: ["鳥取県", "島根県", "岡山県", "広島県", "山口県"] },
  { name: "四国", prefectures: ["徳島県", "香川県", "愛媛県", "高知県"] },
  { name: "九州", prefectures: ["福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県"] },
  { name: "沖縄", prefectures: ["沖縄県"] },
];
type Area = (typeof areas)[number];
type Fee = { prefecture: string; feeYen: bigint };

/** 地域の送料。基本の送料と同じなら空、地域の中で違う額なら undefined。 */
export function areaFee(fees: Fee[], area: Area): string | undefined {
  const found = area.prefectures.map((p) => fees.find((f) => f.prefecture === p)?.feeYen);
  return found.every((f) => f === found[0]) ? String(found[0] ?? "") : undefined;
}

/** 入力から、都道府県ごとの送料を作る。地域の中で額が違うところは、空のままなら変えない。正しくなければ undefined。 */
export function readFees(input: (area: Area) => string, before: Fee[]): Fee[] | undefined {
  const res: Fee[] = [];
  for (const area of areas) {
    const typed = input(area);
    if (!typed) {
      if (areaFee(before, area) === undefined) res.push(...before.filter((f) => area.prefectures.includes(f.prefecture)));
      continue;
    }
    const feeYen = parseInteger(typed);
    if (feeYen === undefined) return undefined;
    res.push(...area.prefectures.map((prefecture) => ({ prefecture, feeYen })));
  }
  return res;
}

export type Period = { firstDate: string; lastDate: string };

/** 休む期間の誤り。なければ undefined。 */
export function periodProblem(periods: Period[]): string | undefined {
  if (periods.some((p) => !p.firstDate || !p.lastDate)) return "休む期間の、最初の日と最後の日を入れてください";
  if (periods.some((p) => p.lastDate < p.firstDate)) return "休む期間の最後の日を、最初の日より後にしてください";
  return undefined;
}

export const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

/** 2027-01-05 を 1月5日（火）にする。 */
export function shipByLabel(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${m}月${d}日（${weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()]}）`;
}

/** 日本時間の、いまの日付。YYYY-MM-DD の形。 */
export const todayInJapan = (now = Date.now()) => new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
