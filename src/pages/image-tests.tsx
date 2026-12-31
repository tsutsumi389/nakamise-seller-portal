import { useMutation, useQuery } from "@connectrpc/connect-query";
import { ExperimentService } from "@nakamise/contracts/analytics/v1/experiment_service";
import { CatalogService, type Product, ProductStatus } from "@nakamise/contracts/catalog/v1/catalog_service";
import { type ImageTest, ImageTestService, ImageTestState, ImageVariant } from "@nakamise/contracts/catalog/v1/image_test_service";
import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { useShop } from "../app.tsx";
import { betterImage, imageNames, imageRows, imageTestLabels, imageVerdict } from "../image-tests.ts";
import { queryClient } from "../shared/api.ts";
import { dateLabel, dayLabel } from "../shared/format.ts";
import { Ask, Careful, Empty, Field, Head, Loaded, Next, Problem, ProductImage, State, text } from "../shared/ui.tsx";
import { Unsaved } from "../shared/unsaved.tsx";

const lengths = [{ days: 7, text: "1週間" }, { days: 14, text: "2週間" }, { days: 28, text: "4週間" }, { days: 56, text: "8週間" }];

/** 商品の画面に出す、写真のテストの入口。 */
export function ImageTests({ product: p }: { product: Product }) {
  const tests = useQuery(ImageTestService.method.listImageTests, { shopId: p.shopId, productId: p.id });
  const list = tests.data?.tests ?? [];
  const open = list.find((t) => t.state !== ImageTestState.FINISHED);
  const past = list.filter((t) => t !== open);
  const startable = p.status === ProductStatus.PUBLISHED && !!p.content?.imageUrls[0];
  if (!tests.data || (!startable && list.length === 0)) return null;
  const base = `/shops/${p.shopId}/products/${p.id}/image-tests`;
  return (
    <section className="panel stack" aria-labelledby="image-tests">
      <div className="image-tests">
        <div>
          <h2 id="image-tests">1枚目の写真のA/Bテスト</h2>
          <p className="sub">{!open ? "別の写真と半分ずつのお客さまに見せて、どちらがよく開かれるかを比べます。"
            : open.state === ImageTestState.RUNNING ? `${dayLabel(open.endsAt)}まで、2枚の写真を比べています。1枚目の写真を変えるか、公開をやめると、テストも終わります。`
            : "期間が過ぎました。結果を見て、これから使う写真を選んでください。"}</p>
        </div>
        {open ? <Link className={open.state === ImageTestState.RUNNING ? "button quiet" : "button"} to={`${base}/${open.id}`}>{open.state === ImageTestState.RUNNING ? "途中の結果を見る" : "結果を見て選ぶ"}</Link>
          : startable && <Link className="button quiet" to={`${base}/new`}>別の写真を試す</Link>}
      </div>
      {past.length > 0 && (
        <details>
          <summary>これまでのテスト（{past.length}件）</summary>
          <ul className="past-tests">{past.map((t) => <li key={t.id}><Link to={`${base}/${t.id}`}>{dayLabel(t.startedAt)}から{dayLabel(t.finishedAt)}</Link><span className="sub">{outcome(t)}</span></li>)}</ul>
        </details>
      )}
    </section>
  );
}

const outcome = (t: ImageTest) => (t.adopted ? `${imageNames[t.adopted]}を選んだ` : "商品を変えたので、途中で終わった");

export function NewImageTestPage() {
  const shop = useShop();
  const { productId = "" } = useParams();
  const product = useQuery(CatalogService.method.getProduct, { shopId: shop.id, productId });
  return <Loaded query={product}>{(d) => d.product && <NewImageTest product={d.product} />}</Loaded>;
}

