import { useInfiniteQuery, useMutation, useQuery } from "@connectrpc/connect-query";
import { FulfillmentService, ShipmentStatus } from "@nakamise/contracts/fulfillment/v1/fulfillment_service";
import { OrderService, type SellerOrder, SellerOrderStatus } from "@nakamise/contracts/order/v1/order_service";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useShop } from "../app.tsx";
import { chargedYen, orderLabel, returnLabels } from "../labels.ts";
import { count, dateLabel, yen } from "../shared/format.ts";
import { Customizations } from "../shared/options.tsx";
import { Ask, Careful, Empty, Field, Head, Loaded, More, ProductImage, Progress, State, text } from "../shared/ui.tsx";
import { shipByLabel, todayInJapan } from "../shipping-input.ts";
import { ReturnDetail } from "./returns.tsx";
import { ShippingNext, ShippingPanel } from "./shipping.tsx";

const filters = [
  { status: SellerOrderStatus.UNSPECIFIED, text: "すべて" },
  { status: SellerOrderStatus.CONFIRMED, text: "発送待ち" },
  { status: SellerOrderStatus.PREPARING, text: "準備中" },
  { status: SellerOrderStatus.SHIPPED, text: "発送済み" },
  { status: SellerOrderStatus.DELIVERED, text: "配達済み" },
  { status: SellerOrderStatus.CANCELED, text: "取消" },
];

const summary = (o: SellerOrder) => `${o.lines[0]?.productName ?? ""}${o.lines.length > 1 ? ` ほか${o.lines.length - 1}種類` : ""}`;

/** 一覧の中で、注文を商品の写真と名前で見分ける。 */
export const OrderLink = ({ order: o, to }: { order: SellerOrder; to: string }) => (
  <span className="with-image"><ProductImage src={o.lines[0]?.imageUrl} name={summary(o)} /><Link className="row" to={to}>{summary(o)}</Link></span>
);

/** お客さまに約束した発送の期限。発送を待つ注文だけに出し、過ぎたら目立たせる。 */
export function ShipBy({ order: o }: { order: SellerOrder }) {
  if (!o.shipBy || ![SellerOrderStatus.CONFIRMED, SellerOrderStatus.PREPARING].includes(o.status)) return null;
  const today = todayInJapan();
  if (o.shipBy > today) return shipByLabel(o.shipBy);
  return <b className="late">{shipByLabel(o.shipBy)}{o.shipBy < today ? " 過ぎています" : " 今日"}</b>;
}

const stages = [SellerOrderStatus.CONFIRMED, SellerOrderStatus.PREPARING, SellerOrderStatus.SHIPPED, SellerOrderStatus.DELIVERED];

