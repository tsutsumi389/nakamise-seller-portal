import { useQuery } from "@connectrpc/connect-query";
import { OrderService, ReturnStatus, SellerOrderStatus } from "@nakamise/contracts/order/v1/order_service";
import { SellerService, type Shop, ShopStatus } from "@nakamise/contracts/seller/v1/seller_service";
import { SupportService } from "@nakamise/contracts/support/v1/support_service";
import { useQuery as usePlainQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { createBrowserRouter, Link, Navigate, Outlet, useNavigate, useOutletContext, useParams } from "react-router";
import { AnalyticsPage } from "./pages/analytics.tsx";
import { ApplyPage } from "./pages/apply.tsx";
import { CouponsPage } from "./pages/coupons.tsx";
import { OrdersCsvPage, ProductsCsvPage, StockCsvPage } from "./pages/csv.tsx";
import { CustomersPage } from "./pages/customers.tsx";
import { DesignPage } from "./pages/design.tsx";
import { HomePage } from "./pages/home.tsx";
import { ImageTestPage, NewImageTestPage } from "./pages/image-tests.tsx";
import { InvoicePage } from "./pages/invoice.tsx";
import { MessagePage, MessagesPage } from "./pages/messages.tsx";
import { OrderPage, OrdersPage } from "./pages/orders.tsx";
import { PayoutPage, PayoutsPage } from "./pages/payouts.tsx";
import { ProductPage, ProductsPage } from "./pages/products.tsx";
import { ReturnsPage } from "./pages/returns.tsx";
import { ReviewsPage } from "./pages/reviews.tsx";
import { SettingsPage } from "./pages/settings.tsx";
import { MovementsPage, StockPage } from "./pages/stock.tsx";
import { queryClient } from "./shared/api.ts";
import { type MenuGroup, Side } from "./shared/menu.tsx";
import { freshSessionQuery, sessionQuery, useSession, type Viewer } from "./shared/session.ts";
import { Account, Empty, Gate, Head, Lantern, Loaded, Toasts } from "./shared/ui.tsx";

export type Context = { viewer: Viewer; shops: Shop[] };
export type ShopContext = { shop: Shop };
export const useShop = () => useOutletContext<ShopContext>().shop;

function Root() {
  const session = useSession();
  return (
    <Loaded query={session}>
      {(viewer) => viewer ? <WithShops viewer={viewer} /> : (
        <Gate title="出店者の画面" register="アカウントを作って出店を申し込む">商品の登録、在庫、注文、店舗の情報を扱います。</Gate>
      )}
    </Loaded>
  );
}

function WithShops({ viewer }: { viewer: Viewer }) {
  const shops = useQuery(SellerService.method.listMyShops, {}, { refetchInterval: 30_000 });
  return <Loaded query={shops}>{(data) => <Outlet context={{ viewer, shops: data.shops } satisfies Context} />}</Loaded>;
}

/** 不承認や退店より、いま使える店舗を先に開く。 */
const priority = [ShopStatus.ACTIVE, ShopStatus.SUSPENDED, ShopStatus.APPLIED, ShopStatus.REJECTED, ShopStatus.CLOSED];

function Entry() {
  const { shops } = useOutletContext<Context>();
  const first = shops.toSorted((a, b) => priority.indexOf(a.status) - priority.indexOf(b.status))[0];
  return <Navigate to={first ? `/shops/${first.id}` : "/apply"} replace />;
}

type Waiting = { orders: number | undefined; returns: number | undefined; messages: number | undefined };

const menuOf = (base: string, waiting: Waiting): MenuGroup[] => [
  { items: [{ to: base, text: "ホーム", icon: "home", end: true, main: true }] },
  { title: "注文とお客さま", items: [
    { to: `${base}/orders`, text: "注文", icon: "orders", count: waiting.orders, main: true },
    { to: `${base}/messages`, text: "メッセージ", icon: "chat", count: waiting.messages, main: true },
    { to: `${base}/returns`, text: "返品", icon: "returns", count: waiting.returns },
    { to: `${base}/reviews`, text: "レビュー", icon: "star" },
  ] },
  { title: "商品", items: [
    { to: `${base}/products`, text: "商品", icon: "products", main: true },
    { to: `${base}/stock`, text: "在庫", icon: "stock" },
    { to: `${base}/coupons`, text: "クーポン", icon: "ticket" },
  ] },
  { title: "お店", items: [
    { to: `${base}/analytics`, text: "分析", icon: "chart" },
    { to: `${base}/customers`, text: "お客さま", icon: "people" },
    { to: `${base}/payouts`, text: "売上と入金", icon: "money" },
    { to: `${base}/design`, text: "お店のページ", icon: "layout" },
    { to: `${base}/settings`, text: "店舗の設定", icon: "shop" },
  ] },
];

function ShopLayout() {
  const { viewer, shops } = useOutletContext<Context>();
  const { shopId } = useParams();
  const navigate = useNavigate();
  const shop = shops.find((s) => s.id === shopId);
  if (!shop) return <main className="main"><Empty title="店舗が見つかりません"><Link className="button" to="/">最初の画面へ</Link></Empty></main>;
  return <OpenShop viewer={viewer} shops={shops} shop={shop} onSwitch={(id) => void navigate(`/shops/${id}`)} />;
}

const waitingLimit = 100;

function OpenShop({ viewer, shops, shop, onSwitch }: { viewer: Viewer; shops: Shop[]; shop: Shop; onSwitch: (shopId: string) => void }) {
  const open = shop.status !== ShopStatus.APPLIED && shop.status !== ShopStatus.REJECTED;
  const options = { enabled: open && viewer.shopIds.includes(shop.id), refetchInterval: 30_000 };
  const key = { shopId: shop.id, pageSize: waitingLimit };
  const orders = useQuery(OrderService.method.listShopOrders, { ...key, status: SellerOrderStatus.CONFIRMED }, options);
  const returns = useQuery(OrderService.method.listShopReturns, { ...key, status: ReturnStatus.REQUESTED }, options);
  const unread = useQuery(SupportService.method.listThreads, { ...key, unreadOnly: true }, options);
  const groups = menuOf(`/shops/${shop.id}`, { orders: orders.data?.orders.length, returns: returns.data?.returns.length, messages: unread.data?.threads.length });
  return (
    <div className="app">
      <Side groups={open ? groups : []} account={<Account name={viewer.name} email={viewer.email} />} brand={<Link className="logo" to={`/shops/${shop.id}`}><Lantern /><span>nakamise<small>出店者</small></span></Link>}>
        <div className="shop-switch">
          {shops.length > 1 ? (
            <select aria-label="店舗を切り替える" value={shop.id} onChange={(e) => onSwitch(e.target.value)}>
              {shops.map((s) => <option key={s.id} value={s.id}>{s.profile?.name}</option>)}
            </select>
          ) : <b>{shop.profile?.name}</b>}
        </div>
      </Side>
      <main className="main">
        {open ? <Ready key={shop.id} viewer={viewer} shop={shop} /> : <InReview shop={shop} />}
      </main>
      <Toasts />
    </div>
  );
}

/** 承認の直後は、権限が届くまで少し待つ。 */
function Ready({ viewer, shop }: { viewer: Viewer; shop: Shop }) {
  const known = viewer.shopIds.includes(shop.id);
  const fresh = usePlainQuery({ ...freshSessionQuery(shop.id), enabled: !known, refetchInterval: known ? false : 2_000 });
  useEffect(() => {
    if (fresh.data?.shopIds.includes(shop.id)) queryClient.setQueryData(sessionQuery.queryKey, fresh.data);
  }, [fresh.data, shop.id]);
  if (!known) return <Empty title="店舗を使う準備をしています"><p role="status">数秒で開きます。</p></Empty>;
  return (
    <>
      {shop.status === ShopStatus.SUSPENDED && <p className="notice warn banner">いま休止中です。お客さまは新しく注文できません。{shop.statusReason && `理由: ${shop.statusReason}`}</p>}
      {shop.status === ShopStatus.CLOSED && <p className="notice banner">退店しました。過去の注文と商品を見られます。</p>}
      <Outlet context={{ shop } satisfies ShopContext} />
    </>
  );
}

function InReview({ shop }: { shop: Shop }) {
  if (shop.status === ShopStatus.APPLIED) {
    return (
      <>
        <Head title={shop.profile?.name} />
        <Empty title="出店の審査中です"><p>運営が内容を確かめています。承認されると、この画面のまま商品を登録できるようになります。</p></Empty>
      </>
    );
  }
  return (
    <>
      <Head title={shop.profile?.name} />
      <Empty title="出店は承認されませんでした">
        <p>理由: {shop.statusReason}</p>
        <Link className="button" to={`/apply?from=${shop.id}`}>内容を直して申し込む</Link>
      </Empty>
    </>
  );
}

const Missing = () => <Empty title="ページが見つかりません"><Link className="button" to="/">最初の画面へ</Link></Empty>;

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Root,
    children: [
      { index: true, Component: Entry },
      { path: "apply", Component: ApplyPage },
      {
        path: "shops/:shopId",
        Component: ShopLayout,
        children: [
          { index: true, Component: HomePage },
          { path: "orders/csv", Component: OrdersCsvPage },
          { path: "orders", Component: OrdersPage },
          { path: "orders/:orderId", Component: OrderPage },
          { path: "orders/:orderId/invoice", Component: InvoicePage },
          { path: "payouts", Component: PayoutsPage },
          { path: "payouts/:settlementId", Component: PayoutPage },
          { path: "messages", Component: MessagesPage },
          { path: "messages/:threadId", Component: MessagePage },
          { path: "reviews", Component: ReviewsPage },
          { path: "coupons", Component: CouponsPage },
          { path: "analytics", Component: AnalyticsPage },
          { path: "customers", Component: CustomersPage },
          { path: "returns", Component: ReturnsPage },
          { path: "products/csv", Component: ProductsCsvPage },
          { path: "products", Component: ProductsPage },
          { path: "products/:productId", Component: ProductPage },
          { path: "products/:productId/image-tests/new", Component: NewImageTestPage },
          { path: "products/:productId/image-tests/:testId", Component: ImageTestPage },
          { path: "stock/csv", Component: StockCsvPage },
          { path: "stock", Component: StockPage },
          { path: "stock/:skuId", Component: MovementsPage },
          { path: "design", Component: DesignPage },
          { path: "settings", Component: SettingsPage },
          { path: "*", Component: Missing },
        ],
      },
      { path: "*", Component: () => <main className="main"><Missing /></main> },
    ],
  },
]);