function NewImageTest({ product: p }: { product: Product }) {
  const navigate = useNavigate();
  const [key] = useState(() => crypto.randomUUID());
  const [first = "", ...others] = p.content?.imageUrls ?? [];
  const [chosen, setChosen] = useState(others[0] ?? "");
  const [url, setUrl] = useState("");
  const [dirty, setDirty] = useState(false);
  const start = useMutation(ImageTestService.method.startImageTest, { meta: { done: "写真のテストを始めました" } });
  const page = `/shops/${p.shopId}/products/${p.id}`;
  const head = <Head title="別の写真を試す" back={{ to: page, text: p.content?.name ?? "商品" }} />;
  // 送った入力が残っている間に移ると、保存していない入力とみなされて止まる。フォームを消してから移る。
  if (start.data?.test) return <Navigate replace to={`${page}/image-tests/${start.data.test.id}`} />;
  if (p.status !== ProductStatus.PUBLISHED || !first) return <>{head}<Empty title="公開中で、写真のある商品だけが試せます" /></>;
  const b = chosen || url.trim();
  return (
    <>
      {head}
      <form className="form" onChange={() => setDirty(true)} onSubmit={(e) => {
        e.preventDefault();
        start.mutate({ shopId: p.shopId, productId: p.id, imageUrl: b, days: Number(text(new FormData(e.currentTarget), "days")), idempotencyKey: key });
      }}>
        <Unsaved when={dirty} />
        <fieldset className="panel" disabled={start.isPending}>
          <legend>比べる写真</legend>
          <div className="stack">
            <Pair a={first} b={b.startsWith("https://") ? b : undefined} noteA="いまの1枚目" noteB="試す写真" />
            {others.length > 0 && <fieldset className="choices">
              <legend>試す写真を選ぶ</legend>
              <div className="photo-choices">
                {others.map((u, i) => (
                  <label key={u}><input type="radio" name="photo" checked={chosen === u} onChange={() => setChosen(u)} /><ProductImage src={u} name="" /><span>{i + 2}枚目</span></label>
                ))}
                <label><input type="radio" name="photo" checked={!chosen} onChange={() => setChosen("")} /><span>ほかの写真</span></label>
              </div>
            </fieldset>}
            {!chosen && <Field label="写真のURL" hint="https:// で始まるもの">{(f) => <input {...f} type="url" required pattern="https://.*" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />}</Field>}
            <p className="sub">背景や角度など、変えるところを1つにすると、何が効いたかが分かります。同じ商品の写真だけを使ってください。</p>
          </div>
        </fieldset>
        <fieldset className="panel" disabled={start.isPending}>
          <legend>期間</legend>
          <div className="stack">
            <div className="fields"><Field label="続ける長さ">{(f) => <select {...f} name="days" defaultValue={14}>{lengths.map((l) => <option key={l.days} value={l.days}>{l.text}</option>)}</select>}</Field></div>
            <p className="sub">曜日で買い方が違うので、週の単位で続けます。始めた後に、期間と写真は変えられません。</p>
          </div>
        </fieldset>
        <div className="savebar">
          <button className="button" disabled={start.isPending}>テストを始める</button>
          <button type="button" className="button quiet" onClick={() => void navigate(page)}>やめる</button>
          <Problem error={start.error} />
        </div>
      </form>
    </>
  );
}

function Pair({ a, b, noteA, noteB }: { a: string; b: string | undefined; noteA: string; noteB: string }) {
  return (
    <div className="photo-pair">
      <figure><ProductImage src={a} name="" /><figcaption><b>A</b> {noteA}</figcaption></figure>
      <figure><ProductImage src={b} name="?" /><figcaption><b>B</b> {noteB}</figcaption></figure>
    </div>
  );
}

export function ImageTestPage() {
  const shop = useShop();
  const { productId = "", testId } = useParams();
  const tests = useQuery(ImageTestService.method.listImageTests, { shopId: shop.id, productId, pageSize: 100 });
  return (
    <Loaded query={tests}>
      {(d) => {
        const test = d.tests.find((t) => t.id === testId);
        return test ? <Detail test={test} /> : <Empty title="テストが見つかりません"><Link className="button" to={`/shops/${shop.id}/products/${productId}`}>商品の画面へ</Link></Empty>;
      }}
    </Loaded>
  );
}

