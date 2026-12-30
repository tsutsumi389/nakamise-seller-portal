import { type Category, type Product, ProductStatus, type Sku, TaxCategory } from "@nakamise/contracts/catalog/v1/catalog_service";
import type { Plan, Row, Step, Trouble } from "./csv.ts";
import { productLabels } from "./labels.ts";
import { optionRows, type ProductForm, type SkuRow, toRequest, validate } from "./product-input.ts";
import { yen } from "./shared/format.ts";

export const productColumns = ["商品ID", "種類ID", "商品名", "説明", "カテゴリ", "消費税", "写真のURL", "管理番号", "呼び名", "価格", "状態"] as const;
export const requiredProductColumns = ["商品名", "管理番号", "価格"] as const;

/** id が空なら、新しく登録する。 */
export type ProductRequest = { id: string; idempotencyKey: string } & ReturnType<typeof toRequest>;

const taxText: Partial<Record<TaxCategory, string>> = { [TaxCategory.STANDARD]: "10%", [TaxCategory.REDUCED]: "8%" };
const active = (p: Product) => p.skus.filter((s) => s.active);

/** 同じ名前のカテゴリがありうるので、親の名前を付ける。 */
function pathOf(c: Category, all: Category[]): string {
  const parent = all.find((p) => p.id === c.parentId);
  return parent ? `${pathOf(parent, all)} > ${c.name}` : c.name;
}

export const productRows = (products: Product[], categories: Category[]): (string | bigint)[][] => {
  const paths = new Map(categories.map((c) => [c.id, pathOf(c, categories)]));
  return products.flatMap((p) => active(p).map((s) => [
    p.id, s.id, p.content?.name ?? "", p.content?.description ?? "", paths.get(p.content?.categoryId ?? "") ?? "", taxText[p.content?.taxCategory ?? 0] ?? "",
    p.content?.imageUrls.join("\n") ?? "", s.code, s.name, s.priceYen, productLabels[p.status].text,
  ]));
};

const shared = ["商品名", "説明", "カテゴリ", "消費税", "写真のURL"];
const editable = [ProductStatus.DRAFT, ProductStatus.IN_REVIEW, ProductStatus.PUBLISHED];

/**
 * 表と、いまの商品を比べて、登録と変更に分ける。
 * 表にない商品と種類は、そのまま残す。列ごと消したときも、その内容は変えない。
 */
