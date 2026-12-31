import { useMutation, useQuery } from "@connectrpc/connect-query";
import { SearchService } from "@nakamise/contracts/search/v1/search_service";
import { CoverLayout, HeadingFont, ProductLayout, SellerService, ShopStatus } from "@nakamise/contracts/seller/v1/seller_service";
import { type CSSProperties, useState } from "react";
import { useShop } from "../app.tsx";
import { colors, type DesignForm, designForm, type ItemRow, maxProducts, maxSections, moveUp, newSection, onColor, readDesign, type SectionRow } from "../design-input.ts";
import { yen } from "../shared/format.ts";
import { Field, Head, Loaded, Problem, ProductImage } from "../shared/ui.tsx";
import { Unsaved } from "../shared/unsaved.tsx";

const layouts = [
  { value: CoverLayout.SIDE, text: "文と写真を並べる" },
  { value: CoverLayout.WIDE, text: "写真を大きく見せる" },
  { value: CoverLayout.CENTER, text: "ロゴを中央に置く" },
];
const fonts = [{ value: HeadingFont.GOTHIC, text: "ゴシック体" }, { value: HeadingFont.MINCHO, text: "明朝体" }];
const productLayouts = [{ value: ProductLayout.GRID, text: "多くの商品を一度に見せる" }, { value: ProductLayout.LARGE, text: "大きな写真で1点ずつ見せる" }];

const shownUrl = (url: string) => (url.trim().startsWith("https://") ? url.trim() : undefined);

export function DesignPage() {
  const shop = useShop();
  // 開いたときの商品だけを使う。直している間に、入力を上書きしない。
  const [ids] = useState(() => [...new Set(shop.design?.sections.flatMap((s) => s.productIds))]);
  const picked = useQuery(SearchService.method.batchGetProducts, { productIds: ids }, { enabled: ids.length > 0 });
  return (
    <>
      <Head title="お店のページ" />
      {ids.length === 0 ? <Editor products={[]} /> : <Loaded query={picked}>{(d) => <Editor products={d.products} />}</Loaded>}
    </>
  );
}

