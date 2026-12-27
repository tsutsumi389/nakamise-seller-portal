import { useInfiniteQuery, useQuery } from "@connectrpc/connect-query";
import { SettlementService, SettlementStatus } from "@nakamise/contracts/settlement/v1/settlement_service";
import { Link, useParams } from "react-router";
import { useShop } from "../app.tsx";
import { settlementLabels } from "../labels.ts";
import { dayLabel, yen } from "../shared/format.ts";
import { Statement } from "../shared/statement.tsx";
import { Empty, Figures, Head, Loaded, More, PrintButton, State } from "../shared/ui.tsx";

export function PayoutsPage() {
  const shop = useShop();
  const balance = useQuery(SettlementService.method.getBalance, { shopId: shop.id }, { refetchInterval: 30_000 });
  const settlements = useInfiniteQuery(SettlementService.method.listSettlements, { shopId: shop.id, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined, refetchInterval: 30_000,
  });
  return (
    <div className="stack">
      <Head title="売上と入金" />
      <Loaded query={balance}>
        {(b) => (
          <Figures items={[
            { label: "配達か返品の期間を待っている額", value: yen(b.waitingYen), note: "配達から14日たつと、次の締めに入ります" },
            { label: "次の締めに入る額", value: yen(b.readyYen), note: b.readyYen < 0n ? "返金が多いため、次の売上から引きます" : "毎月1日に、前の月までの分を締めます" },
            { label: "これから入金する額", value: yen(b.unpaidYen), note: "締めた後、運営が確認して送金します" },
          ]} />
        )}
      </Loaded>
      <p className="sub">どの額も、販売手数料を引いた後です。</p>
      <section className="panel">
        <h2>支払明細</h2>
        <Loaded query={settlements}>
          {(d) => {
            const list = d.pages.flatMap((p) => p.settlements);
            if (list.length === 0) return <Empty title="支払明細はまだありません"><p>売上を締めると、ここに載ります。</p></Empty>;
            return (
              <>
                <table className="table">
                  <thead><tr><th>締めた日</th><th className="num">売上</th><th className="num">返金</th><th className="num">手数料</th><th className="num">支払額</th><th>状態</th></tr></thead>
                  <tbody>
                    {list.map((s) => (
                      <tr key={s.id}>
                        <td><Link className="row" to={s.id}>{dayLabel(s.cutoffAt)}</Link></td>
                        <td className="num" data-label="売上">{yen(s.salesYen)}</td>
                        <td className="num" data-label="返金">{yen(-s.refundYen)}</td>
                        <td className="num" data-label="手数料">{yen(-s.commissionYen)}</td>
                        <td className="num" data-label="支払額"><b>{yen(s.payoutYen)}</b></td>
                        <td><State label={settlementLabels[s.status]} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <More query={settlements} />
              </>
            );
          }}
        </Loaded>
      </section>
    </div>
  );
}

export function PayoutPage() {
  const shop = useShop();
  const { settlementId = "" } = useParams();
  const settlement = useQuery(SettlementService.method.getSettlement, { shopId: shop.id, settlementId }, {
    refetchInterval: (q) => (q.state.data?.settlement?.status === SettlementStatus.PAYING ? 3_000 : false),
  });
  return (
    <Loaded query={settlement}>
      {(d) => d.settlement && (
        <>
          <Head title={`${dayLabel(d.settlement.cutoffAt)}の支払明細`} back={{ to: `/shops/${shop.id}/payouts`, text: "売上と入金" }}>
            <State label={settlementLabels[d.settlement.status]} />
            <PrintButton />
          </Head>
          <Statement data={d} to={shop.profile?.legalName ?? ""} order={(id, number) => <Link to={`/shops/${shop.id}/orders/${id}`}>{number}</Link>} />
        </>
      )}
    </Loaded>
  );
}