export function planProducts(rows: Row[], products: Product[], categories: Category[]): Plan<ProductRequest> {
  const plan: Plan<ProductRequest> = { steps: [], troubles: [], same: 0 };
  // 販売を終えた商品の管理番号も、もう使えない。
  const owners = new Map(products.flatMap((p) => p.skus.map((s) => [s.code, p.id] as const)));
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const key = r.get("商品ID") || `new:${r.get("商品名")}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const used = new Map<string, number>();
  for (const group of groups.values()) {
    const troubles: Trouble[] = [];
    const id = group[0]?.get("商品ID") ?? "";
    const product = products.find((p) => p.id === id);
    if (id && !product) troubles.push({ line: group[0]?.line ?? 0, text: "この商品IDの商品はありません。新しい商品なら、商品IDを空にしてください" });
    for (const r of group) {
      const code = r.get("管理番号") ?? "";
      const owner = owners.get(code);
      const before = used.get(code);
      if (code && owner && owner !== id) troubles.push({ line: r.line, text: `管理番号「${code}」は、別の商品で使っています` });
      else if (code && before) troubles.push({ line: r.line, text: `管理番号「${code}」が${before}行目と重複しています` });
      used.set(code, r.line);
    }
    const step = troubles.length === 0 ? planProduct(group, product, categories, troubles) : undefined;
    plan.troubles.push(...troubles);
    if (troubles.length > 0) continue;
    if (step) plan.steps.push(step);
    else plan.same++;
  }
  plan.troubles.sort((a, b) => a.line - b.line);
  return plan;
}

function planProduct(group: Row[], product: Product | undefined, categories: Category[], troubles: Trouble[]): Step<ProductRequest> | undefined {
  const first = group[0];
  if (!first) return undefined;
  for (const r of group.slice(1)) {
    for (const column of shared) {
      const v = r.get(column);
      if (v && v !== first.get(column)) troubles.push({ line: r.line, text: `「${column}」が、同じ商品の${first.line}行目と違います` });
    }
  }
  const c = product?.content;
  const form: ProductForm = {
    name: first.get("商品名") ?? "", description: first.get("説明") ?? c?.description ?? "",
    categoryId: categoryOf(first, categories, troubles) ?? c?.categoryId ?? "", tax: taxOf(first, troubles) ?? c?.taxCategory ?? TaxCategory.STANDARD,
    images: first.get("写真のURL")?.split("\n") ?? c?.imageUrls ?? [],
    skus: product ? active(product).map(skuRow) : [], options: optionRows(c?.options ?? []),
  };
  const lines = new Map<string, number>();
  for (const r of group) {
    const skuId = r.get("種類ID");
    const code = r.get("管理番号") ?? "";
    const old = form.skus.find((s) => !!s.id && (skuId ? s.id === skuId : s.code === code));
    if (skuId && !old) { troubles.push({ line: r.line, text: "この種類IDの種類はありません。新しい種類なら、種類IDを空にしてください" }); continue; }
    if (old && lines.has(old.key)) { troubles.push({ line: r.line, text: `同じ種類が${lines.get(old.key)}行目にもあります` }); continue; }
    const next: SkuRow = { key: old?.key ?? `line-${r.line}`, id: old?.id ?? "", code, name: r.get("呼び名") ?? old?.name ?? "", price: (r.get("価格") ?? "").replace(/^[¥￥]|円$/g, "") };
    form.skus = old ? form.skus.map((s) => (s === old ? next : s)) : [...form.skus, next];
    lines.set(next.key, r.line);
  }
  for (const [field, text] of Object.entries(validate(form))) {
    const line = lines.get(field.replace(/^(code|price)-/, "")) ?? first.line;
    // カテゴリと税の間違いは、上で名前を示して伝えている。
    if (!troubles.some((t) => t.line === line)) troubles.push({ line, text: field.startsWith("price-") ? `価格は、${text}` : text });
  }
  if (troubles.length > 0) return undefined;
  const request: ProductRequest = { id: product?.id ?? "", idempotencyKey: crypto.randomUUID(), ...toRequest(form) };
  if (!product) return { title: form.name, note: `新しく登録（${form.skus.length}種類）`, request };
  const changes = changesOf(product, request, categories);
  if (changes.length === 0) return undefined;
  if (!editable.includes(product.status)) {
    troubles.push({ line: first.line, text: `${form.name}は、状態が「${productLabels[product.status].text}」なので変えられません` });
    return undefined;
  }
  return { title: c?.name ?? "", note: changes.join("\n"), request };
}

const skuRow = (s: Sku): SkuRow => ({ key: s.id, id: s.id, code: s.code, name: s.name, price: String(s.priceYen) });

function categoryOf(r: Row, categories: Category[], troubles: Trouble[]): string | undefined {
  const text = r.get("カテゴリ");
  if (text === undefined || text === "") return text;
  const plain = (s: string) => s.normalize("NFKC").replaceAll(/\s*>\s*/g, ">");
  const found = categories.filter((c) => plain(pathOf(c, categories)) === plain(text));
  const byName = found.length > 0 ? found : categories.filter((c) => c.name === text);
  if (byName.length === 1) return byName[0]?.id;
  troubles.push({ line: r.line, text: byName.length > 1 ? `カテゴリ「${text}」が2つ以上あります。「親 > ${text}」の形で書いてください` : `カテゴリ「${text}」はありません` });
  return undefined;
}

function taxOf(r: Row, troubles: Trouble[]): TaxCategory | undefined {
  const text = r.get("消費税")?.normalize("NFKC").replace("%", "").trim();
  if (!text) return undefined;
  if (text === "10" || text === "0.1") return TaxCategory.STANDARD;
  if (text === "8" || text === "0.08") return TaxCategory.REDUCED;
  troubles.push({ line: r.line, text: "消費税は 10% か 8% と書いてください" });
  return undefined;
}

function changesOf(p: Product, next: ProductRequest, categories: Category[]): string[] {
  const res: string[] = [];
  const add = (label: string, from: string, to: string) => { if (from !== to) res.push(`${label}: ${from || "（なし）"} → ${to || "（なし）"}`); };
  const [a, b] = [p.content, next.content];
  const category = (id: string) => categories.find((c) => c.id === id)?.name ?? "";
  add("商品名", a?.name ?? "", b.name);
  if ((a?.description ?? "").trim().replaceAll("\r\n", "\n") !== b.description) res.push("説明を変更");
  add("カテゴリ", category(a?.categoryId ?? ""), category(b.categoryId));
  add("消費税", taxText[a?.taxCategory ?? 0] ?? "", taxText[b.taxCategory] ?? "");
  if (a?.imageUrls.join("\n") !== b.imageUrls.join("\n")) res.push("写真を変更");
  for (const s of next.skus) {
    const old = p.skus.find((o) => o.id === s.id);
    if (!old) { res.push(`種類を追加: ${s.name || s.code} ${yen(s.priceYen)}`); continue; }
    const label = active(p).length > 1 ? `${old.name || old.code}の` : "";
    add(`${label}管理番号`, old.code, s.code);
    add(`${label}呼び名`, old.name, s.name);
    if (old.priceYen !== s.priceYen) res.push(`${label}価格: ${yen(old.priceYen)} → ${yen(s.priceYen)}`);
  }
  return res;
}
