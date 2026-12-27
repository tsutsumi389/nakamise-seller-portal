import { useInfiniteQuery, useMutation } from "@connectrpc/connect-query";
import { type Coupon, PromotionService } from "@nakamise/contracts/promotion/v1/promotion_service";
import { useState } from "react";
import { type CouponValues, discountText, limitText, readCoupon } from "./coupon-input.ts";
import { count, dayLabel } from "./format.ts";
import { Ask, Empty, Field, Head, type Label, Loaded, More, Problem, State, text } from "./ui.tsx";

function couponLabel(c: Coupon, now: number): Label {
  const at = (t: { seconds: bigint } | undefined) => Number(t?.seconds ?? 0n) * 1000;
  if (c.stopped) return { text: "停止", tone: "off" };
  if (at(c.content?.endsAt) <= now) return { text: "期限切れ", tone: "off" };
  if (at(c.content?.startsAt) > now) return { text: "開始前", tone: "wait" };
  if (c.content && c.content.usageLimit > 0n && c.usedCount >= c.content.usageLimit) return { text: "配り終わり", tone: "off" };
  return { text: "使えます", tone: "good" };
}

/** クーポンの一覧と作成。shopId が空なら、モールのクーポン。 */
export function Coupons({ shopId, note, readOnly = false }: { shopId: string; note: string; readOnly?: boolean }) {
  const [creating, setCreating] = useState(false);
  const [target, setTarget] = useState<Coupon>();
  const [now] = useState(() => Date.now());
  const stop = useMutation(PromotionService.method.stopCoupon, { meta: { done: "クーポンを止めました" } });
  const coupons = useInfiniteQuery(PromotionService.method.listCoupons, { shopId, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined,
  });
  return (
    <div className="stack">
      <Head title="クーポン">{!creating && !readOnly && <button className="button" onClick={() => setCreating(true)}>クーポンを作る</button>}</Head>
      {creating && <CreateForm shopId={shopId} note={note} onClose={() => setCreating(false)} />}
      <Loaded query={coupons}>
        {(d) => {
          const list = d.pages.flatMap((p) => p.coupons);
          if (list.length === 0) return creating ? null : <Empty title="クーポンはまだありません"><p>{note}</p></Empty>;
          return (
            <div>
              <table className="table">
                <thead><tr><th>クーポン</th><th>値引き</th><th>期間</th><th className="num">使われた回数</th><th>状態</th><th><span className="hidden">操作</span></th></tr></thead>
                <tbody>
                  {list.map((c) => {
                    const label = couponLabel(c, now);
                    return c.content && (
                      <tr key={c.id}>
                        <td><b>{c.content.name}</b><br /><span className="sub">{c.content.code}</span></td>
                        <td>{discountText(c.content)}<br /><span className="sub">{limitText(c.content)}</span></td>
                        <td>{dayLabel(c.content.startsAt)}から<br />{dayLabel({ seconds: (c.content.endsAt?.seconds ?? 1n) - 1n })}まで</td>
                        <td className="num" data-label="使われた回数">{count(c.usedCount)}{c.content.usageLimit > 0n && <span className="sub"> / {count(c.content.usageLimit)}</span>}</td>
                        <td><State label={label} /></td>
                        <td>{!readOnly && ["good", "wait"].includes(label.tone) && <button className="button quiet small" onClick={() => setTarget(c)}>止める</button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <More query={coupons} />
            </div>
          );
        }}
      </Loaded>
      {target && (
        <Ask title={`「${target.content?.name}」を止めますか？`} action="止める" danger pending={stop.isPending} error={stop.error} onClose={() => { stop.reset(); setTarget(undefined); }}
          onSubmit={() => stop.mutate({ shopId, couponId: target.id }, { onSuccess: () => setTarget(undefined) })}>
          <p>これから先の注文では使えなくなります。元に戻せません。すでに成立した注文の値引きは変わりません。</p>
        </Ask>
      )}
    </div>
  );
}

const today = (days = 0) => new Date(Date.now() + 9 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);

function CreateForm({ shopId, note, onClose }: { shopId: string; note: string; onClose: () => void }) {
  const create = useMutation(PromotionService.method.createCoupon, { meta: { done: "クーポンを作りました" } });
  const [kind, setKind] = useState("amount");
  const [problem, setProblem] = useState<string>();
  const [dates] = useState(() => ({ from: today(), to: today(30) }));
  const submit = (f: FormData) => {
    const get = (name: keyof CouponValues) => text(f, name);
    const content = readCoupon({
      code: get("code"), name: get("name"), kind, value: get("value"), maxDiscount: get("maxDiscount"), minPurchase: get("minPurchase"),
      from: get("from"), to: get("to"), usageLimit: get("usageLimit"), perMember: get("perMember"), listed: f.has("listed"),
    });
    if (typeof content === "string") return setProblem(content);
    setProblem(undefined);
    create.mutate({ shopId, content }, { onSuccess: onClose });
  };
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}>
      <fieldset className="panel" disabled={create.isPending}>
        <legend>新しいクーポン</legend>
        <div className="fields">
          <p className="sub wide">{note}作った後は変えられません。止めて、作り直してください。</p>
          <Field label="名前" hint="お客さまに見えます">{(p) => <input {...p} name="name" required maxLength={50} autoFocus />}</Field>
          <Field label="コード" hint="4から20文字の英数字">{(p) => <input {...p} name="code" required minLength={4} maxLength={20} autoCapitalize="characters" autoComplete="off" />}</Field>
          <Field label="値引きの決め方">{(p) => <select {...p} value={kind} onChange={(e) => setKind(e.target.value)}><option value="amount">金額</option><option value="percent">割合</option></select>}</Field>
          <Field label={kind === "percent" ? "割合（%）" : "値引きの額（円）"}>{(p) => <input {...p} name="value" required inputMode="numeric" />}</Field>
          {kind === "percent" && <Field label="値引きの上限（円）" hint="空なら上限なし">{(p) => <input {...p} name="maxDiscount" inputMode="numeric" />}</Field>}
          <Field label="使える買い物の額（税込、円）" hint="送料を除く。この額以上">{(p) => <input {...p} name="minPurchase" inputMode="numeric" required />}</Field>
          <Field label="始まりの日">{(p) => <input {...p} name="from" type="date" required defaultValue={dates.from} />}</Field>
          <Field label="終わりの日" hint="この日まで使えます">{(p) => <input {...p} name="to" type="date" required defaultValue={dates.to} />}</Field>
          <Field label="全体で使える回数" hint="空なら限らない">{(p) => <input {...p} name="usageLimit" inputMode="numeric" />}</Field>
          <Field label="1人が使える回数">{(p) => <input {...p} name="perMember" inputMode="numeric" required defaultValue="1" />}</Field>
          <label className="check wide"><input type="checkbox" name="listed" defaultChecked />注文手続きの画面の一覧に載せる</label>
          <div className="wide">
            {problem && <p className="error" role="alert">{problem}</p>}
            <Problem error={create.error} />
          </div>
          <div className="actions wide">
            <button className="button">クーポンを作る</button>
            <button type="button" className="button quiet" onClick={onClose}>やめる</button>
          </div>
        </div>
      </fieldset>
    </form>
  );
}
