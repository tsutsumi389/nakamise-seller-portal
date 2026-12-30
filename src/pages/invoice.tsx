import { useQuery } from "@connectrpc/connect-query";
import { AccountingService } from "@nakamise/contracts/accounting/v1/accounting_service";
import { TaxCategory } from "@nakamise/contracts/catalog/v1/catalog_service";
import type { TaxSummary } from "@nakamise/contracts/order/v1/order_service";
import { useParams } from "react-router";
import { useShop } from "../app.tsx";
import { count, dayLabel, percent, yen } from "../shared/format.ts";
import { Head, Loaded, PrintButton } from "../shared/ui.tsx";

const Taxes = ({ taxes }: { taxes: TaxSummary[] }) => taxes.map((t) => (
  <div key={t.taxCategory}><dt>{percent(t.rateBps)}対象</dt><dd>{yen(t.taxableYen)}<br /><span className="sub">うち消費税 {yen(t.taxYen)}</span></dd></div>
));

/** お客さまに出した請求書の控え。 */
export function InvoicePage() {
  const shop = useShop();
  const { orderId = "" } = useParams();
  const invoice = useQuery(AccountingService.method.getInvoice, { sellerOrderId: orderId });
  return (
    <>
      <Head title="請求書の控え" back={{ to: `/shops/${shop.id}/orders/${orderId}`, text: "注文の内容" }}>{invoice.data && <PrintButton />}</Head>
      <Loaded query={invoice}>
        {({ invoice: v }) => v && (
          <div className="split">
            <div className="stack">
              <section className="panel">
                <h2>商品</h2>
                <table className="table">
                  <thead><tr><th>商品</th><th className="num">単価</th><th className="num">数量</th><th className="num">小計</th></tr></thead>
                  <tbody>
                    {v.lines.map((l) => (
                      <tr key={l.skuId}>
                        <td><b>{l.productName}{l.taxCategory === TaxCategory.REDUCED && " ※"}</b><br /><span className="sub">{l.skuName}</span></td>
                        <td className="num" data-label="単価">{yen(l.unitPriceYen)}{l.optionsYen > 0n && <span className="sub"> 追加の料金 {yen(l.optionsYen)}</span>}</td>
                        <td className="num" data-label="数量">{count(l.quantity)}</td>
                        <td className="num" data-label="小計">{yen(l.amountYen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {v.lines.some((l) => l.taxCategory === TaxCategory.REDUCED) && <p className="sub">※は軽減税率の対象です。{v.lines.some((l) => l.optionsYen > 0n) && "追加の料金は、標準税率の対象です。"}</p>}
              </section>
              {v.credits.map((c) => (
                <section className="panel" key={c.number}>
                  <h2>返品の明細</h2>
                  <dl className="pairs">
                    <div><dt>番号</dt><dd>{c.number}</dd></div>
                    <div><dt>返品を受けた日</dt><dd>{dayLabel(c.issuedAt)}</dd></div>
                    <Taxes taxes={c.taxes} />
                    <div className="sum"><dt>返品した額</dt><dd>{yen(c.amountYen)}</dd></div>
                  </dl>
                </section>
              ))}
            </div>
            <aside className="panel">
              <h2>請求書</h2>
              <dl className="pairs">
                <div><dt>番号</dt><dd>{v.number}</dd></div>
                <div><dt>取引日</dt><dd>{dayLabel(v.issuedAt)}</dd></div>
                <div><dt>販売業者</dt><dd>{v.legalName}</dd></div>
                <div><dt>登録番号</dt><dd>{v.registrationNumber || "未登録"}</dd></div>
                <div><dt>送料</dt><dd>{yen(v.shippingFeeYen)}</dd></div>
                {v.discountYen > 0n && <div><dt>店舗のクーポン</dt><dd>{yen(-v.discountYen)}</dd></div>}
                <div className="sum"><dt>合計（税込）</dt><dd>{yen(v.totalYen)}</dd></div>
                {v.mallDiscountYen > 0n && <div><dt>うちモールのクーポン</dt><dd>{yen(v.mallDiscountYen)}</dd></div>}
                {v.points > 0n && <div><dt>うちポイント</dt><dd>{yen(v.points)}</dd></div>}
                <Taxes taxes={v.taxes} />
              </dl>
              {!v.registrationNumber && <p className="sub">登録番号がないため、適格請求書にはなりません。番号は「店舗の設定」で入れられます。</p>}
            </aside>
          </div>
        )}
      </Loaded>
    </>
  );
}
