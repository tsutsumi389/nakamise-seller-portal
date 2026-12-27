import { useMutation } from "@connectrpc/connect-query";
import { Party, SupportService, type Thread, ThreadStatus } from "@nakamise/contracts/support/v1/support_service";
import { useState } from "react";
import { useParams } from "react-router";
import { useShop } from "../app.tsx";
import { ThreadList, ThreadView } from "../shared/threads.tsx";
import { Ask, Field, text } from "../shared/ui.tsx";

const filters = [
  { status: ThreadStatus.UNSPECIFIED, text: "すべて" },
  { status: ThreadStatus.ESCALATED, text: "運営に相談中" },
];

export function MessagesPage() {
  const shop = useShop();
  return <ThreadList title="メッセージ" shopId={shop.id} filters={filters} empty="メッセージはありません" />;
}

export function MessagePage() {
  const shop = useShop();
  const { threadId = "" } = useParams();
  const [asking, setAsking] = useState(false);
  const escalate = useMutation(SupportService.method.escalateThread, { meta: { done: "運営に相談しました" } });
  const base = `/shops/${shop.id}`;
  const about = (t: Thread) => (t.productId ? `${base}/products/${t.productId}` : `${base}/orders/${t.sellerOrderId}`);
  return (
    <>
      <ThreadView
        id={threadId} me={Party.SHOP} back={{ to: `${base}/messages`, text: "メッセージの一覧" }} about={about}
        actions={(t) => t.status !== ThreadStatus.ESCALATED && <button className="button quiet" onClick={() => setAsking(true)}>運営に相談する</button>}
      />
      {asking && (
        <Ask title="運営に相談しますか？" action="相談する" pending={escalate.isPending} error={escalate.error} onClose={() => setAsking(false)}
          onSubmit={(f) => escalate.mutate({ threadId, body: text(f, "body") }, { onSuccess: () => setAsking(false) })}>
          <p>運営が、これまでのやり取りを読んで間に入ります。相談の内容は、お客さまにも見えます。</p>
          <Field label="相談したいこと">{(p) => <textarea {...p} name="body" required maxLength={2000} />}</Field>
        </Ask>
      )}
    </>
  );
}
