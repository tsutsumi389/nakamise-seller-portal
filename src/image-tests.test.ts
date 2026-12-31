import assert from "node:assert/strict";
import { test } from "node:test";
import { create, type MessageInitShape } from "@bufbuild/protobuf";
import { ExperimentVerdict, GetImageTestResultResponseSchema } from "@nakamise/contracts/analytics/v1/experiment_service";
import { ImageVariant } from "@nakamise/contracts/catalog/v1/image_test_service";
import { betterImage, imageRows, imageVerdict } from "./image-tests.ts";

const result = (r: MessageInitShape<typeof GetImageTestResultResponseSchema>) => create(GetImageTestResultResponseSchema, r);

test("開いた人と買った人の割合と差を並べる", () => {
  const rows = imageRows(result({
    a: { visitors: 1000n, opened: 100n, carted: 20n, buyers: 10n, salesYen: 30_000n }, b: { visitors: 1000n, opened: 140n, carted: 30n, buyers: 12n, salesYen: 36_000n },
    openRate: { value: 0.04, low: 0.0116, high: 0.0684 },
  }));
  assert.deepEqual([rows[1]?.a, rows[1]?.b], ["100人（10.0%）", "140人（14.0%）"]);
  assert.deepEqual(rows[1]?.difference, { value: "+4.0ポイント", range: "+1.2から+6.8ポイント", sure: true });
  assert.equal(rows[3]?.difference, undefined);
});

test("まだ誰も見ていなくても表示できる", () => {
  assert.equal(imageRows(result({ a: {}, b: {} }))[1]?.a, "0人（—）");
});

test("よく開かれても、買われなくなっていたら注意する", () => {
  const verdict = ExperimentVerdict.B_BETTER;
  assert.equal(betterImage(verdict), ImageVariant.B);
  assert.ok(!imageVerdict(result({ verdict, buyerRate: { value: -0.01, low: -0.03, high: 0.01 } }), false).warn);
  assert.ok(!imageVerdict(result({ verdict, buyerRate: { value: 0.02, low: 0.01, high: 0.03 } }), false).warn);
  assert.ok(imageVerdict(result({ verdict, buyerRate: { value: -0.02, low: -0.03, high: -0.01 } }), false).warn);
});
