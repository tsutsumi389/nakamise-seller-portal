import { type Difference, ExperimentVerdict, type GetImageTestResultResponse, type ImageVariantResult } from "@nakamise/contracts/analytics/v1/experiment_service";
import { ImageTestState, ImageVariant } from "@nakamise/contracts/catalog/v1/image_test_service";
import { count, yen } from "./shared/format.ts";
import type { Label } from "./shared/ui.tsx";

export const imageTestLabels: Record<ImageTestState, Label> = {
  [ImageTestState.UNSPECIFIED]: { text: "不明", tone: "off" },
  [ImageTestState.RUNNING]: { text: "テスト中", tone: "good" },
  [ImageTestState.AWAITING_DECISION]: { text: "選ぶのを待っている", tone: "wait" },
  [ImageTestState.FINISHED]: { text: "終了", tone: "off" },
};

export const imageNames: Record<ImageVariant, string> = {
  [ImageVariant.UNSPECIFIED]: "", [ImageVariant.A]: "A（はじめの写真）", [ImageVariant.B]: "B（試した写真）",
};

/** 判定で、よかったほう。差がなければ undefined。 */
export const betterImage = (v: ExperimentVerdict): ImageVariant | undefined =>
  v === ExperimentVerdict.A_BETTER ? ImageVariant.A : v === ExperimentVerdict.B_BETTER ? ImageVariant.B : undefined;

const sure = (d: Difference | undefined) => !!d && (d.low > 0 || d.high < 0);

/** 判定と、その読み方。finished は、終えたテストのとき true。 */
export function imageVerdict(r: GetImageTestResultResponse, finished: boolean): { title: string; text: string; warn?: boolean } {
  switch (r.verdict) {
    case ExperimentVerdict.A_BETTER:
    case ExperimentVerdict.B_BETTER: {
      const b = r.verdict === ExperimentVerdict.B_BETTER;
      const title = `${b ? "B" : "A"}のほうが、商品を開いた人の割合が高い`;
      // よく開かれても、思っていた品と違えば買われない。
      if (sure(r.buyerRate) && (r.buyerRate?.value ?? 0) > 0 !== b) return { title, text: `ただし、買った人の割合は${b ? "A" : "B"}のほうが高くなりました。写真と品物の印象が違っていないかを確かめてください。`, warn: true };
      return { title, text: "偶然とは考えにくい差があります。" };
    }
    case ExperimentVerdict.NO_DIFFERENCE: return { title: "はっきりした差は見つからなかった", text: "この人数では、偶然の差と区別できません。好きなほうを選んで構いません。" };
    case ExperimentVerdict.TOO_FEW: return { title: "人数が足りない", text: "AとBのどちらにも、商品を開いた人が10人以上要ります。この数字では決められません。" };
    case ExperimentVerdict.UNEVEN: return { title: "AとBの人数の割れ方がおかしい", text: "記録に不具合があるかもしれません。この結果は使わないでください。", warn: true };
    default: return finished
      ? { title: "途中で終えたので、判定はない", text: "決めた期間の最後まで続けると判定します。" }
      : { title: "まだ途中", text: "途中の差は、偶然のことがよくあります。期間が過ぎると判定します。" };
  }
}

const points = new Intl.NumberFormat("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });
const share = new Intl.NumberFormat("ja-JP", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const rate = (n: bigint, all: bigint) => (all > 0n ? share.format(Number(n) / Number(all)) : "—");
const difference = (d: Difference | undefined) => {
  if (!d) return undefined;
  const write = (n: number) => points.format(n * 100);
  return { value: `${write(d.value)}ポイント`, range: `${write(d.low)}から${write(d.high)}ポイント`, sure: sure(d) };
};

export type Row = { label: string; a: string; b: string; difference?: ReturnType<typeof difference> };
export function imageRows(r: GetImageTestResultResponse): Row[] {
  const row = (label: string, write: (v: ImageVariantResult) => string, d?: Row["difference"]): Row => ({ label, a: r.a ? write(r.a) : "—", b: r.b ? write(r.b) : "—", difference: d });
  const people = (n: (v: ImageVariantResult) => bigint) => (v: ImageVariantResult) => `${count(n(v))}人（${rate(n(v), v.visitors)}）`;
  return [
    row("一覧で見た人", (v) => `${count(v.visitors)}人`),
    row("商品を開いた人", people((v) => v.opened), difference(r.openRate)),
    row("カートに入れた人", people((v) => v.carted)),
    row("買った人", people((v) => v.buyers), difference(r.buyerRate)),
    row("この商品の売上", (v) => yen(v.salesYen)),
  ];
}
