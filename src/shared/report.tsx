import type { Day, ProductSales, Totals } from "@nakamise/contracts/analytics/v1/analytics_service";
import { type ReactNode, useState } from "react";
import { useSearchParams } from "react-router";
import { count, yen } from "./format.ts";
import { niceMax, periodOf, periods } from "./period.ts";
import { Empty, Figures } from "./ui.tsx";

/** 期間を選ぶタブと、選んだ期間。期間は画面のURLの ?period= に入れ、ほかの値は残す。 */
export function usePeriod() {
  const [search, setSearch] = useSearchParams();
  const [now] = useState(() => new Date());
  const id = periods.find((p) => p.id === search.get("period"))?.id ?? "30";
  const tabs = (
    <div className="tabs" role="group" aria-label="期間">
      {periods.map((p) => <button key={p.id} type="button" aria-pressed={p.id === id} onClick={() => setSearch((s) => { s.set("period", p.id); return s; }, { replace: true })}>{p.text}</button>)}
    </div>
  );
  return { period: periodOf(id, now), tabs };
}

type ReportProps = { totals?: Totals | undefined; previous?: Totals | undefined; days: Day[]; products: ProductSales[]; product: (p: ProductSales) => ReactNode; mall?: boolean; children?: ReactNode };
export function Report({ totals: t, previous: p, days, products, product, mall, children }: ReportProps) {
  if (!t || !p) return null;
  if (t.orders === 0n && t.refundYen === 0n) return <Empty title="この期間の売上はありません"><p>注文が成立すると、少し遅れてここに反映されます。</p></Empty>;
  const before = (value: string) => `前の期間は ${value}`;
  return (
    <div className="stack">
      <Figures items={[
        { label: "売上（税込、送料込み）", value: yen(t.salesYen), note: before(yen(p.salesYen)) },
        { label: "注文", value: `${count(t.orders)}件`, note: before(`${count(p.orders)}件`) },
        { label: "売れた商品", value: `${count(t.units)}点`, note: before(`${count(p.units)}点`) },
        { label: "買った人", value: `${count(t.buyers)}人`, note: `うち、前にも買った人は${count(t.repeatBuyers)}人` },
        { label: "取消と返品", value: yen(t.refundYen), note: before(yen(p.refundYen)) },
        ...(mall ? [{ label: "モールの値引きとポイント", value: yen(t.mallDiscountYen), note: before(yen(p.mallDiscountYen)) }] : []),
      ]} />
      <section className="panel">
        <h2>日ごとの売上</h2>
        <DailySales days={days} />
      </section>
      {products.length > 0 && (
        <section className="panel">
          <h2>売れている商品</h2>
          <table className="table">
            <thead><tr><th>商品</th><th className="num">売れた数</th><th className="num">売上（送料を除く）</th></tr></thead>
            <tbody>{products.map((x) => <tr key={x.productId}><td>{product(x)}</td><td className="num" data-label="売れた数">{count(x.units)}</td><td className="num" data-label="売上">{yen(x.salesYen)}</td></tr>)}</tbody>
          </table>
        </section>
      )}
      {children}
    </div>
  );
}

const compact = new Intl.NumberFormat("ja-JP", { notation: "compact" });
const short = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

/** 日ごとの売上の棒グラフ。棒に触れるか、矢印キーで動かすと、その日の数字が出る。同じ数字は下の表でも読める。 */
function DailySales({ days }: { days: Day[] }) {
  const [active, setActive] = useState<number>();
  const top = niceMax(Math.max(0, ...days.map((d) => Number(d.salesYen))));
  const now = active === undefined ? undefined : days[active];
  const move = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setActive((i) => Math.min(days.length - 1, Math.max(0, (i ?? days.length - 1) + step)));
  };
  // 日付の文字は、最大で6つに間引く。
  const every = Math.ceil(days.length / 6);
  return (
    <>
      <div className="chart">
        <div className="scale" aria-hidden="true">{[top, top / 2, 0].map((n) => <span key={n}>{compact.format(n)}</span>)}</div>
        <div className="plot" tabIndex={0} role="group" aria-label="日ごとの売上のグラフ。左右の矢印キーで日を選べます。" onKeyDown={move} onFocus={() => setActive((i) => i ?? days.length - 1)} onBlur={() => setActive(undefined)} onPointerLeave={() => setActive(undefined)}>
          {days.map((d, i) => (
            <span key={d.date} data-on={i === active || undefined} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
              <i style={{ height: `${(Number(d.salesYen) / top) * 100}%` }} />
            </span>
          ))}
          {now && active !== undefined && (
            <div className="tip" role="status" style={{ left: `${((active + 0.5) / days.length) * 100}%`, translate: `${-(active / Math.max(1, days.length - 1)) * 100}% 0` }}>
              <b>{yen(now.salesYen)}</b>
              <span>{short(now.date)}　注文 {count(now.orders)}件{now.refundYen > 0n && `　取消と返品 ${yen(now.refundYen)}`}</span>
            </div>
          )}
        </div>
        <div className="dates" aria-hidden="true">{days.map((d, i) => <span key={d.date}>{i % every === 0 && <span>{short(d.date)}</span>}</span>)}</div>
      </div>
      <details className="numbers">
        <summary>数字を表で見る</summary>
        <table className="table">
          <thead><tr><th>日</th><th className="num">注文</th><th className="num">売上</th><th className="num">取消と返品</th></tr></thead>
          <tbody>{days.toReversed().map((d) => <tr key={d.date}><td>{short(d.date)}</td><td className="num" data-label="注文">{count(d.orders)}</td><td className="num" data-label="売上">{yen(d.salesYen)}</td><td className="num" data-label="取消と返品">{yen(d.refundYen)}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  );
}
