import { useInfiniteQuery, useMutation, useQuery } from "@connectrpc/connect-query";
import { CatalogService, type Product, ProductStatus, TaxCategory } from "@nakamise/contracts/catalog/v1/catalog_service";
import { InventoryService } from "@nakamise/contracts/inventory/v1/inventory_service";
import { ShopStatus } from "@nakamise/contracts/seller/v1/seller_service";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useShop } from "../app.tsx";
import { productLabels, taxLabels } from "../labels.ts";
import { optionRows, type ProductForm, type SkuRow, toRequest, validate } from "../product-input.ts";
import { yen } from "../shared/format.ts";
import { Ask, Careful, Empty, Field, Head, Loaded, More, Next, Problem, ProductImage, Progress, State } from "../shared/ui.tsx";
import { OptionList } from "../shared/options.tsx";
import { Unsaved } from "../shared/unsaved.tsx";
import { ImageTests } from "./image-tests.tsx";
import { OptionEditor } from "./option-editor.tsx";

const filters = [
  { status: ProductStatus.UNSPECIFIED, text: "すべて" },
  ...[ProductStatus.PUBLISHED, ProductStatus.IN_REVIEW, ProductStatus.DRAFT, ProductStatus.STOPPED, ProductStatus.ARCHIVED].map((status) => ({ status, text: productLabels[status].text })),
];

function priceOf(p: Product): string {
  const prices = p.skus.filter((s) => s.active).map((s) => s.priceYen).toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const [min, max] = [prices[0], prices.at(-1)];
  if (min === undefined || max === undefined) return "";
  return min === max ? yen(min) : `${yen(min)}から`;
}

export function ProductsPage() {
  const shop = useShop();
  const [search] = useSearchParams();
  const status = Number(search.get("status") ?? 0) as ProductStatus;
  const products = useInfiniteQuery(CatalogService.method.listProducts, { shopId: shop.id, status, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined,
  });
  return (
    <>
      <Head title="商品"><Link className="button quiet" to="csv">CSV</Link><Link className="button" to="new">商品を登録する</Link></Head>
      <nav className="tabs" aria-label="状態で絞る">
        {filters.map((f) => <Link key={f.status} to={f.status ? `?status=${f.status}` : "?"} aria-current={status === f.status ? "page" : undefined}>{f.text}</Link>)}
      </nav>
      <Loaded query={products}>
        {(d) => {
          const list = d.pages.flatMap((p) => p.products);
          if (list.length === 0) return <Empty title="商品はありません" />;
          return (
            <>
              <table className="table">
                <thead><tr><th>商品</th><th className="num">価格</th><th className="num">種類</th><th>状態</th></tr></thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.id}>
                      <td><span className="with-image"><ProductImage src={p.content?.imageUrls[0]} name={p.content?.name ?? ""} /><Link className="row" to={p.id}>{p.content?.name}</Link></span></td>
                      <td className="num">{priceOf(p)}</td>
                      <td className="num" data-label="種類">{p.skus.filter((s) => s.active).length}</td>
                      <td><State label={productLabels[p.status]} />{p.statusReason && p.status === ProductStatus.DRAFT && <span className="error"> 差し戻し</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <More query={products} />
            </>
          );
        }}
      </Loaded>
    </>
  );
}

export function ProductPage() {
  const { productId = "" } = useParams();
  return productId === "new" ? <NewProduct /> : <ExistingProduct key={productId} id={productId} />;
}

function NewProduct() {
  const shop = useShop();
  const navigate = useNavigate();
  const create = useMutation(CatalogService.method.createProduct, { meta: { done: "下書きを保存しました" } });
  // 送り直しても二重に登録しないよう、画面を開いている間は同じ鍵を使う。
  const [key] = useState(() => crypto.randomUUID());
  return (
    <>
      <Head title="商品を登録する" back={{ to: `/shops/${shop.id}/products`, text: "商品の一覧" }} />
      <Editor
        action="下書きとして保存する" pending={create.isPending} error={create.error}
        onSave={(form) => create.mutate({ shopId: shop.id, idempotencyKey: key, ...toRequest(form) }, { onSuccess: (r) => void navigate(`/shops/${shop.id}/products/${r.product?.id}`, { replace: true }) })}
      />
    </>
  );
}

