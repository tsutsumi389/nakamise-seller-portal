import assert from "node:assert/strict";
import test from "node:test";
import { type ProductForm, toRequest, validate } from "./product-input.ts";

const form = (change: Partial<ProductForm> = {}): ProductForm => ({
  name: "湯のみ", description: "", categoryId: "c", tax: 1, images: ["https://example.com/a.png", " "],
  skus: [{ key: "1", id: "", code: "a", name: "小", price: "1,200" }], ...change,
});

test("正しい入力を送る形にする", () => {
  assert.deepEqual(validate(form()), {});
  assert.deepEqual(toRequest(form()), {
    content: { name: "湯のみ", description: "", categoryId: "c", taxCategory: 1, imageUrls: ["https://example.com/a.png"] },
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
