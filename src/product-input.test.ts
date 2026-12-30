import assert from "node:assert/strict";
import test from "node:test";
import { create } from "@bufbuild/protobuf";
import { ProductOptionSchema } from "@nakamise/contracts/catalog/v1/catalog_service";
import { type ProductForm, optionRows, optionTemplates, toRequest, validate } from "./product-input.ts";

const form = (change: Partial<ProductForm> = {}): ProductForm => ({
  name: "湯のみ", description: "", categoryId: "c", tax: 1, images: ["https://example.com/a.png", " "],
  skus: [{ key: "1", id: "", code: "a", name: "小", price: "1,200" }], options: [], ...change,
});

test("正しい入力を送る形にする", () => {
  assert.deepEqual(validate(form()), {});
  assert.deepEqual(toRequest(form()), {
    content: { name: "湯のみ", description: "", categoryId: "c", taxCategory: 1, imageUrls: ["https://example.com/a.png"], options: [] },
    skus: [{ id: "", code: "a", name: "小", priceYen: 1200n }],
  });
});

test("間違いを項目ごとに示す", () => {
  const sku = { id: "", name: "" };
  const errors = validate(form({
    name: " ", categoryId: "", images: ["http://example.com/a.png", "javascript:alert(1)"],
    skus: [{ ...sku, key: "1", code: "a", price: "0" }, { ...sku, key: "2", code: "a ", price: "x" }, { ...sku, key: "3", code: "", price: "100000001" }],
  }));
  assert.deepEqual(Object.keys(errors).sort(), ["categoryId", "code-1", "code-2", "code-3", "image-0", "image-1", "name", "price-1", "price-2", "price-3"]);
});

test("選択肢を送る形にし、読み戻す", () => {
  const options = optionTemplates.slice(0, 4).map((t) => t.make());
  const [, wrap, engrave] = options;
  if (wrap?.choices[1]) wrap.choices[1].extra = "３００";
  if (engrave) Object.assign(engrave, { required: true, extra: "500" });
  assert.deepEqual(validate(form({ options })), {});
  const sent = toRequest(form({ options })).content.options;
  assert.deepEqual(sent[1], { name: "包装", required: false, note: "", kind: 1, choices: [{ name: "包装紙", extraYen: 0n }, { name: "贈答用の箱", extraYen: 300n }] });
  assert.deepEqual(sent[2], { name: "名入れ", required: true, note: "入れる文字を、そのまま入力してください", kind: 2, maxLength: 10, extraYen: 500n });
  const read = optionRows(sent.map((o) => create(ProductOptionSchema, o)));
  assert.deepEqual(toRequest(form({ options: read })).content.options, sent);
});

test("選択肢の間違いを示す", () => {
  const [noshi, , engrave, , other] = optionTemplates.map((t) => t.make());
  assert.ok(noshi && engrave && other);
  Object.assign(engrave, { name: "のし", maxLength: "0", extra: "-1" });
  const errors = validate(form({ options: [noshi, engrave, other] }));
  assert.deepEqual(Object.keys(errors).map((k) => k.split("-")[0]).sort(), ["choice", "extra", "length", "option", "option", "option"]);
});
