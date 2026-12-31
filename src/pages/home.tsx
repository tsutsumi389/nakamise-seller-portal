import { useQuery } from "@connectrpc/connect-query";
import { CatalogService, ProductStatus } from "@nakamise/contracts/catalog/v1/catalog_service";
import { ImageTestService, ImageTestState } from "@nakamise/contracts/catalog/v1/image_test_service";
import { InventoryService } from "@nakamise/contracts/inventory/v1/inventory_service";
import { OrderService, ReturnStatus, SellerOrderStatus } from "@nakamise/contracts/order/v1/order_service";
import { SupportService } from "@nakamise/contracts/support/v1/support_service";
import { Link } from "react-router";
import { useShop } from "../app.tsx";
import { orderLabel } from "../labels.ts";
import { dateLabel, yen } from "../shared/format.ts";
import { Head, Icon, Loaded, State } from "../shared/ui.tsx";
import { OrderLink, ShipBy } from "./orders.tsx";

const pageSize = 100;
export const lowStock = 5n;

type Todo = { to: string; text: string; hint: string; items: number | undefined; more: boolean };

export function HomePage() {
  const shop = useShop();
  const orders = useQuery(OrderService.method.listShopOrders, { shopId: shop.id, status: SellerOrderStatus.CONFIRMED, pageSize });
  const packing = useQuery(OrderService.method.listShopOrders, { shopId: shop.id, status: SellerOrderStatus.PREPARING, pageSize });
  const returns = useQuery(OrderService.method.listShopReturns, { shopId: shop.id, status: ReturnStatus.REQUESTED, pageSize });
  const arriving = useQuery(OrderService.method.listShopReturns, { shopId: shop.id, status: ReturnStatus.APPROVED, pageSize });
  const unread = useQuery(SupportService.method.listThreads, { shopId: shop.id, unreadOnly: true, pageSize });
  const drafts = useQuery(CatalogService.method.listProducts, { shopId: shop.id, status: ProductStatus.DRAFT, pageSize });
  const published = useQuery(CatalogService.method.listProducts, { shopId: shop.id, status: ProductStatus.PUBLISHED, pageSize: 1 });
  const stocks = useQuery(InventoryService.method.listStocks, { shopId: shop.id, pageSize });
  const imageTests = useQuery(ImageTestService.method.listImageTests, { shopId: shop.id, unfinishedOnly: true });
  const base = `/shops/${shop.id}`;
  const decide = imageTests.data?.tests.filter((t) => t.state === ImageTestState.AWAITING_DECISION);
  const low = stocks.data?.stocks.filter((s) => s.available <= lowStock);
  const todos: Todo[] = [
    { to: `${base}/orders?status=${SellerOrderStatus.CONFIRMED}`, text: "新しい注文の発送を準備する", hint: "お客さまが発送を待っています", items: orders.data?.orders.length, more: !!orders.data?.nextPageToken },
    { to: `${base}/orders?status=${SellerOrderStatus.PREPARING}`, text: "準備中の注文の発送を登録する", hint: "荷物を渡したら、送り状の番号を入れます", items: packing.data?.orders.length, more: !!packing.data?.nextPageToken },
    { to: `${base}/messages`, text: "新しいメッセージに返事をする", hint: "お客さまからの質問です", items: unread.data?.threads.length, more: !!unread.data?.nextPageToken },
    { to: `${base}/returns?status=${ReturnStatus.REQUESTED}`, text: "返品の申し込みに返事をする", hint: "認めるか断るかを選びます", items: returns.data?.returns.length, more: !!returns.data?.nextPageToken },
    { to: `${base}/returns?status=${ReturnStatus.APPROVED}`, text: "戻ってきた商品を検品する", hint: "届いたら結果を登録し、返金します", items: arriving.data?.returns.length, more: !!arriving.data?.nextPageToken },
    { to: `${base}/stock?low`, text: "少なくなった在庫を確かめる", hint: `残り${lowStock}点以下の商品です`, items: low?.length, more: !!stocks.data?.nextPageToken },
    { to: `${base}/products?status=${ProductStatus.DRAFT}`, text: "下書きの商品を審査に出す", hint: "承認されると公開します", items: drafts.data?.products.length, more: !!drafts.data?.nextPageToken },
    { to: decide?.[0] ? `${base}/products/${decide[0].productId}/image-tests/${decide[0].id}` : `${base}/products`, text: "写真のテストの結果を見て選ぶ", hint: "期間が過ぎ、使う写真を決めるのを待っています", items: decide?.length, more: false },
  ];
  const started = published.data && stocks.data && published.data.products.length > 0 && stocks.data.stocks.some((s) => s.onHand > 0n);
  const loading = !published.data || !stocks.data || todos.some((t) => t.items === undefined);
  // 読めないものが1つあっても、ほかの仕事は出す。
  const failed = [orders, packing, returns, arriving, unread, drafts, published, stocks, imageTests].some((q) => q.error && !q.data);
  const active = todos.filter((t) => t.items);
  return (
    <div className="stack">
      <Head title="ホーム" />
      {published.data && stocks.data && !started && <Setup />}
      <section className="stack">
        <h2>いまやること</h2>
        {active.length > 0 && (
          <ul className="todo">
            {active.map((t) => (
              <li key={t.to}>
                <Link to={t.to}><strong className="amount">{t.items}{t.more && "+"}</strong><span><b>{t.text}</b><span className="sub">{t.hint}</span></span><Icon name="arrow" /></Link>
              </li>
            ))}
          </ul>
        )}
        {failed ? <p className="notice warn">読み込めなかったものがあります。少し待ってから、開き直してください。</p>
          : loading ? <p className="sub" role="status">読み込んでいます</p>
          : active.length === 0 && <p className="calm"><Icon name="check" />いま対応が要ることはありません。</p>}
      </section>
      {(orders.data?.orders.length ?? 0) > 0 && (
        <section className="panel">
          <h2>発送待ちの注文</h2>
          <Loaded query={orders}>
            {(d) => (
              <table className="table">
                <thead><tr><th>商品</th><th>注文日時</th><th>発送の期限</th><th className="num">金額</th><th>状態</th></tr></thead>
                <tbody>
                  {d.orders.slice(0, 5).map((o) => o.sellerOrder && (
                    <tr key={o.sellerOrder.id}>
                      <td><OrderLink order={o.sellerOrder} to={`${base}/orders/${o.sellerOrder.id}`} /></td>
                      <td>{dateLabel(o.placedAt)}</td>
                      <td data-label="発送の期限"><ShipBy order={o.sellerOrder} /></td>
                      <td className="num">{yen(o.sellerOrder.totalYen)}</td>
                      <td><State label={orderLabel(o.sellerOrder)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Loaded>
        </section>
      )}
    </div>
  );
}

/** 最初の商品が買えるようになるまでの手順。済んだものには印を付ける。 */
function Setup() {
  const shop = useShop();
  const base = `/shops/${shop.id}`;
  const products = useQuery(CatalogService.method.listProducts, { shopId: shop.id, pageSize });
  const stocks = useQuery(InventoryService.method.listStocks, { shopId: shop.id, pageSize });
  if (!products.data || !stocks.data) return null;
  const list = products.data.products;
  const has = (...statuses: ProductStatus[]) => list.some((p) => statuses.includes(p.status));
  const draft = list.find((p) => p.status === ProductStatus.DRAFT);
  const steps = [
    { done: list.length > 0, to: `${base}/products/new`, text: "商品を登録する", hint: "名前、写真、価格を入れます" },
    { done: has(ProductStatus.IN_REVIEW, ProductStatus.PUBLISHED), to: draft ? `${base}/products/${draft.id}` : `${base}/products`, text: "審査に出す", hint: "運営が確かめ、承認すると公開します" },
    { done: stocks.data.stocks.some((s) => s.onHand > 0n), to: `${base}/stock`, text: "在庫を入れる", hint: "「入荷を足す」で、売れる数を入れます" },
    { done: !!shop.shippingRule && shop.shippingRule.flatFeeYen > 0n, to: `${base}/settings`, text: "送料を決める", hint: "決めなければ送料無料になります" },
    { done: !!shop.shippingSchedule?.leadDays, to: `${base}/settings`, text: "発送までの日数を決める", hint: "お客さまに、いつまでに発送するかを見せます" },
    { done: !!(shop.design?.logoUrl || shop.design?.coverImageUrl || shop.design?.color), to: `${base}/design`, text: "お店のページを整える", hint: "ロゴ、写真、色で、お店らしさを出します" },
  ];
  return (
    <section className="stack">
      <h2>販売を始めるまで</h2>
      <ol className="todo">
        {steps.map((s) => (
          <li key={s.text}>
            <Link to={s.to} data-done={s.done || undefined}><span className="mark"><Icon name="check" /></span><span><b>{s.text}{s.done && <span className="hidden">（済み）</span>}</b><span className="sub">{s.hint}</span></span><Icon name="arrow" /></Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
