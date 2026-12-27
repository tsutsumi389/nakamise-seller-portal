import { useInfiniteQuery, useMutation } from "@connectrpc/connect-query";
import { FulfillmentService } from "@nakamise/contracts/fulfillment/v1/fulfillment_service";
import { OrderService, type Return, ReturnStatus, type SellerOrder } from "@nakamise/contracts/order/v1/order_service";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useShop } from "../app.tsx";
import { reasonLabels, returnLabels } from "../labels.ts";
import { count, dateLabel, yen } from "../shared/format.ts";
import { Ask, Empty, Field, Head, Loaded, More, ProductImage, State, text } from "../shared/ui.tsx";

const filters = [
  { status: ReturnStatus.UNSPECIFIED, text: "すべて" },
  { status: ReturnStatus.REQUESTED, text: "返事待ち" },
  { status: ReturnStatus.APPROVED, text: "商品の到着待ち" },
  { status: ReturnStatus.REFUNDED, text: "返金済み" },
];

type Target = { kind: "approve" | "reject" | "inspect"; item: Return; order: SellerOrder };

export function ReturnsPage() {
  const shop = useShop();
  const [search] = useSearchParams();
  const [target, setTarget] = useState<Target>();
  // 検品の結果は少し遅れて反映する。その間に二度押しさせない。
  const [inspected, setInspected] = useState<string[]>([]);
  const status = Number(search.get("status") ?? 0) as ReturnStatus;
  const returns = useInfiniteQuery(OrderService.method.listShopReturns, { shopId: shop.id, status, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined,
    refetchInterval: (q) => {
      const list = q.state.data?.pages.flatMap((p) => p.returns) ?? [];
      const moving = list.some(({ return: r }) => r && (r.status === ReturnStatus.REFUNDING || (r.status === ReturnStatus.APPROVED && inspected.includes(r.id))));
      return moving ? 2_000 : 30_000;
    },
  });
  return (
    <>
      <Head title="返品" />
      <nav className="tabs" aria-label="状態で絞る">
        {filters.map((f) => <Link key={f.status} to={f.status ? `?status=${f.status}` : "?"} aria-current={status === f.status ? "page" : undefined}>{f.text}</Link>)}
      </nav>
      <Loaded query={returns}>
        {(d) => {
          const list = d.pages.flatMap((p) => p.returns);
          if (list.length === 0) return <Empty title="返品はありません" />;
          return (
            <div className="stack">
              {list.map(({ return: r, sellerOrder: o, orderNumber }) => r && o && (
                <section className="panel" key={r.id}>
                  <header className="head">
                    <h2><Link to={`/shops/${shop.id}/orders/${o.id}`}>注文 {orderNumber}</Link></h2>
                    <State label={returnLabels[r.status]} />
                  </header>
                  <ReturnDetail item={r} order={o} />
                  {r.status === ReturnStatus.REQUESTED && (
                    <div className="actions return-actions">
                      <button className="button" onClick={() => setTarget({ kind: "approve", item: r, order: o })}>返品を認める</button>
                      <button className="button quiet" onClick={() => setTarget({ kind: "reject", item: r, order: o })}>断る</button>
                    </div>
                  )}
                  {r.status === ReturnStatus.APPROVED && (inspected.includes(r.id) ? <p className="sub return-actions" role="status">返金の額を計算しています</p> : (
                    <div className="actions return-actions"><button className="button" onClick={() => setTarget({ kind: "inspect", item: r, order: o })}>届いた商品の検品を登録する</button></div>
                  ))}
                </section>
              ))}
              <More query={returns} />
            </div>
          );
        }}
      </Loaded>
      {target?.kind === "inspect" && <Inspect {...target} onDone={() => setInspected((ids) => [...ids, target.item.id])} onClose={() => setTarget(undefined)} />}
      {target && target.kind !== "inspect" && <Answer {...target} kind={target.kind} onClose={() => setTarget(undefined)} />}
    </>
  );
}

const lineOf = (o: SellerOrder, skuId: string) => o.lines.find((l) => l.skuId === skuId);
const nameOf = (o: SellerOrder, skuId: string) => {
  const l = lineOf(o, skuId);
  return `${l?.productName ?? ""}${l?.skuName ? `（${l.skuName}）` : ""}`;
};