function Editor({ products }: { products: { productId: string; name: string; imageUrl: string }[] }) {
  const shop = useShop();
  const save = useMutation(SellerService.method.setShopDesign, { meta: { done: "お店のページを変えました" } });
  const [form, setForm] = useState(() => designForm(shop.design, products));
  const [dirty, setDirty] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [previewing, setPreviewing] = useState(false);
  const set = (part: Partial<DesignForm>) => { setForm((f) => ({ ...f, ...part })); setDirty(true); setProblem(undefined); };
  const setSection = (key: string, part: Partial<SectionRow>) => set({ sections: form.sections.map((s) => (s.key === key ? { ...s, ...part } : s)) });
  const locked = shop.status === ShopStatus.CLOSED || save.isPending;
  const submit = () => {
    const design = readDesign(form);
    if (typeof design === "string") return setProblem(design);
    setProblem(undefined);
    save.mutate({ shopId: shop.id, design }, { onSuccess: () => setDirty(false) });
  };
  return (
    <div className="split">
      <form className="form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Unsaved when={dirty} />
        <p className="sub">購入画面の、このお店のページに出ます。保存すると、すぐに変わります。店舗名と説明は「店舗の設定」で直します。</p>
        <fieldset className="panel" disabled={locked}>
          <legend>ロゴと写真</legend>
          <div className="stack">
            <UrlField label="ロゴ" hint="任意。正方形の画像のURL" value={form.logoUrl} onChange={(logoUrl) => set({ logoUrl })} />
            <UrlField label="メインの写真" hint="任意。横長の写真のURL" value={form.coverImageUrl} onChange={(coverImageUrl) => set({ coverImageUrl })} />
            <Field label="店舗名に添える言葉" hint="任意。60文字まで">{(p) => <input {...p} maxLength={60} placeholder="例: 毎日の食卓に、手ざわりを" value={form.tagline} onChange={(e) => set({ tagline: e.target.value })} />}</Field>
          </div>
        </fieldset>
        <fieldset className="panel" disabled={locked}>
          <legend>見た目</legend>
          <div className="stack">
            <Colors value={form.color} onChange={(color) => set({ color })} />
            <Choices legend="先頭の形" name="layout" list={layouts} value={form.coverLayout} onChange={(coverLayout) => set({ coverLayout })} />
            {form.coverLayout === CoverLayout.CENTER && form.coverImageUrl && <p className="sub">この形では、メインの写真は店舗の一覧だけに出ます。</p>}
            <Choices legend="店舗名と見出しの書体" name="font" list={fonts} value={form.headingFont} onChange={(headingFont) => set({ headingFont })} />
            <Choices legend="商品の並べ方" name="products" list={productLayouts} value={form.productLayout} onChange={(productLayout) => set({ productLayout })} />
          </div>
        </fieldset>
        <fieldset className="panel" disabled={locked}>
          <legend>お知らせ</legend>
          <Field label="先頭のすぐ下に出す文" hint="任意。200文字まで">{(p) => <textarea {...p} maxLength={200} placeholder="例: 年始は5日から順に発送します。" value={form.announcement} onChange={(e) => set({ announcement: e.target.value })} />}</Field>
        </fieldset>
        {form.sections.map((s, n) => (
          <fieldset className="panel" disabled={locked} key={s.key}>
            <legend>段{n + 1}</legend>
            <div className="stack">
              <Field label="見出し" hint="任意。60文字まで">{(p) => <input {...p} maxLength={60} value={s.heading} onChange={(e) => setSection(s.key, { heading: e.target.value })} />}</Field>
              <Field label="文" hint="任意。1000文字まで">{(p) => <textarea {...p} maxLength={1000} value={s.text} onChange={(e) => setSection(s.key, { text: e.target.value })} />}</Field>
              <UrlField label="写真" hint="任意。画像のURL" value={s.imageUrl} onChange={(imageUrl) => setSection(s.key, { imageUrl })} />
              <Products items={s.items} onChange={(items) => setSection(s.key, { items })} />
              <div className="actions">
                {n > 0 && <button type="button" className="button quiet small" onClick={() => set({ sections: moveUp(form.sections, n) })}>この段を上へ</button>}
                <button type="button" className="button quiet small" onClick={() => set({ sections: form.sections.filter((x) => x.key !== s.key) })}>この段を外す</button>
              </div>
            </div>
          </fieldset>
        ))}
        {form.sections.length < maxSections && (
          <section className="panel stack">
            <h2>読み物とおすすめ</h2>
            <p className="sub">店主のおすすめや、作り手の紹介、お手入れの方法などを、商品の一覧の上に出せます。</p>
            <div><button type="button" className="button quiet" disabled={locked} onClick={() => set({ sections: [...form.sections, newSection()] })}>段を足す</button></div>
          </section>
        )}
        <div className="savebar">
          <button className="button" disabled={locked}>保存する</button>
          <button type="button" className="button quiet preview-toggle" aria-expanded={previewing} aria-controls="preview" onClick={() => setPreviewing(!previewing)}>{previewing ? "見本を閉じる" : "見本を見る"}</button>
          {problem && <span className="error" role="alert">{problem}</span>}
          <Problem error={save.error} />
        </div>
      </form>
      <Preview open={previewing} form={form} name={shop.profile?.name ?? ""} description={shop.profile?.description ?? ""} />
    </div>
  );
}

