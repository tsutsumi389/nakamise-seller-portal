import { useQuery } from "@connectrpc/connect-query";
import { AnalyticsService } from "@nakamise/contracts/analytics/v1/analytics_service";
import { Link } from "react-router";
import { useShop } from "../app.tsx";
import { Report, usePeriod } from "../shared/report.tsx";
import { Head, Loaded } from "../shared/ui.tsx";

export function AnalyticsPage() {
  const shop = useShop();
  const { period, tabs } = usePeriod();
  const report = useQuery(AnalyticsService.method.getShopReport, { shopId: shop.id, period });
  return (
    <>
      <Head title="分析" />
      {tabs}
      <Loaded query={report}>{(d) => <Report {...d} product={(p) => <Link to={`/shops/${shop.id}/products/${p.productId}`}>{p.productName}</Link>} />}</Loaded>
    </>
  );
}
