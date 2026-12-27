import { type GetSettlementResponse, SettlementLineKind } from "@nakamise/contracts/settlement/v1/settlement_service";
import type { ReactNode } from "react";
import { dateLabel, dayLabel, percent, yen } from "./format.ts";

/** 支払明細。モールの手数料の請求書も兼ねる。 */
export function Statement({ data, to, order }: { data: GetSettlementResponse; to: string; order?: (sellerOrderId: string, number: string) => ReactNode }) {
  const s = data.settlement;
  if (!s) return null;
  return (
    <div className="split">
      <section className="panel">
        <h2>内訳</h2>
        <table className="table">
          <thead><tr><th>注文番号</th><th>種類</th><th>日時</th><th className="num">売上と返金</th><th className="num">手数料</th></tr></thead>
          <tbody>
            {data.lines.map((l, i) => (
              <tr key={i}>
                <td className="keep">{order ? order(l.sellerOrderId, l.orderNumber) : <b>{l.orderNumber}</b>}</td>
                <td className="keep">{l.kind === SettlementLineKind.REFUND ? "返品の返金" : "売上"}</td>
                <td>{dateLabel(l.occurredAt)}</td>
                <td className="num" data-label="額">{yen(l.amountYen)}</td>
                <td className="num" data-label="手数料">{yen(l.commissionYen)}<br /><span className="sub">{percent(l.commissionRateBps)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <aside className="stack">
        <section className="panel">
          <h2>支払額</h2>
          <dl className="pairs">
            <div><dt>売上（送料込み）</dt><dd>{yen(s.salesYen)}</dd></div>
            <div><dt>返金</dt><dd>{yen(-s.refundYen)}</dd></div>
            <div><dt>販売手数料</dt><dd>{yen(-s.commissionYen)}</dd></div>
            {s.carriedInYen < 0n && <div><dt>前回からの繰り越し</dt><dd>{yen(s.carriedInYen)}</dd></div>}
            <div className="sum"><dt>支払う額</dt><dd>{yen(s.payoutYen)}</dd></div>
            {s.carriedOutYen < 0n && <div><dt>次回への繰り越し</dt><dd>{yen(s.carriedOutYen)}</dd></div>}
            {s.paidAt && <div><dt>送金した日</dt><dd>{dayLabel(s.paidAt)}</dd></div>}
          </dl>
        </section>
        <section className="panel">
          <h2>販売手数料の請求</h2>
          <dl className="pairs">
            <div><dt>宛名</dt><dd>{to}</dd></div>
            <div><dt>10%対象（税込）</dt><dd>{yen(s.commissionYen)}</dd></div>
            <div><dt>うち消費税</dt><dd>{yen(s.commissionTaxYen)}</dd></div>
            <div><dt>取引日</dt><dd>{dayLabel(s.cutoffAt)}</dd></div>
            <div><dt>請求者</dt><dd>{data.operator?.name}</dd></div>
            <div><dt>登録番号</dt><dd>{data.operator?.registrationNumber || "未登録"}</dd></div>
          </dl>
        </section>
      </aside>
    </div>
  );
}
