import { useQuery } from "@connectrpc/connect-query";
import { AnalyticsService, type FirstProduct, type FirstPurchaseMonth, type GetShopCustomersResponse, type HourOrders, type SegmentSummary } from "@nakamise/contracts/analytics/v1/analytics_service";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { useShop } from "../app.tsx";
import { hourGrid, segmentLabels, shareOf, slotHours, weekdays } from "../customers.ts";
import { count, percent, yen } from "../shared/format.ts";
import { usePeriod } from "../shared/report.tsx";
import { Empty, Figures, Head, Loaded } from "../shared/ui.tsx";

export function CustomersPage() {
  const shop = useShop();
  const { period, tabs } = usePeriod();
  const customers = useQuery(AnalyticsService.method.getShopCustomers, { shopId: shop.id, period });
  return (
    <>
      <Head title="お客さま" />
      {tabs}
      <Loaded query={customers}>{(d) => <Customers {...d} base={`/shops/${shop.id}`} at={`${Number(period.to.slice(5, 7))}月${Number(period.to.slice(8))}日`} />}</Loaded>
    </>
  );
}

/** at は、期間の最後の日。 */
function Customers({ sales: s, previous: p, segments, months, medianDaysToSecond, firstProducts, hours, base, at }: GetShopCustomersResponse & { base: string; at: string }) {
  if (!s || !p) return null;
  if (segments.every((x) => x.buyers === 0n)) return <Empty title="まだお客さまがいません"><p>注文が成立すると、少し遅れてここに反映されます。</p></Empty>;
  const before = (value: string) => `前の期間は ${value}`;
  return (
    <div className="stack">
      <Figures items={[
        { label: "はじめて買った人", value: `${count(s.firstOrders)}人`, note: before(`${count(p.firstOrders)}人`) },
        { label: "2回目からの注文をした人", value: `${count(s.repeatBuyers)}人`, note: before(`${count(p.repeatBuyers)}人`) },
        { label: "はじめての注文の売上", value: yen(s.firstSalesYen), note: before(yen(p.firstSalesYen)) },
        { label: "2回目からの注文の売上", value: yen(s.repeatSalesYen), note: `売上の${percent(shareOf(s.repeatSalesYen, s.firstSalesYen + s.repeatSalesYen))}。${before(yen(p.repeatSalesYen))}` },
      ]} />
      <Segments segments={segments} base={base} at={at} />
      {months.length > 0 && <Months months={months} median={medianDaysToSecond} at={at} />}
      {firstProducts.length > 0 && <FirstProducts products={firstProducts} base={base} at={at} />}
      {hours.length > 0 && <Hours hours={hours} />}
      <p className="sub">取り消した注文は除きます。返品した注文は含みます。回数は、この店舗での注文で数えます。</p>
    </div>
  );
}

function Segments({ segments, base, at }: { segments: SegmentSummary[]; base: string; at: string }) {
  const all = segments.reduce((n, s) => n + s.buyers, 0n);
  return (
    <section className="panel">
      <h2>お客さまの層</h2>
      <p className="sub lead">{at}までに買った{count(all)}人を、買った回数と、最後に買った日で分けました。</p>
      <table className="table">
        <thead><tr><th>層</th><th>人数</th><th className="num">これまでの売上</th><th className="num">1人あたり</th></tr></thead>
        <tbody>
          {segments.map((s) => {
            const label = segmentLabels[s.segment];
            const share = shareOf(s.buyers, all);
            return (
              <tr key={s.segment}>
                <td><b>{label.text}</b><span className="sub block">{label.rule}</span>{s.buyers > 0n && <span className="sub block">できること: {label.hint}</span>}</td>
                <td className="meter-cell"><span className="meter" aria-hidden="true"><i style={{ width: `${share / 100}%` }} /></span><span className="keep">{count(s.buyers)}人 <span className="sub">{percent(share)}</span></span></td>
                <td className="num" data-label="売上">{yen(s.salesYen)}</td>
                <td className="num" data-label="1人あたり">{s.buyers > 0n ? yen(s.salesYen / s.buyers) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="below"><Link className="button quiet small" to={`${base}/coupons`}>クーポンを作る</Link></p>
    </section>
  );
}

function Months({ months, median, at }: { months: FirstPurchaseMonth[]; median: number | undefined; at: string }) {
  const cell = (label: string, n: bigint | undefined, buyers: bigint) => {
    if (n === undefined) return <td className="num" data-label={label}><span className="sub">まだ</span></td>;
    if (buyers === 0n) return <td className="num" data-label={label}>—</td>;
    return <td className="num" data-label={label}><b>{percent(shareOf(n, buyers))}</b> <span className="sub">{count(n)}人</span></td>;
  };
  return (
    <section className="panel">
      <h2>2回目を買った人の割合</h2>
      <p className="sub lead">
        はじめて買った月ごとに、その日から何日以内に2回目を買ったかを数えました。
        {median !== undefined && <>2回目を買った人は、真ん中の人で<b>{count(median)}日後</b>に買っています。</>}
      </p>
      <table className="table">
        <thead><tr><th>はじめて買った月</th><th className="num">人数</th><th className="num">30日以内</th><th className="num">90日以内</th><th className="num">180日以内</th></tr></thead>
        <tbody>
          {months.toReversed().map((m) => (
            <tr key={m.month}>
              <td className="keep">{Number(m.month.slice(0, 4))}年{Number(m.month.slice(5))}月</td>
              <td className="num" data-label="人数">{count(m.buyers)}人</td>
              {cell("30日以内", m.within30Days, m.buyers)}
              {cell("90日以内", m.within90Days, m.buyers)}
              {cell("180日以内", m.within180Days, m.buyers)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sub below">「まだ」は、{at}の時点で、その月の全員にはその日数が過ぎていないところです。</p>
    </section>
  );
}

function FirstProducts({ products, base, at }: { products: FirstProduct[]; base: string; at: string }) {
  return (
    <section className="panel">
      <h2>はじめに買われた商品</h2>
      <p className="sub lead">{at}までの1年間に、はじめての注文で買われた商品です。割合の高い商品は、また来てもらうきっかけになっています。</p>
      <table className="table">
        <thead><tr><th>商品</th><th className="num">はじめに買った人</th><th className="num">2回目も買った人</th></tr></thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.productId}>
              <td><Link to={`${base}/products/${p.productId}`}>{p.productName}</Link></td>
              <td className="num" data-label="はじめに">{count(p.buyers)}人</td>
              <td className="num" data-label="2回目も"><b>{percent(shareOf(p.returnedBuyers, p.buyers))}</b> <span className="sub">{count(p.returnedBuyers)}人</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Hours({ hours }: { hours: HourOrders[] }) {
  const grid = hourGrid(hours);
  const top = Math.max(...grid.flat());
  return (
    <section className="panel">
      <h2>注文の多い曜日と時間</h2>
      <p className="sub lead">期間中の注文の数です。色の濃いところほど多く、商品を公開する時間などを決めるのに使えます。</p>
      <table className="heat">
        <thead><tr><th><span className="hidden">曜日</span></th>{grid[0]?.map((_, i) => <th key={i} scope="col">{i * slotHours}時<span className="hidden">から{(i + 1) * slotHours}時</span></th>)}</tr></thead>
        <tbody>
          {grid.map((row, d) => (
            <tr key={weekdays[d]}>
              <th scope="row">{weekdays[d]}</th>
              {row.map((n, i) => <td key={i} data-deep={n / top > 0.5 || undefined} style={{ "--depth": `${Math.round((n / top) * 100)}%` } as CSSProperties}>{n > 0 ? count(n) : <span className="hidden">0</span>}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