function Detail({ test: t }: { test: ImageTest }) {
  const [asking, setAsking] = useState(false);
  // 始めた直後は、集計の準備ができるまで少し待つ。
  const result = useQuery(ExperimentService.method.getImageTestResult, { shopId: t.shopId, testId: t.id }, { refetchInterval: (q) => (q.state.data ? false : 2_000) });
  const finish = useMutation(ImageTestService.method.finishImageTest, { meta: { done: "これから使う写真を決めました" } });
  const running = t.state === ImageTestState.RUNNING;
  const finished = t.state === ImageTestState.FINISHED;
  const verdict = result.data && imageVerdict(result.data, finished);
  const better = result.data && betterImage(result.data.verdict);
  return (
    <>
      <Head title="1枚目の写真のA/Bテスト" back={{ to: `/shops/${t.shopId}/products/${t.productId}`, text: t.productName }}><State label={imageTestLabels[t.state]} /></Head>
      <div className="stack">
        {t.state === ImageTestState.AWAITING_DECISION && (
          <Next title="これから使う写真を選ぶ" actions={<button className="button" onClick={() => setAsking(true)}>選んで終える</button>}>
            <p className="sub">期間が過ぎました。選ぶまでは、全員にAを見せています。</p>
          </Next>
        )}
        {finished && <p className="notice">{dateLabel(t.finishedAt)}に終わりました。{t.adopted ? `${imageNames[t.adopted]}を選びました。` : "1枚目の写真か、公開の状態が変わったためです。写真は入れ替えていません。"}下の数字は、終わったときのものです。</p>}
        <section className="panel stack">
          <Pair a={t.imageUrlA} b={t.imageUrlB} noteA="はじめの写真" noteB={running ? "試している写真" : "試した写真"} />
          <p className="sub">{dateLabel(t.startedAt)}から{dateLabel(t.finishedAt && t.finishedAt.seconds < (t.endsAt?.seconds ?? 0n) ? t.finishedAt : t.endsAt)}まで、半分ずつのお客さまに見せ{running ? "ます" : "ました"}。</p>
        </section>
        <section className="panel stack">
          {result.data && verdict ? (
            <>
              <div className={verdict.warn ? "notice warn" : undefined}><h2>{verdict.title}</h2><p className={verdict.warn ? undefined : "sub"}>{verdict.text}</p></div>
              <table className="table">
                <thead><tr><th /><th className="num">A</th><th className="num">B</th><th className="num">Aに対するBの差</th></tr></thead>
                <tbody>
                  {imageRows(result.data).map((r) => (
                    <tr key={r.label}>
                      <td>{r.label}</td>
                      <td className="num" data-label="A">{r.a}</td>
                      <td className="num" data-label="B">{r.b}</td>
                      <td className="num" data-label={r.difference && "差"}>{r.difference && <>{r.difference.sure ? <b>{r.difference.value}</b> : r.difference.value}<span className="sub block">{r.difference.range}</span></>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="sub">差の下の範囲は、本当の差が入っていると考えられる幅です（95%信頼区間）。0をまたぐときは、偶然かもしれません。人数はブラウザーの数で、前にこの商品を開いたことのある人は入れません。取り消した注文は除き、返品は引いていません。</p>
            </>
          ) : <p className="sub" role="status">集計を準備しています</p>}
        </section>
        {running && <Careful items={[{ text: "期間の途中で終えます。判定は出ません。", action: "途中で終える", onClick: () => setAsking(true) }]} />}
      </div>
      {asking && (
        <Ask title="これから使う写真を選ぶ" action="決めて終える" danger={running} pending={finish.isPending} error={finish.error} onClose={() => { finish.reset(); setAsking(false); }}
          onSubmit={(f) => finish.mutate({ shopId: t.shopId, testId: t.id, adopt: Number(text(f, "adopt")) as ImageVariant }, {
            onSuccess: () => {
              // 商品の画面が、入れ替える前の写真で編集を始めないようにする。
              queryClient.removeQueries({ type: "inactive" });
              setAsking(false);
            },
          })}>
          <fieldset className="choices">
            <legend>全員に見せる写真</legend>
            <div className="photo-choices">
              {[{ v: ImageVariant.A, url: t.imageUrlA }, { v: ImageVariant.B, url: t.imageUrlB }].map(({ v, url }) => (
                <label key={v}><input type="radio" name="adopt" value={v} required defaultChecked={v === better} /><ProductImage src={url} name="" /><span>{imageNames[v]}{v === better && <b className="block">よく開かれた</b>}</span></label>
              ))}
            </div>
          </fieldset>
          <p className="sub">Bを選ぶと、Bが1枚目に、いまの1枚目は2枚目になります。同じテストは再開できません。</p>
        </Ask>
      )}
    </>
  );
}
