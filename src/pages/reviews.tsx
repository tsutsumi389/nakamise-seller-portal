import { useMutation } from "@connectrpc/connect-query";
import { type Review, SupportService } from "@nakamise/contracts/support/v1/support_service";
import { useState } from "react";
import { Link } from "react-router";
import { useShop } from "../app.tsx";
import { ReviewList } from "../shared/reviews.tsx";
import { Ask, Field, Head, text } from "../shared/ui.tsx";

export function ReviewsPage() {
  const shop = useShop();
  const [target, setTarget] = useState<Review>();
  const reply = useMutation(SupportService.method.replyReview, { meta: { done: "返事を載せました" } });
  return (
    <>
      <Head title="レビュー" />
      <ReviewList
        shopId={shop.id} about={(r) => <Link to={`/shops/${shop.id}/products/${r.productId}`}>{r.productName}</Link>}
        actions={(r) => <button className="button quiet small" onClick={() => setTarget(r)}>{r.reply ? "返事を直す" : "返事を書く"}</button>}
      />
      {target && (
        <Ask title="レビューに返事を書く" action="載せる" pending={reply.isPending} error={reply.error} onClose={() => { reply.reset(); setTarget(undefined); }}
          onSubmit={(f) => reply.mutate({ shopId: shop.id, reviewId: target.id, reply: text(f, "reply") }, { onSuccess: () => setTarget(undefined) })}>
          <Field label="返事" hint="商品の画面で、誰でも読めます">{(p) => <textarea {...p} name="reply" required maxLength={1000} defaultValue={target.reply} />}</Field>
        </Ask>
      )}
    </>
  );
}