function UrlField({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (url: string) => void }) {
  return (
    <div className="photo-input">
      <ProductImage src={shownUrl(value)} name="" />
      <Field label={label} hint={hint}>{(p) => <input {...p} type="url" pattern="https://.*" title="https:// で始まるURL" maxLength={2000} placeholder="https://" value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
    </div>
  );
}

function Choices<T extends number>({ legend, name, list, value, onChange }: { legend: string; name: string; list: { value: T; text: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <fieldset className="choices">
      <legend>{legend}</legend>
      {list.map((o) => <label key={o.value} className="check"><input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />{o.text}</label>)}
    </fieldset>
  );
}

function Colors({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const other = value !== "" && !colors.some((c) => c.value === value);
  return (
    <fieldset className="choices colors">
      <legend>お店の色</legend>
      <label className="check"><input type="radio" name="color" checked={!value} onChange={() => onChange("")} />色を付けない</label>
      {colors.map((c) => <label key={c.value} className="check"><input type="radio" name="color" checked={value === c.value} onChange={() => onChange(c.value)} /><i style={{ background: c.value }} />{c.name}</label>)}
      <label className="check"><input type="radio" name="color" checked={other} onChange={() => onChange("#808080")} />ほかの色</label>
      {other && <input type="color" aria-label="ほかの色を選ぶ" value={value} onChange={(e) => onChange(e.target.value)} />}
      <p className="sub">文字は、読みやすいように白か黒に自動で変わります。</p>
    </fieldset>
  );
}

/** 段に入れる商品を、この店舗の販売中の商品から選ぶ。 */
function Products({ items, onChange }: { items: ItemRow[]; onChange: (items: ItemRow[]) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="stack">
      {items.length > 0 && (
        <ul className="picks" aria-label="この段の商品">
          {items.map((i, at) => (
            <li key={i.productId}>
              <span className="with-image"><ProductImage src={i.imageUrl || undefined} name={i.name} /><span><b>{i.name}</b>{!i.visible && <span className="error block">いまはお客さまに見えません</span>}</span></span>
              <span className="actions">
                {at > 0 && <button type="button" className="button quiet small" aria-label={`${i.name}を上へ`} onClick={() => onChange(moveUp(items, at))}>上へ</button>}
                <button type="button" className="button quiet small" aria-label={`${i.name}を外す`} onClick={() => onChange(items.filter((x) => x.productId !== i.productId))}>外す</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {items.length < maxProducts && (open
        ? <Picker used={new Set(items.map((i) => i.productId))} onPick={(i) => onChange([...items, i])} onClose={() => setOpen(false)} />
        : <div><button type="button" className="button quiet small" onClick={() => setOpen(true)}>商品を足す</button></div>)}
    </div>
  );
}

function Picker({ used, onPick, onClose }: { used: Set<string>; onPick: (item: ItemRow) => void; onClose: () => void }) {
  const shop = useShop();
  const [word, setWord] = useState("");
  const [query, setQuery] = useState("");
  const found = useQuery(SearchService.method.searchProducts, { shopId: shop.id, query, pageSize: 12 });
  const search = () => setQuery(word.trim());
  return (
    <div className="stack picker">
      <div className="inline-form">
        <Field label="販売中の商品から探す">
          {(p) => <input {...p} type="search" maxLength={100} value={word} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); search(); } }} />}
        </Field>
        <button type="button" className="button quiet" onClick={search}>探す</button>
      </div>
      <Loaded query={found}>
        {(d) => d.products.length === 0 ? <p className="sub">販売中の商品が見つかりません。</p> : (
          <ul className="picks">
            {d.products.map((p) => (
              <li key={p.productId}>
                <span className="with-image"><ProductImage src={p.imageUrl || undefined} name={p.name} /><span><b>{p.name}</b><span className="sub block">{yen(p.minPriceYen)}{p.minPriceYen !== p.maxPriceYen && "から"}</span></span></span>
                <button type="button" className="button quiet small" disabled={used.has(p.productId)} aria-label={`${p.name}を足す`} onClick={() => onPick({ productId: p.productId, name: p.name, imageUrl: p.imageUrl, visible: true })}>{used.has(p.productId) ? "入っています" : "足す"}</button>
              </li>
            ))}
          </ul>
        )}
      </Loaded>
      <div><button type="button" className="button quiet small" onClick={onClose}>閉じる</button></div>
    </div>
  );
}

const layoutNames = { [CoverLayout.UNSPECIFIED]: "side", [CoverLayout.SIDE]: "side", [CoverLayout.WIDE]: "wide", [CoverLayout.CENTER]: "center" };

/** スマートフォンでの見え方の見本。幅の狭い画面では、open のときだけ画面の上に留めて、直しながら見られるようにする。購入画面の components/shop-page.tsx に似せる。 */
function Preview({ open, form: f, name, description }: { open: boolean; form: DesignForm; name: string; description: string }) {
  const cover = f.coverLayout === CoverLayout.CENTER ? undefined : shownUrl(f.coverImageUrl);
  const style = (f.color ? { "--shop": f.color, "--on-shop": onColor(f.color) } : {}) as CSSProperties;
  return (
    <aside className="preview" id="preview" data-open={open || undefined} aria-label="見え方の見本">
      <p className="sub">スマートフォンでの見え方の見本</p>
      <div data-font={f.headingFont === HeadingFont.MINCHO ? "mincho" : undefined} style={style}>
        <div className="preview-cover" data-layout={layoutNames[f.coverLayout]} data-photo={cover ? true : undefined}>
          {cover && <img src={cover} alt="" />}
          <div>
            {shownUrl(f.logoUrl) && <img className="preview-logo" src={shownUrl(f.logoUrl)} alt="" />}
            <strong>{name}</strong>
            {f.tagline && <b>{f.tagline}</b>}
            <p>{description}</p>
          </div>
        </div>
        {f.announcement.trim() && <p className="preview-news"><b>お知らせ</b><span>{f.announcement}</span></p>}
        {f.sections.map((s) => (
          <div className="preview-story" key={s.key}>
            {shownUrl(s.imageUrl) && <img src={shownUrl(s.imageUrl)} alt="" />}
            {s.heading && <strong>{s.heading}</strong>}
            {s.text && <p>{s.text}</p>}
            {s.items.some((i) => i.visible) && <div className="preview-items">{s.items.filter((i) => i.visible).map((i) => <span key={i.productId}><ProductImage src={i.imageUrl || undefined} name={i.name} />{i.name}</span>)}</div>}
          </div>
        ))}
        <p className="preview-rest">この下に、すべての商品が{f.productLayout === ProductLayout.LARGE ? "1列で大きく" : "2列で"}並びます</p>
      </div>
    </aside>
  );
}
