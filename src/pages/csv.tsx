import { createClient } from "@connectrpc/connect";
import { CatalogService, ProductStatus } from "@nakamise/contracts/catalog/v1/catalog_service";
import { FulfillmentService } from "@nakamise/contracts/fulfillment/v1/fulfillment_service";
import { InventoryService } from "@nakamise/contracts/inventory/v1/inventory_service";
import { OrderService, SellerOrderStatus, type ShopOrder } from "@nakamise/contracts/order/v1/order_service";
import { useMutation } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { useShop } from "../app.tsx";
import { CsvError, decode, type Plan, readTable, type Row, toCsv } from "../csv.ts";
import { orderColumns, orderRows, placedBetween, planShipping, requiredOrderColumns, type ShipRequest } from "../csv-orders.ts";
import { planProducts, productColumns, type ProductRequest, productRows, requiredProductColumns } from "../csv-products.ts";
import { planStock, requiredStockColumns, stockColumns, type StockRequest, stockRows } from "../csv-stock.ts";
import { transport } from "../shared/api.ts";
import { messageOf } from "../shared/errors.ts";
import { count } from "../shared/format.ts";
import { Field, Head, text } from "../shared/ui.tsx";
import { Unsaved } from "../shared/unsaved.tsx";
import { todayInJapan } from "../shipping-input.ts";

const catalog = createClient(CatalogService, transport);
const inventory = createClient(InventoryService, transport);
const orders = createClient(OrderService, transport);
const fulfillment = createClient(FulfillmentService, transport);

const pageSize = 100;

/** 続きがなくなるまで読む。until が true を返したら、そこで止める。 */
async function all<T>(read: (pageToken: string) => Promise<{ list: T[]; nextPageToken: string }>, until?: (last: T) => boolean): Promise<T[]> {
  const res: T[] = [];
  let pageToken = "";
  do {
    const page = await read(pageToken);
    res.push(...page.list);
    pageToken = page.nextPageToken;
    const last = page.list.at(-1);
    if (last !== undefined && until?.(last)) break;
  } while (pageToken);
  return res;
}

const allProducts = (shopId: string) => all(async (pageToken) => {
  const r = await catalog.listProducts({ shopId, pageSize, pageToken });
  return { list: r.products, nextPageToken: r.nextPageToken };
});
const allStocks = (shopId: string) => all(async (pageToken) => {
  const r = await inventory.listStocks({ shopId, pageSize, pageToken });
  return { list: r.stocks, nextPageToken: r.nextPageToken };
});
/** 新しい順に届くので、from より前の注文まで来たら止める。 */
const allOrders = (shopId: string, status: SellerOrderStatus, from = "") => all(async (pageToken) => {
  const r = await orders.listShopOrders({ shopId, status, pageSize, pageToken });
  return { list: r.orders, nextPageToken: r.nextPageToken };
}, (last) => !!from && !placedBetween(last, from, ""));
/** 発送を待っている注文。古い順。 */
const waitingOrders = async (shopId: string) => {
  const lists = await Promise.all([SellerOrderStatus.CONFIRMED, SellerOrderStatus.PREPARING].map((s) => allOrders(shopId, s)));
  return lists.flat().toSorted((a, b) => Number((a.placedAt?.seconds ?? 0n) - (b.placedAt?.seconds ?? 0n)));
};

