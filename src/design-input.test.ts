import assert from "node:assert/strict";
import { test } from "node:test";
import { create } from "@bufbuild/protobuf";
import { CoverLayout, HeadingFont, ShopDesignSchema } from "@nakamise/contracts/seller/v1/seller_service";
import { colors, designForm, moveUp, newSection, onColor, readDesign } from "./design-input.ts";

test("決める前は、最初の選択肢を選んだ形にする", () => {
  const f = designForm(undefined, []);
  assert.deepEqual([f.coverLayout, f.headingFont, f.color, f.sections], [CoverLayout.SIDE, HeadingFont.GOTHIC, "", []]);
});

test("保存した内容は、読んでそのまま送っても変わらない", () => {
  const d = create(ShopDesignSchema, {
    logoUrl: "https://example.com/a.png", color: "#2f4b6e", coverLayout: CoverLayout.WIDE, headingFont: HeadingFont.MINCHO, productLayout: 2,
    sections: [{ heading: "おすすめ", productIds: ["b", "x"] }],
  });
  const f = designForm(d, [{ productId: "b", name: "茶碗", imageUrl: "" }]);
  assert.deepEqual(f.sections[0]?.items.map((i) => [i.name, i.visible]), [["茶碗", true], ["販売していない商品", false]]);
  assert.deepEqual(create(ShopDesignSchema, assertObject(readDesign(f))), d);
});

const assertObject = (v: ReturnType<typeof readDesign>) => (typeof v === "string" ? assert.fail(v) : v);

test("中身のない段は、直し方を伝える", () => {
  const f = { ...designForm(undefined, []), sections: [{ ...newSection(), text: "文" }, { ...newSection(), heading: "見出し", text: " " }] };
  assert.match(String(readDesign(f)), /^段2に/);
});

test("色に重ねる文字の色", () => {
  assert.deepEqual(colors.map((c) => onColor(c.value)), ["#fff", "#fff", "#fff", "#fff", "#000", "#000", "#000", "#000"]);
});

test("1つ前と入れ替える", () => {
  assert.deepEqual(moveUp(["a", "b", "c"], 2), ["a", "c", "b"]);
  assert.deepEqual(moveUp(["a"], 0), ["a"]);
});
