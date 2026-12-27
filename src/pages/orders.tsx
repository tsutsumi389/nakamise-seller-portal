import { useInfiniteQuery, useMutation, useQuery } from "@connectrpc/connect-query";
import { OrderService, type SellerOrder, SellerOrderStatus } from "@nakamise/contracts/order/v1/order_service";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useShop } from "../app.tsx";
import { orderLabel } from "../labels.ts";
import { count, dateLabel, yen } from "../shared/format.ts";
import { Ask, Empty, Field, Head, Loaded, More, ProductImage, State, text } from "../shared/ui.tsx";

const filters = [
  { status: SellerOrderStatus.UNSPECIFIED, text: "すべて" },
  { status: SellerOrderStatus.CONFIRMED, text: "発送待ち" },
  { status: SellerOrderStatus.CANCELED, text: "取消" },
];

const summary = (o: SellerOrder) => `${o.lines[0]?.productName ?? ""}${o.lines.length > 1 ? ` ほか${o.lines.length - 1}種類` : ""}`;

export function OrdersPage() {
  const shop = useShop();
  const [search] = useSearchParams();
  const status = Number(search.get("status") ?? 0) as SellerOrderStatus;
  const orders = useInfiniteQuery(OrderService.method.listShopOrders, { shopId: shop.id, status, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined, refetchInterval: 30_000,
  });
  return (
    <>
      <Head title="注文" />
      <nav className="tabs" aria-label="状態で絞る">
        {filters.map((f) => <Link key={f.status} to={f.status ? `?status=${f.status}` : "?"} aria-current={status === f.status ? "page" : undefined}>{f.text}</Link>)}
      </nav>
      <Loaded query={orders}>
        {(d) => {
          const list = d.pages.flatMap((p) => p.orders);
          if (list.length === 0) return <Empty title="注文はありません" />;
          return (
            <>
              <table className="table">
                <thead><tr><th>注文番号</th><th>商品</th><th>注文日時</th><th className="num">金額</th><th>状態</th></tr></thead>
                <tbody>
                  {list.map((o) => o.sellerOrder && (
                    <tr key={o.sellerOrder.id}>
                      <td><Link className="row" to={o.sellerOrder.id}>{o.orderNumber}</Link></td>
                      <td>{summary(o.sellerOrder)}</td>
                      <td>{dateLabel(o.placedAt)}</td>
                      <td className="num">{yen(o.sellerOrder.totalYen)}</td>
                      <td><State label={orderLabel(o.sellerOrder)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <More query={orders} />
            </>
          );
        }}
      </Loaded>
    </>
  );
}

export function OrderPage() {
  const shop = useShop();
  const { orderId = "" } = useParams();
  const [canceling, setCanceling] = useState(false);
  const cancel = useMutation(OrderService.method.cancelShopOrder);
  // 取り消した後は、返金が済むまで表示を更新する。
  const order = useQuery(OrderService.method.getShopOrder, { shopId: shop.id, sellerOrderId: orderId }, {
    refetchInterval: (q) => {
      const o = q.state.data?.order?.sellerOrder;
      return o?.status === SellerOrderStatus.CANCELED && o.refundedYen < o.totalYen ? 3_000 : false;
    },
  });
  return (
    <Loaded query={order}>
      {({ order: o }) => {
        const s = o?.sellerOrder;
        if (!o || !s) return null;
        const to = o.shippingAddress;
        return (
          <>
            <Head title={`注文 ${o.orderNumber}`} back={{ to: `/shops/${shop.id}/orders`, text: "注文の一覧" }}>
              <State label={orderLabel(s)} />
              {s.status === SellerOrderStatus.CONFIRMED && <button className="button danger" onClick={() => setCanceling(true)}>この注文を取り消す</button>}
            </Head>
            <div className="split">
              <div className="stack">
                {s.status === SellerOrderStatus.CANCELED && (
                  <p className="notice">
                    {s.refundedYen > 0n ? `お客さまへ${yen(s.refundedYen)}を返金しました。` : `お客さまへ${yen(s.totalYen)}の返金を手続きしています。`}
                    {s.cancelReason && <><br />理由: {s.cancelReason}</>}
                  </p>
                )}
                <section className="panel">
                  <h2>商品</h2>
                  <table className="table">
                    <thead><tr><th>商品</th><th className="num">単価</th><th className="num">数量</th><th className="num">小計</th></tr></thead>
                    <tbody>
                      {s.lines.map((l) => (
                        <tr key={l.skuId}>
                          <td><span className="with-image"><ProductImage src={l.imageUrl} name={l.productName} /><span><b>{l.productName}</b><br /><span className="sub">{l.skuName}</span></span></span></td>
                          <td className="num" data-label="単価">{yen(l.unitPriceYen)}</td>
                          <td className="num" data-label="数量">{count(l.quantity)}</td>
                          <td className="num" data-label="小計">{yen(l.amountYen)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
                {to && (
                  <section className="panel">
                    <h2>お届け先</h2>
                    <dl className="pairs">
                      <div><dt>お名前</dt><dd>{to.recipientName} さま</dd></div>
                      <div><dt>住所</dt><dd>〒{to.postalCode.slice(0, 3)}-{to.postalCode.slice(3)}<br />{to.prefecture}{to.addressLine1}<br />{to.addressLine2}</dd></div>
                      <div><dt>電話番号</dt><dd>{to.phoneNumber}</dd></div>
                    </dl>
                  </section>
                )}
              </div>
              <aside className="panel">
                <h2>金額</h2>
                <dl className="pairs">
                  <div><dt>商品</dt><dd>{yen(s.itemsTotalYen)}</dd></div>
                  <div><dt>送料</dt><dd>{yen(s.shippingFeeYen)}</dd></div>
                  <div className="sum"><dt>合計（税込）</dt><dd>{yen(s.totalYen)}</dd></div>
                  {s.taxes.map((t) => <div key={t.taxCategory}><dt>うち消費税 {t.rateBps / 100}%</dt><dd>{yen(t.taxYen)}</dd></div>)}
                  <div><dt>注文日時</dt><dd>{dateLabel(o.placedAt)}</dd></div>
                </dl>
              </aside>
            </div>
            {canceling && (
              <Ask
                title="この注文を取り消しますか？" action="取り消して返金する" danger pending={cancel.isPending} error={cancel.error} onClose={() => { setCanceling(false); cancel.reset(); }}
                onSubmit={(f) => cancel.mutate({ shopId: shop.id, sellerOrderId: s.id, reason: text(f, "reason") }, { onSuccess: () => setCanceling(false) })}
              >
                <p>お客さまへ{yen(s.totalYen)}を返金し、在庫を戻します。元に戻せません。</p>
                <Field label="理由" hint="お客さまにも見えます">{(p) => <textarea {...p} name="reason" required maxLength={200} />}</Field>
              </Ask>
            )}
          </>
        );
      }}
    </Loaded>
  );
}