export function ReturnDetail({ item: r, order: o }: { item: Return; order: SellerOrder }) {
  const done = [ReturnStatus.REFUNDING, ReturnStatus.REFUNDED, ReturnStatus.NOT_ACCEPTED].includes(r.status);
  return (
    <dl className="pairs">
      {r.lines.map((l) => (
        <div key={l.skuId}>
          <dt><ProductImage src={lineOf(o, l.skuId)?.imageUrl} name={nameOf(o, l.skuId)} /></dt>
          <dd><b>{nameOf(o, l.skuId)}</b><br />{count(l.quantity)}点{done && `（受け入れ ${count(l.acceptedQuantity)}点）`}</dd>
        </div>
      ))}
      <div><dt>理由</dt><dd>{reasonLabels[r.reason]}<br /><span className="text">{r.detail}</span></dd></div>
      <div><dt>申し込み</dt><dd>{dateLabel(r.requestedAt)}</dd></div>
      {r.shopNote && <div><dt>店舗からの連絡</dt><dd className="text">{r.shopNote}</dd></div>}
      {r.refundPoints > 0n && <div className="sum"><dt>戻したポイント</dt><dd>{count(r.refundPoints)}</dd></div>}
      {r.refundYen > 0n && <div className="sum"><dt>返金</dt><dd>{yen(r.refundYen)}</dd></div>}
    </dl>
  );
}

function Answer({ kind, item, onClose }: { kind: "approve" | "reject"; item: Return; onClose: () => void }) {
  const shop = useShop();
  const approve = useMutation(OrderService.method.approveReturn, { meta: { done: "返品を認め、お客さまに知らせました" } });
  const reject = useMutation(OrderService.method.rejectReturn, { meta: { done: "返品を断りました" } });
  const key = { shopId: shop.id, returnId: item.id };
  if (kind === "approve") {
    return (
      <Ask title="返品を認めますか？" action="認める" pending={approve.isPending} error={approve.error} onClose={onClose} onSubmit={() => approve.mutate(key, { onSuccess: onClose })}>
        <p>お客さまに、商品を送り返すようメールで知らせます。返金は、届いた商品を検品した後に行います。</p>
      </Ask>
    );
  }
  return (
    <Ask title="返品を断りますか？" action="断る" danger pending={reject.isPending} error={reject.error} onClose={onClose} onSubmit={(f) => reject.mutate({ ...key, reason: text(f, "reason") }, { onSuccess: onClose })}>
      <Field label="理由" hint="お客さまにも見えます">{(p) => <textarea {...p} name="reason" required maxLength={200} />}</Field>
    </Ask>
  );
}

const upTo = (n: bigint) => Array.from({ length: Number(n) + 1 }, (_, i) => Number(n) - i);

function Inspect({ item, order, onDone, onClose }: { item: Return; order: SellerOrder; onDone: () => void; onClose: () => void }) {
  const shop = useShop();
  const inspect = useMutation(FulfillmentService.method.inspectReturn, { meta: { done: "検品の結果を登録しました" } });
  const [problem, setProblem] = useState<string>();
  const submit = (f: FormData) => {
    const lines = item.lines.map((l) => ({
      skuId: l.skuId, acceptedQuantity: BigInt(text(f, `accepted-${l.skuId}`)), restockQuantity: BigInt(text(f, `restock-${l.skuId}`)),
    }));
    if (lines.some((l) => l.restockQuantity > l.acceptedQuantity)) return setProblem("在庫に戻す数は、受け入れる数までにしてください");
    setProblem(undefined);
    inspect.mutate({ shopId: shop.id, returnId: item.id, lines, note: text(f, "note") }, { onSuccess: () => { onDone(); onClose(); } });
  };
  return (
    <Ask title="検品の結果を登録する" action="登録して返金する" pending={inspect.isPending} error={inspect.error} onClose={onClose} onSubmit={submit}>
      <p>受け入れた商品の代金を返金します。1回だけ登録できます。</p>
      {item.lines.map((l) => (
        <fieldset className="inspect" key={l.skuId}>
          <legend>{nameOf(order, l.skuId)}</legend>
          <Field label="受け入れる数">{(p) => <select {...p} name={`accepted-${l.skuId}`}>{upTo(l.quantity).map((n) => <option key={n}>{n}</option>)}</select>}</Field>
          <Field label="在庫に戻す数">{(p) => <select {...p} name={`restock-${l.skuId}`} defaultValue={0}>{upTo(l.quantity).map((n) => <option key={n}>{n}</option>)}</select>}</Field>
        </fieldset>
      ))}
      <Field label="お客さまへの連絡" hint="受け入れない商品があれば必須">{(p) => <textarea {...p} name="note" maxLength={200} />}</Field>
      {problem && <p className="error" role="alert">{problem}</p>}
    </Ask>
  );
}
