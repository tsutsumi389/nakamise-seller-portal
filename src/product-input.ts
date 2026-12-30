import { OptionKind, type ProductOption, TaxCategory } from "@nakamise/contracts/catalog/v1/catalog_service";
import { parseInteger } from "./shared/format.ts";

export type SkuRow = { key: string; id: string; code: string; name: string; price: string };
export type ProductForm = { name: string; description: string; categoryId: string; tax: TaxCategory; images: string[]; skus: SkuRow[]; options: OptionRow[] };

export type ChoiceRow = { key: string; name: string; extra: string };
/** 注文のときに選ぶか、入力すること。text なら choices を、そうでなければ maxLength と extra を使わない。 */
export type OptionRow = { key: string; name: string; text: boolean; required: boolean; note: string; choices: ChoiceRow[]; maxLength: string; extra: string };

const maxPrice = 100_000_000n;

/** 入力の間違い。項目の名前ごとに、説明を1つ返す。 */
export function validate(f: ProductForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!f.name.trim()) errors.name = "商品名を入力してください";
  if (!f.categoryId) errors.categoryId = "カテゴリを選んでください";
  f.images.forEach((url, i) => {
    if (url.trim() && !isHttps(url.trim())) errors[`image-${i}`] = "https:// で始まる画像のURLを入力してください";
  });
  const codes = new Map<string, number>();
  for (const s of f.skus) codes.set(s.code.trim(), (codes.get(s.code.trim()) ?? 0) + 1);
  for (const s of f.skus) {
    const price = parseInteger(s.price);
    if (!s.code.trim()) errors[`code-${s.key}`] = "管理番号を入力してください";
    else if ((codes.get(s.code.trim()) ?? 0) > 1) errors[`code-${s.key}`] = "管理番号が重複しています";
    if (price === undefined || price < 1n || price > maxPrice) errors[`price-${s.key}`] = "1円から1億円の整数で入力してください";
  }
  const names = f.options.map((o) => o.name.trim());
  for (const o of f.options) {
    if (!o.name.trim()) errors[`option-${o.key}`] = "名前を入力してください";
    else if (names.filter((n) => n === o.name.trim()).length > 1) errors[`option-${o.key}`] = "同じ名前があります";
    if (o.text) {
      const length = parseInteger(o.maxLength);
      if (length === undefined || length < 1n || length > 200n) errors[`length-${o.key}`] = "1から200で入力してください";
      if (extraOf(o.extra) === undefined) errors[`extra-${o.key}`] = "0円から100万円で入力してください";
      continue;
    }
    const choices = o.choices.map((c) => c.name.trim());
    for (const c of o.choices) {
      if (!c.name.trim()) errors[`choice-${c.key}`] = "名前を入力してください";
      else if (choices.filter((n) => n === c.name.trim()).length > 1) errors[`choice-${c.key}`] = "同じ名前があります";
      if (extraOf(c.extra) === undefined) errors[`extra-${c.key}`] = "0円から100万円で入力してください";
    }
  }
  return errors;
}

/** 追加の料金。空なら 0。 */
function extraOf(s: string): bigint | undefined {
  const n = parseInteger(s || "0");
  return n !== undefined && n <= 1_000_000n ? n : undefined;
}

export const newChoice = (name = "", extra = ""): ChoiceRow => ({ key: crypto.randomUUID(), name, extra });

const option = (name: string, change: Partial<OptionRow>): OptionRow =>
  ({ key: crypto.randomUUID(), name, text: false, required: false, note: "", choices: [], maxLength: "20", extra: "", ...change });

/** よく使う選択肢のひな型。足した後に直せる。 */
export const optionTemplates: { label: string; make: () => OptionRow }[] = [
  { label: "のし", make: () => option("のし", { choices: ["お祝い（紅白蝶結び）", "結婚祝い（結び切り）", "内祝い", "御礼"].map((n) => newChoice(n)) }) },
  { label: "包装", make: () => option("包装", { choices: [newChoice("包装紙"), newChoice("贈答用の箱")] }) },
  { label: "名入れ", make: () => option("名入れ", { text: true, maxLength: "10", note: "入れる文字を、そのまま入力してください" }) },
  { label: "メッセージカード", make: () => option("メッセージカード", { text: true, maxLength: "100" }) },
  { label: "そのほかの、選ぶもの", make: () => option("", { choices: [newChoice()] }) },
  { label: "そのほかの、入力するもの", make: () => option("", { text: true }) },
];

export const optionRows = (options: ProductOption[]): OptionRow[] =>
  options.map((o) => option(o.name, {
    text: o.kind === OptionKind.TEXT, required: o.required, note: o.note, maxLength: String(o.maxLength || 20), extra: o.extraYen ? String(o.extraYen) : "",
    choices: o.choices.map((c) => newChoice(c.name, c.extraYen ? String(c.extraYen) : "")),
  }));

function isHttps(s: string): boolean {
  return URL.canParse(s) && new URL(s).protocol === "https:";
}

/** APIに送る形にする。validate を通った入力だけを渡す。 */
export function toRequest(f: ProductForm) {
  return {
    content: { name: f.name.trim(), description: f.description.trim(), categoryId: f.categoryId, taxCategory: f.tax, imageUrls: f.images.map((s) => s.trim()).filter(Boolean),
      options: f.options.map((o) => ({
        name: o.name.trim(), required: o.required, note: o.note.trim(),
        ...(o.text
          ? { kind: OptionKind.TEXT, maxLength: Number(parseInteger(o.maxLength)), extraYen: extraOf(o.extra) ?? 0n }
          : { kind: OptionKind.CHOICE, choices: o.choices.map((c) => ({ name: c.name.trim(), extraYen: extraOf(c.extra) ?? 0n })) }),
      })),
    },
    skus: f.skus.map((s) => ({ id: s.id, code: s.code.trim(), name: s.name.trim(), priceYen: parseInteger(s.price) ?? 0n })),
  };
}
