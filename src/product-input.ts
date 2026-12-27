import { TaxCategory } from "@nakamise/contracts/catalog/v1/catalog_service";
import { parseInteger } from "./shared/format.ts";

export type SkuRow = { key: string; id: string; code: string; name: string; price: string };
export type ProductForm = { name: string; description: string; categoryId: string; tax: TaxCategory; images: string[]; skus: SkuRow[] };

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
  return errors;
}

function isHttps(s: string): boolean {
  return URL.canParse(s) && new URL(s).protocol === "https:";
}

/** APIに送る形にする。validate を通った入力だけを渡す。 */
export function toRequest(f: ProductForm) {
  return {
    content: { name: f.name.trim(), description: f.description.trim(), categoryId: f.categoryId, taxCategory: f.tax, imageUrls: f.images.map((s) => s.trim()).filter(Boolean) },
    skus: f.skus.map((s) => ({ id: s.id, code: s.code.trim(), name: s.name.trim(), priceYen: parseInteger(s.price) ?? 0n })),
  };
}
