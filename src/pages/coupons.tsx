import { ShopStatus } from "@nakamise/contracts/seller/v1/seller_service";
import { useShop } from "../app.tsx";
import { Coupons } from "../shared/coupons.tsx";

export function CouponsPage() {
  const shop = useShop();
  return <Coupons shopId={shop.id} readOnly={shop.status === ShopStatus.CLOSED} note="この店舗の商品だけに使えるクーポンです。値引きした分は店舗が負担し、売上から引きます。" />;
}