const about: Partial<Record<ProductStatus, string>> = {
  [ProductStatus.IN_REVIEW]: "運営が確かめています。承認されると公開します。待つ間に、在庫を入れておけます。",
  [ProductStatus.PUBLISHED]: "お客さまに公開しています。保存した変更は、すぐに画面に出ます。",
  [ProductStatus.STOPPED]: "運営が販売を止めています。",
  [ProductStatus.ARCHIVED]: "販売を終えた商品です。",
};

const stages = [ProductStatus.DRAFT, ProductStatus.IN_REVIEW, ProductStatus.PUBLISHED];

/** 公開しても在庫がなければ買えないので、入れ忘れを知らせる。 */
function NoStock({ product: p }: { product: Product }) {
  const active = p.skus.filter((s) => s.active).map((s) => s.id);
  const found = useQuery(InventoryService.method.batchGetAvailability, { skuIds: active }, { enabled: active.length > 0 });
  if (!found.data || found.data.availabilities.some((a) => a.available > 0n)) return null;
  return (
    <Next title="在庫を入れる" actions={<Link className="button" to={`/shops/${p.shopId}/stock`}>在庫の画面を開く</Link>}>
      <p className="sub">公開していますが、在庫がないため売り切れと表示しています。</p>
    </Next>
  );
}

function ExistingProduct({ id }: { id: string }) {
  const shop = useShop();
  const key = { shopId: shop.id, productId: id };
  const product = useQuery(CatalogService.method.getProduct, key);
  const update = useMutation(CatalogService.method.updateProduct, { meta: { done: "変更を保存しました" } });
  const submit = useMutation(CatalogService.method.submitProduct, { meta: { done: "審査に出しました" } });
  const unpublish = useMutation(CatalogService.method.unpublishProduct, { meta: { done: "下書きに戻しました" } });
  const archive = useMutation(CatalogService.method.archiveProduct, { meta: { done: "販売を終えました" } });
  const [asking, setAsking] = useState(false);
  const [dirty, setDirty] = useState(false);
  return (
    <Loaded query={product}>
      {({ product: p }) => {
        if (!p) return null;
        const draft = p.status === ProductStatus.DRAFT;
        const editable = shop.status !== ShopStatus.CLOSED && [ProductStatus.DRAFT, ProductStatus.IN_REVIEW, ProductStatus.PUBLISHED].includes(p.status);
        const pending = update.isPending || submit.isPending || unpublish.isPending;
        return (
          <>
            <Head title={p.content?.name} back={{ to: `/shops/${shop.id}/products`, text: "商品の一覧" }}>
              <State label={productLabels[p.status]} />
              {(p.status === ProductStatus.IN_REVIEW || p.status === ProductStatus.PUBLISHED) && <button className="button quiet" disabled={pending} onClick={() => unpublish.mutate(key)}>{p.status === ProductStatus.PUBLISHED ? "公開をやめる" : "審査を取り下げる"}</button>}
            </Head>
            <div className="stack">
              {stages.includes(p.status) && <Progress label="公開までの進み具合" steps={["下書き", "審査", "公開"]} at={stages.indexOf(p.status)} />}
              {p.statusReason && <p className="notice warn">運営から: {p.statusReason}</p>}
              {draft && (
                <Next title={p.statusReason ? "内容を直して、もう一度審査に出す" : "内容を確かめて、審査に出す"} actions={<button className="button" disabled={pending || dirty || update.isError} onClick={() => submit.mutate(key)}>審査に出す</button>}>
                  <p className="sub">{dirty || update.isError ? "先に、下の変更を保存してください。" : "運営が確かめ、承認すると公開します。"}</p>
                </Next>
              )}
              {about[p.status] && <p className="notice">{about[p.status]}</p>}
              {p.status === ProductStatus.PUBLISHED && <NoStock product={p} />}
              <ImageTests product={p} />
              <Problem error={submit.error ?? unpublish.error} />
              {editable ? (
                <Editor
                  key={update.data?.product?.skus.map((s) => s.id).join()} product={update.data?.product ?? p} action="変更を保存する" onDirty={setDirty} pending={pending} error={update.error}
                  onSave={(form) => update.mutate({ ...key, ...toRequest(form) })}
                />
              ) : <Summary product={p} />}
              {p.status !== ProductStatus.ARCHIVED && <Careful items={[{ text: "お客さまの画面から消え、元に戻せません。", action: "この商品の販売を終える", onClick: () => setAsking(true) }]} />}
            </div>
            {asking && (
              <Ask title="販売を終えますか？" action="販売を終える" danger pending={archive.isPending} error={archive.error} onClose={() => { setAsking(false); archive.reset(); }}
                onSubmit={() => archive.mutate(key, { onSuccess: () => setAsking(false) })}>
                <p>お客さまの画面から消え、元に戻せません。過去の注文は残ります。</p>
              </Ask>
            )}
          </>
        );
      }}
    </Loaded>
  );
}

