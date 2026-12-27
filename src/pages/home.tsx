import { useQuery } from "@connectrpc/connect-query";
import { CatalogService, ProductStatus } from "@nakamise/contracts/catalog/v1/catalog_service";
import { InventoryService } from "@nakamise/contracts/inventory/v1/inventory_service";
import { OrderService, ReturnStatus, SellerOrderStatus } from "@nakamise/contracts/order/v1/order_service";
import { SupportService } from "@nakamise/contracts/support/v1/support_service";
import { Link } from "react-router";
import { useShop } from "../app.tsx";
import { orderLabel } from "../labels.ts";
import { dateLabel, yen } from "../shared/format.ts";
import { Empty, Head, Loaded, State } from "../shared/ui.tsx";

const pageSize = 100;
export const lowStock = 5n;

type Counted = { items: number; more: boolean } | undefined;
const Tile = ({ to, label, value }: { to: string; label: string; value: Counted }) => (
  <Link to={to}><span>{label}</span><strong>{value ? value.items : "…"}<small>{value?.more ? "件以上" : "件"}</small></strong></Link>
);

export function HomePage() {
  const shop = useShop();
  const orders = useQuery(OrderService.method.listShopOrders, { shopId: shop.id, status: SellerOrderStatus.CONFIRMED, pageSize });
  const returns = useQuery(OrderService.method.listShopReturns, { shopId: shop.id, status: ReturnStatus.REQUESTED, pageSize });
  const unread = useQuery(SupportService.method.listThreads, { shopId: shop.id, unreadOnly: true, pageSize });
  const drafts = useQuery(CatalogService.method.listProducts, { shopId: shop.id, status: ProductStatus.DRAFT, pageSize });
  const stocks = useQuery(InventoryService.method.listStocks, { shopId: shop.id, pageSize });
  const products = useQuery(CatalogService.method.listProducts, { shopId: shop.id, pageSize: 1 });
  const base = `/shops/${shop.id}`;
  if (products.data?.products.length === 0) {
    return (
      <>
        <Head title="ホーム" />
        <Empty title="最初の商品を登録しましょう">
          <p>商品を登録し、審査に出して、在庫を入れると、お客さまが買えるようになります。送料は「店舗の設定」で決められます。</p>
          <Link className="button" to={`${base}/products/new`}>商品を登録する</Link>
        </Empty>
      </>
    );
  }
  return (
    <div className="stack">
      <Head title="ホーム" />
      <div className="tiles">
        <Tile to={`${base}/orders?status=${SellerOrderStatus.CONFIRMED}`} label="発送待ちの注文" value={orders.data && { items: orders.data.orders.length, more: !!orders.data.nextPageToken }} />
        <Tile to={`${base}/returns?status=${ReturnStatus.REQUESTED}`} label="返事を待っている返品" value={returns.data && { items: returns.data.returns.length, more: !!returns.data.nextPageToken }} />
        <Tile to={`${base}/messages`} label="新着のメッセージ" value={unread.data && { items: unread.data.threads.length, more: !!unread.data.nextPageToken }} />
        <Tile to={`${base}/products?status=${ProductStatus.DRAFT}`} label="下書きの商品" value={drafts.data && { items: drafts.data.products.length, more: !!drafts.data.nextPageToken }} />
        <Tile to={`${base}/stock`} label={`残り${lowStock}点以下の在庫`} value={stocks.data && { items: stocks.data.stocks.filter((s) => s.available <= lowStock).length, more: !!stocks.data.nextPageToken }} />
      </div>
      <section className="panel">
        <h2>発送待ちの注文</h2>
        <Loaded query={orders}>
          {(d) => d.orders.length === 0 ? <p className="sub">いまはありません。</p> : (
            <table className="table">
              <thead><tr><th>注文番号</th><th>注文日時</th><th className="num">金額</th><th>状態</th></tr></thead>
              <tbody>
                {d.orders.slice(0, 5).map((o) => o.sellerOrder && (
                  <tr key={o.sellerOrder.id}>
                    <td><Link className="row" to={`${base}/orders/${o.sellerOrder.id}`}>{o.orderNumber}</Link></td>
                    <td>{dateLabel(o.placedAt)}</td>
                    <td className="num">{yen(o.sellerOrder.totalYen)}</td>
                    <td><State label={orderLabel(o.sellerOrder)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Loaded>
      </section>
    </div>
  );
}