export function OrdersPage() {
  const shop = useShop();
  const [search] = useSearchParams();
  const status = Number(search.get("status") ?? 0) as SellerOrderStatus;
  const orders = useInfiniteQuery(OrderService.method.listShopOrders, { shopId: shop.id, status, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined, refetchInterval: 30_000,
  });
  return (
    <>
      <Head title="注文"><Link className="button quiet" to="csv">CSV</Link></Head>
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
                <thead><tr><th>商品</th><th>注文番号</th><th>注文日時</th><th>発送の期限</th><th className="num">金額</th><th>状態</th></tr></thead>
                <tbody>
                  {list.map((o) => o.sellerOrder && (
                    <tr key={o.sellerOrder.id}>
                      <td><OrderLink order={o.sellerOrder} to={o.sellerOrder.id} /></td>
                      <td data-label="注文番号">{o.orderNumber}</td>
                      <td>{dateLabel(o.placedAt)}</td>
                      <td data-label="発送の期限"><ShipBy order={o.sellerOrder} /></td>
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

/** 発送の状態と、それが注文に反映されたときの状態。 */
const mirrored: Partial<Record<ShipmentStatus, SellerOrderStatus>> = {
  [ShipmentStatus.PACKING]: SellerOrderStatus.PREPARING,
  [ShipmentStatus.SHIPPED]: SellerOrderStatus.SHIPPED,
  [ShipmentStatus.DELIVERED]: SellerOrderStatus.DELIVERED,
};

export function OrderPage() {
  const shop = useShop();
  const { orderId = "" } = useParams();
  const [canceling, setCanceling] = useState(false);
  const cancel = useMutation(OrderService.method.cancelShopOrder, { meta: { done: "注文を取り消しました" } });
  // 注文の直後は、まだ発送の情報がない。
  const shipment = useQuery(FulfillmentService.method.getShipment, { shopId: shop.id, sellerOrderId: orderId }, { refetchInterval: (q) => (q.state.data ? false : 3_000) });
  const shipped = shipment.data?.shipment;
  // 取り消した後は返金が済むまで、発送の操作の後は注文に反映されるまで、表示を更新する。
  const order = useQuery(OrderService.method.getShopOrder, { shopId: shop.id, sellerOrderId: orderId }, {
    refetchInterval: (q) => {
      const o = q.state.data?.order?.sellerOrder;
      if (o?.status === SellerOrderStatus.CANCELED) return o.refundedYen < chargedYen(o) ? 3_000 : false;
      const expected = shipped && mirrored[shipped.status];
      return expected && o?.status !== expected ? 1_000 : false;
    },
  });
  return (
    <Loaded query={order}>
      {({ order: o }) => {
        const s = o?.sellerOrder;
        if (!o || !s) return null;
        const to = o.shippingAddress;
        const cancelable = [SellerOrderStatus.CONFIRMED, SellerOrderStatus.PREPARING].includes(s.status);
        return (
          <>
            <Head title={`注文 ${o.orderNumber}`} back={{ to: `/shops/${shop.id}/orders`, text: "注文の一覧" }}>
              <State label={orderLabel(s)} />
            </Head>
            {stages.includes(s.status) && <div className="order-top"><Progress label="発送の進み具合" steps={["注文", "発送の準備", "発送", "お届け"]} at={stages.indexOf(s.status)} />{shipped && <ShippingNext shipment={shipped} />}</div>}
            <div className="split">
              <div className="stack">
                {s.status === SellerOrderStatus.CANCELED && (
                  <p className="notice">
                    {s.points > 0n && `お客さまへ${count(s.points)}ポイントを戻しました。`}
                    {chargedYen(s) > 0n && (s.refundedYen > 0n ? `お客さまへ${yen(s.refundedYen)}を返金しました。` : `お客さまへ${yen(chargedYen(s))}の返金を手続きしています。`)}
                    {s.cancelReason && <><br />理由: {s.cancelReason}</>}
                  </p>
                )}
                {shipped && <ShippingPanel shipment={shipped} />}
                {s.returns.map((r) => (
                  <section className="panel" key={r.id}>
                    <header className="head"><h2>返品</h2><State label={returnLabels[r.status]} /></header>
                    <ReturnDetail item={r} order={s} />
                    <p className="return-actions"><Link to={`/shops/${shop.id}/returns`}>返品の画面で対応する</Link></p>
                  </section>
                ))}
                <section className="panel">
                  <h2>商品</h2>
                  <table className="table">
                    <thead><tr><th>商品</th><th className="num">単価</th><th className="num">数量</th><th className="num">小計</th></tr></thead>
                    <tbody>
                      {s.lines.map((l) => (
                        <tr key={l.skuId}>
                          <td><span className="with-image"><ProductImage src={l.imageUrl} name={l.productName} /><span><b>{l.productName}</b><br /><span className="sub">{l.skuName}</span></span></span><Customizations line={l} /></td>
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
                  {s.discountYen > 0n && <div><dt>店舗のクーポン</dt><dd>{yen(-s.discountYen)}</dd></div>}
                  <div className="sum"><dt>合計（税込）</dt><dd>{yen(s.totalYen)}</dd></div>
                  {s.taxes.map((t) => <div key={t.taxCategory}><dt>うち消費税 {t.rateBps / 100}%</dt><dd>{yen(t.taxYen)}</dd></div>)}
                  {s.mallDiscountYen + s.points > 0n && <div><dt>うちモールの負担</dt><dd>{yen(s.mallDiscountYen + s.points)}<br /><span className="sub">クーポンとポイント</span></dd></div>}
                  {s.refundedYen > 0n && <div><dt>返金した額</dt><dd>{yen(s.refundedYen)}</dd></div>}
                  <div><dt>注文日時</dt><dd>{dateLabel(o.placedAt)}</dd></div>
                  {s.shipBy && <div><dt className="keep">発送の期限</dt><dd>{cancelable ? <ShipBy order={s} /> : shipByLabel(s.shipBy)}</dd></div>}
                </dl>
                {[SellerOrderStatus.SHIPPED, SellerOrderStatus.DELIVERED].includes(s.status) && <p className="return-actions"><Link to="invoice">請求書の控えを見る</Link></p>}
              </aside>
            </div>
            {cancelable && <Careful items={[{ text: "在庫がないなど、発送できないときに使います。お客さまへ全額を返金します。", action: "この注文を取り消す", onClick: () => setCanceling(true) }]} />}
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