function Summary({ product: p }: { product: Product }) {
  const category = useQuery(CatalogService.method.listCategories, {}).data?.categories.find((c) => c.id === p.content?.categoryId);
  return (
    <section className="panel stack">
      <div className="photos">{p.content?.imageUrls.map((url) => <ProductImage key={url} src={url} name="" />)}</div>
      <p className="text">{p.content?.description}</p>
      <dl className="pairs">
        <div><dt>カテゴリ</dt><dd>{category?.name}</dd></div>
        <div><dt>消費税</dt><dd>{p.content && taxLabels[p.content.taxCategory]}</dd></div>
      </dl>
      <table className="table">
        <thead><tr><th>種類</th><th>管理番号</th><th className="num">価格（税込）</th></tr></thead>
        <tbody>{p.skus.filter((s) => s.active).map((s) => <tr key={s.id}><td>{s.name || "（呼び名なし）"}</td><td>{s.code}</td><td className="num">{yen(s.priceYen)}</td></tr>)}</tbody>
      </table>
      {!!p.content?.options.length && <OptionList options={p.content.options} />}
    </section>
  );
}

const emptySku = (): SkuRow => ({ key: crypto.randomUUID(), id: "", code: "", name: "", price: "" });

const initial = (p: Product | undefined): ProductForm => ({
  name: p?.content?.name ?? "", description: p?.content?.description ?? "", categoryId: p?.content?.categoryId ?? "",
  tax: p?.content?.taxCategory ?? TaxCategory.STANDARD, images: p?.content?.imageUrls.length ? p.content.imageUrls : [""],
  skus: p ? p.skus.filter((s) => s.active).map((s) => ({ key: s.id, id: s.id, code: s.code, name: s.name, price: String(s.priceYen) })) : [emptySku()],
  options: optionRows(p?.content?.options ?? []),
});

type EditorProps = { product?: Product; action: string; onDirty?: (dirty: boolean) => void; pending: boolean; error: unknown; onSave: (f: ProductForm) => void };

