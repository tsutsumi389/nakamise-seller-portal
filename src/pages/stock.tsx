import { useInfiniteQuery, useMutation } from "@connectrpc/connect-query";
import { InventoryService, type Stock } from "@nakamise/contracts/inventory/v1/inventory_service";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useShop } from "../app.tsx";
import { movementLabels } from "../labels.ts";
import { count, dateLabel, parseInteger } from "../shared/format.ts";
import { Ask, Empty, Field, Head, Loaded, More, text } from "../shared/ui.tsx";
import { lowStock } from "./home.tsx";

export function StockPage() {
  const shop = useShop();
  const [target, setTarget] = useState<{ stock: Stock; kind: "receive" | "count" }>();
  const [search] = useSearchParams();
  const low = search.has("low");
  const stocks = useInfiniteQuery(InventoryService.method.listStocks, { shopId: shop.id, pageSize: 100, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined,
  });
  // 少ない在庫は画面の側で選ぶので、全部を読み込む。
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = stocks;
  useEffect(() => {
    if (low && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [low, hasNextPage, isFetchingNextPage, fetchNextPage]);
  return (
    <>
      <Head title="在庫"><Link className="button quiet" to="csv">CSV</Link></Head>
      <nav className="tabs" aria-label="在庫で絞る">
        <Link to="?" aria-current={low ? undefined : "page"}>すべて</Link>
        <Link to="?low" aria-current={low ? "page" : undefined}>残り{String(lowStock)}点以下</Link>
      </nav>
      <Loaded query={stocks}>
        {(d) => {
          const all = d.pages.flatMap((p) => p.stocks);
          const list = low ? all.filter((s) => s.available <= lowStock) : all;
          if (low && list.length === 0) return hasNextPage ? <p className="sub" role="status">読み込んでいます</p> : <Empty title="少なくなった在庫はありません" />;
          if (list.length === 0) return <Empty title="在庫はまだありません"><p>商品を登録すると、種類ごとの在庫がここに出ます。</p></Empty>;
          return (
            <>
              <table className="table">
                <thead><tr><th>商品</th><th>管理番号</th><th className="num">実際の数</th><th className="num">注文で確保</th><th className="num">売れる数</th><th><span className="hidden">操作</span></th></tr></thead>
                <tbody>
                  {list.map((s) => (
                    <tr key={s.skuId}>
                      <td><Link to={s.skuId}><b>{s.name}</b></Link></td>
                      <td>{s.skuCode}</td>
                      <td className="num" data-label="実際の数">{count(s.onHand)}</td>
                      <td className="num" data-label="確保">{count(s.reserved)}</td>
                      <td className={s.available <= lowStock ? "num low" : "num"} data-label="売れる数">{count(s.available)}</td>
                      <td>
                        <div className="actions">
                          <button className="button quiet small" onClick={() => setTarget({ stock: s, kind: "receive" })}>入荷を足す</button>
                          <button className="button quiet small" onClick={() => setTarget({ stock: s, kind: "count" })}>数を直す</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <More query={stocks} />
            </>
          );
        }}
      </Loaded>
      {target && <Adjust key={target.stock.skuId + target.kind} {...target} onClose={() => setTarget(undefined)} />}
    </>
  );
}

function Adjust({ stock, kind, onClose }: { stock: Stock; kind: "receive" | "count"; onClose: () => void }) {
  const receive = useMutation(InventoryService.method.receiveStock, { meta: { done: "在庫に足しました" } });
  const recount = useMutation(InventoryService.method.countStock, { meta: { done: "在庫の数を直しました" } });
  const [key] = useState(() => crypto.randomUUID());
  const [problem, setProblem] = useState<string>();
  const active = kind === "receive" ? receive : recount;
  const submit = (f: FormData) => {
    const n = parseInteger(text(f, "quantity"));
    if (n === undefined || (kind === "receive" && n === 0n)) {
      setProblem(kind === "receive" ? "1以上の整数を入力してください" : "0以上の整数を入力してください");
      return;
    }
    setProblem(undefined);
    const common = { shopId: stock.shopId, skuId: stock.skuId, note: text(f, "note"), idempotencyKey: key };
    if (kind === "receive") receive.mutate({ ...common, quantity: n }, { onSuccess: onClose });
    else recount.mutate({ ...common, counted: n }, { onSuccess: onClose });
  };
  return (
    <Ask title={kind === "receive" ? "入荷を足す" : "実際の数に直す"} action={kind === "receive" ? "在庫に足す" : "この数に直す"} pending={active.isPending} error={active.error} onClose={onClose} onSubmit={submit}>
      <p><b>{stock.name}</b><br /><span className="sub">いまの記録は{count(stock.onHand)}点です。{kind === "receive" ? "入力した数を足します。" : "数え直した結果を入れてください（棚卸）。"}</span></p>
      <Field label={kind === "receive" ? "入荷した数" : "数えた数"} error={problem}>{(p) => <input {...p} name="quantity" inputMode="numeric" autoFocus />}</Field>
      <Field label="メモ" hint="任意">{(p) => <input {...p} name="note" maxLength={500} />}</Field>
    </Ask>
  );
}

const signed = (n: bigint) => (n > 0n ? `+${count(n)}` : count(n));

export function MovementsPage() {
  const shop = useShop();
  const { skuId = "" } = useParams();
  const movements = useInfiniteQuery(InventoryService.method.listStockMovements, { shopId: shop.id, skuId, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined,
  });
  return (
    <>
      <Head title="在庫の履歴" back={{ to: `/shops/${shop.id}/stock`, text: "在庫の一覧" }} />
      <Loaded query={movements}>
        {(d) => {
          const list = d.pages.flatMap((p) => p.movements);
          if (list.length === 0) return <Empty title="まだ動きはありません" />;
          return (
            <>
              <table className="table">
                <thead><tr><th>内容</th><th>日時</th><th className="num">実際の数</th><th className="num">注文で確保</th><th>メモ</th></tr></thead>
                <tbody>
                  {list.map((m, i) => (
                    <tr key={i}>
                      <td><b>{movementLabels[m.kind]}</b></td>
                      <td>{dateLabel(m.occurredAt)}</td>
                      <td className="num" data-label="実際の数">{signed(m.onHandDelta)}</td>
                      <td className="num" data-label="確保">{signed(m.reservedDelta)}</td>
                      <td>{m.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <More query={movements} />
            </>
          );
        }}
      </Loaded>
    </>
  );
}