function save(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name}-${todayInJapan()}.csv` });
  a.click();
  // すぐに消すと、ファイルの名前が付かないまま保存されることがある。
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

type ExportProps = { name: string; columns: readonly string[]; read: (form: FormData) => Promise<(string | bigint)[][]>; children: ReactNode };
function Export({ name, columns, read, children }: ExportProps) {
  const run = useMutation({ mutationFn: async (form: FormData) => {
    const rows = await read(form);
    if (rows.length > 0) save(name, toCsv(columns, rows));
    return rows.length;
  } });
  return (
    <section className="panel stack">
      <h2>書き出す</h2>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run.mutate(new FormData(e.currentTarget)); }}>
        {children}
        <div className="actions"><button className="button" disabled={run.isPending}>{run.isPending ? "書き出しています" : "CSVを保存する"}</button></div>
        {run.data !== undefined && <p role="status">{run.data > 0 ? `${count(run.data)}行を書き出しました。` : "書き出すものがありません。"}</p>}
        {run.error && <p className="error" role="alert">{messageOf(run.error)}</p>}
      </form>
    </section>
  );
}

type ImportProps<T> = {
  required: readonly string[];
  plan: (rows: Row[]) => Promise<Plan<T>>;
  apply: (request: T, form: FormData) => Promise<unknown>;
  action: string;
  /** 使わなかった行の呼び名。 */
  same: string;
  options?: ReactNode;
  children: ReactNode;
};
const shown = 100;

function Import<T>({ required, plan, apply, action, same, options, children }: ImportProps<T>) {
  const [done, setDone] = useState(0);
  const [input, setInput] = useState(0);
  const read = useMutation({ mutationFn: async (file: File) => {
    if (file.size > 5_000_000) throw new CsvError("5MBまでのファイルを選んでください。");
    return plan(readTable(decode(await file.arrayBuffer()), required));
  } });
  const run = useMutation({ mutationFn: async ({ steps, form }: { steps: Plan<T>["steps"]; form: FormData }) => {
    const failures: { step: Plan<T>["steps"][number]; title: string; text: string }[] = [];
    setDone(0);
    // 1件の失敗で止めず、残りを進める。
    for (const step of steps) {
      try {
        await apply(step.request, form);
      } catch (e) {
        failures.push({ step, title: step.title, text: messageOf(e) });
      }
      setDone((n) => n + 1);
    }
    return { total: steps.length, failures, form };
  } });
  const p = read.data;
  const failures = run.data?.failures ?? [];
  const choose = (file: File | undefined) => { run.reset(); if (file) read.mutate(file); else read.reset(); };
  return (
    <section className="panel stack">
      <h2>取り込む</h2>
      {children}
      <div className="csv-file">
        <Field label="CSVファイル" error={read.error ? (read.error instanceof CsvError ? read.error.message : messageOf(read.error)) : undefined}>
          {(f) => <input {...f} key={input} type="file" accept=".csv,text/csv" disabled={run.isPending} onChange={(e) => choose(e.target.files?.[0])} />}
        </Field>
      </div>
      {read.isPending && <p className="sub" role="status">確かめています</p>}
      {p && !run.data && (p.troubles.length > 0 ? (
        <div className="stack" role="alert">
          <p className="error">直すところが{count(p.troubles.length)}か所あります。まだ何も取り込んでいません。</p>
          <ul className="csv-list">{p.troubles.slice(0, shown).map((t, i) => <li key={i}><b>{t.line}行目</b><span>{t.text}</span></li>)}</ul>
        </div>
      ) : p.steps.length === 0 ? <p role="status">取り込むものはありません。{same}が{count(p.same)}件あります。</p> : (
        <form className="stack csv-run" onSubmit={(e) => { e.preventDefault(); run.mutate({ steps: p.steps, form: new FormData(e.currentTarget) }); }}>
          <p role="status"><b>{count(p.steps.length)}件</b>を取り込みます。{p.same > 0 && `${same}は${count(p.same)}件です。`}</p>
          <ul className="csv-list">{p.steps.slice(0, shown).map((s, i) => <li key={i}><b>{s.title}</b><span>{s.note}</span></li>)}</ul>
          {p.steps.length > shown && <p className="sub">ほか{count(p.steps.length - shown)}件</p>}
          {options}
          {run.isPending ? <><progress value={done} max={run.variables.steps.length} aria-label="進み具合" /><p role="status">{count(done)} / {count(run.variables.steps.length)}件</p></>
            : <div className="actions"><button className="button">{action}</button></div>}
        </form>
      ))}
      {run.data && (
        <div className="stack csv-run" role="status">
          <p><b>{count(run.data.total - failures.length)}件を取り込みました。</b>{failures.length > 0 && `${count(failures.length)}件はできませんでした。`}</p>
          {failures.length > 0 && <ul className="csv-list">{failures.map((f, i) => <li key={i}><b>{f.title}</b><span className="error">{f.text}</span></li>)}</ul>}
          <div className="actions">
            {/* 応答がなかっただけで、反映されていることもある。同じ鍵で送り直すので、二重にはならない。 */}
            {failures.length > 0 && <button className="button" onClick={() => run.mutate({ steps: failures.map((f) => f.step), form: run.data.form })}>できなかった分をやり直す</button>}
            <button className="button quiet" onClick={() => { run.reset(); read.reset(); setInput((n) => n + 1); }}>ほかのファイルを取り込む</button>
          </div>
        </div>
      )}
      <Unsaved when={run.isPending} />
    </section>
  );
}

const Excel = ({ children }: { children?: ReactNode }) => (
  <p className="sub">Excel や Google スプレッドシートで開けます。{children}</p>
);

export function ProductsCsvPage() {
  const shop = useShop();
  const load = async () => {
    const [products, { categories }] = await Promise.all([allProducts(shop.id), catalog.listCategories({})]);
    return { products, categories };
  };
  const apply = async ({ id, ...r }: ProductRequest, form: FormData) => {
    if (id) return catalog.updateProduct({ shopId: shop.id, productId: id, content: r.content, skus: r.skus });
    // 前に途中で失敗していても、同じ鍵なので二重には登録しない。
    const { product } = await catalog.createProduct({ shopId: shop.id, ...r });
    if (product?.status === ProductStatus.DRAFT && form.has("submit")) await catalog.submitProduct({ shopId: shop.id, productId: product.id });
    return product;
  };
  return (
    <>
      <Head title="商品のCSV" back={{ to: `/shops/${shop.id}/products`, text: "商品の一覧" }} />
      <div className="stack">
        <Export name="商品" columns={productColumns} read={async () => {
          const { products, categories } = await load();
          return productRows(products.filter((p) => p.status !== ProductStatus.ARCHIVED), categories);
        }}>
          <p>種類ごとに1行です。販売を終えた商品は入りません。</p>
          <Excel />
        </Export>
        <Import
          required={requiredProductColumns} action="この内容で取り込む" same="変わらない商品"
          plan={async (rows) => { const { products, categories } = await load(); return planProducts(rows, products, categories); }} apply={apply}
          options={<label className="check"><input type="checkbox" name="submit" />新しい商品は、そのまま審査に出す</label>}
        >
          <p>書き出したファイルを直して選んでください。取り込む前に、変わる内容を確かめられます。</p>
          <ul className="sub">
            <li>新しい商品は、商品IDと種類IDを空にして行を足します。色やサイズの違いは、同じ商品名の行を並べます。</li>
            <li>写真が2枚以上あるときは、1つの枠の中で改行してURLを並べます。</li>
            <li>行を消しても、商品と種類は消えません。のしや名入れなどの選択肢も、そのまま残ります。</li>
          </ul>
        </Import>
      </div>
    </>
  );
}

export function StockCsvPage() {
  const shop = useShop();
  const apply = ({ kind, quantity, ...r }: StockRequest) => (kind === "receive"
    ? inventory.receiveStock({ shopId: shop.id, ...r, quantity }) : inventory.countStock({ shopId: shop.id, ...r, counted: quantity }));
  return (
    <>
      <Head title="在庫のCSV" back={{ to: `/shops/${shop.id}/stock`, text: "在庫の一覧" }} />
      <div className="stack">
        <Export name="在庫" columns={stockColumns} read={async () => stockRows(await allStocks(shop.id))}>
          <p>種類ごとに、いまの数を書き出します。</p>
          <Excel />
        </Export>
        <Import required={requiredStockColumns} action="在庫に反映する" same="数を入れていないか、変わらない行" plan={async (rows) => planStock(rows, await allStocks(shop.id))} apply={apply}>
          <p>書き出したファイルの<b>「入荷した数」</b>か<b>「数えた数」</b>に、数を入れて選んでください。空の行は変わりません。</p>
          <p className="sub">「入荷した数」は、いまの数に足します。「数えた数」は、棚卸の結果に置き換えます。「実際の数」の列を直しても、反映しません。</p>
        </Import>
      </div>
    </>
  );
}

export function OrdersCsvPage() {
  const shop = useShop();
  const read = async (form: FormData) => {
    const [from, to] = [text(form, "from"), text(form, "to")];
    const [list, stocks] = await Promise.all([
      form.get("target") === "all" ? allOrders(shop.id, SellerOrderStatus.UNSPECIFIED, from) : waitingOrders(shop.id),
      allStocks(shop.id),
    ]);
    return orderRows(list.filter((o: ShopOrder) => placedBetween(o, from, to)), new Map(stocks.map((s) => [s.skuId, s.skuCode])));
  };
  return (
    <>
      <Head title="注文のCSV" back={{ to: `/shops/${shop.id}/orders`, text: "注文の一覧" }} />
      <div className="stack">
        <Export name="注文" columns={orderColumns} read={read}>
          <div className="fields">
            <Field label="書き出す注文">{(f) => <select {...f} name="target"><option value="waiting">発送を待つ注文</option><option value="all">すべて</option></select>}</Field>
            <Field label="注文した日" hint="いつから。任意">{(f) => <input {...f} type="date" name="from" />}</Field>
            <Field label="注文した日" hint="いつまで。任意">{(f) => <input {...f} type="date" name="to" />}</Field>
          </div>
          <p className="sub">商品ごとに1行です。お客さまの名前と住所が入るので、使い終わったら消してください。Excel でそのまま開くと、電話番号の先頭の0が消えて見えます。</p>
        </Export>
        <Import<ShipRequest>
          required={requiredOrderColumns} action="発送したことを知らせる" same="使わない行（空の行と、発送を待っていない注文）"
          plan={async (rows) => planShipping(rows, await waitingOrders(shop.id))} apply={(r) => fulfillment.shipShipment({ shopId: shop.id, ...r })}
        >
          <p>書き出したファイルに<b>「運送会社」</b>と<b>「送り状の番号」</b>を入れて選ぶと、まとめて発送を登録します。お客さまには、発送のメールが届きます。</p>
          <p className="sub">運送会社は、ヤマト運輸、佐川急便、日本郵便、そのほか のどれかです。1つの注文に商品がいくつかあるときは、最初の行だけに入れて構いません。発送した後は、注文を取り消せません。</p>
        </Import>
      </div>
    </>
  );
}