function Editor({ product, action, onDirty, pending, error, onSave }: EditorProps) {
  const categories = useQuery(CatalogService.method.listCategories, {});
  const [form, setForm] = useState(() => initial(product));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dirty, change] = useState(false);
  const setDirty = (v: boolean) => { change(v); onDirty?.(v); };
  const set = (change: Partial<ProductForm>) => { setForm({ ...form, ...change }); setDirty(true); };
  const setSku = (key: string, change: Partial<SkuRow>) => set({ skus: form.skus.map((s) => (s.key === key ? { ...s, ...change } : s)) });
  const save = () => {
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      // 間違いのある最初の欄へ移る。
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".form [aria-invalid]")?.focus());
      return;
    }
    setDirty(false);
    onSave(form);
  };
  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      <fieldset className="panel" disabled={pending}>
        <legend>商品の内容</legend>
        <div className="fields">
          <Field label="商品名" wide error={errors.name}>{(f) => <input {...f} value={form.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} />}</Field>
          <Field label="説明" hint="任意" wide>{(f) => <textarea {...f} rows={6} value={form.description} maxLength={10_000} onChange={(e) => set({ description: e.target.value })} />}</Field>
          <Field label="カテゴリ" error={errors.categoryId}>
            {(f) => (
              <select {...f} value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
                <option value="">選んでください</option>
                {categories.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
          </Field>
          <Field label="消費税">
            {(f) => (
              <select {...f} value={form.tax} onChange={(e) => set({ tax: Number(e.target.value) })}>
                {[TaxCategory.STANDARD, TaxCategory.REDUCED].map((t) => <option key={t} value={t}>{taxLabels[t]}</option>)}
              </select>
            )}
          </Field>
        </div>
      </fieldset>
      <fieldset className="panel" disabled={pending}>
        <legend>写真</legend>
        <div className="photo-inputs">
          <p className="sub">画像のURLを入力してください。1枚目が代表の写真になります。</p>
          {form.images.map((url, i) => (
            <div key={i} className="photo-input">
              <ProductImage src={url.startsWith("https://") ? url : undefined} name="" />
              <Field label={`${i + 1}枚目`} error={errors[`image-${i}`]}>{(f) => <input {...f} type="url" placeholder="https://" value={url} onChange={(e) => set({ images: form.images.map((v, n) => (n === i ? e.target.value : v)) })} />}</Field>
              {form.images.length > 1 && <button type="button" className="button quiet small" onClick={() => set({ images: form.images.filter((_, n) => n !== i) })}>外す</button>}
            </div>
          ))}
          {form.images.length < 20 && <div><button type="button" className="button quiet small" onClick={() => set({ images: [...form.images, ""] })}>写真を足す</button></div>}
        </div>
      </fieldset>
      <fieldset className="panel" disabled={pending}>
        <legend>種類と価格</legend>
        <div className="skus">
          <p className="sub">色やサイズごとに1行ずつ登録します。種類が1つなら、呼び名は空で構いません。</p>
          {form.skus.map((s) => (
            <div className="sku" key={s.key}>
              <Field label="管理番号" error={errors[`code-${s.key}`]}>{(f) => <input {...f} maxLength={100} value={s.code} onChange={(e) => setSku(s.key, { code: e.target.value })} />}</Field>
              <Field label="呼び名" hint="任意">{(f) => <input {...f} maxLength={200} placeholder="例: 藍色 大" value={s.name} onChange={(e) => setSku(s.key, { name: e.target.value })} />}</Field>
              <Field label="価格（税込、円）" error={errors[`price-${s.key}`]}>{(f) => <input {...f} inputMode="numeric" value={s.price} onChange={(e) => setSku(s.key, { price: e.target.value })} />}</Field>
              {form.skus.length > 1 ? <button type="button" className="button quiet small" onClick={() => set({ skus: form.skus.filter((v) => v.key !== s.key) })}>外す</button> : <span />}
            </div>
          ))}
          {form.skus.length < 100 && <div><button type="button" className="button quiet small" onClick={() => set({ skus: [...form.skus, emptySku()] })}>種類を足す</button></div>}
        </div>
      </fieldset>
      <OptionEditor options={form.options} errors={errors} pending={pending} onChange={(options) => set({ options })} />
      {Object.keys(errors).length > 0 && <p className="error" role="alert">入力を確かめてください。</p>}
      <Problem error={error} />
      {/* 保存に失敗したときも、入力はまだ保存されていない。 */}
      <Unsaved when={dirty || (!!error && !pending)} />
      {(dirty || pending || !!error || !product) && (
        <div className="savebar">
          <button className="button" disabled={pending}>{action}</button>
          <span className="sub">{product ? "保存していない変更があります" : "後から直せます。審査に出すまで、お客さまには見えません。"}</span>
        </div>
      )}
    </form>
  );
}
