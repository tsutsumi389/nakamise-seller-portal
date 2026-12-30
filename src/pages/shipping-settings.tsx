import { useMutation } from "@connectrpc/connect-query";
import { SellerService } from "@nakamise/contracts/seller/v1/seller_service";
import { useState } from "react";
import { useShop } from "../app.tsx";
import { parseInteger } from "../shared/format.ts";
import { Field, Problem, text } from "../shared/ui.tsx";
import { areaFee, areas, periodProblem, readFees, todayInJapan, weekdays } from "../shipping-input.ts";

/** 基本の送料と、地域ごとの送料。 */
export function FeeForm({ closed }: { closed: boolean }) {
  const shop = useShop();
  const save = useMutation(SellerService.method.setShippingRule, { meta: { done: "送料を保存しました" } });
  const [problem, setProblem] = useState<string>();
  const before = shop.shippingRule?.regionalFees ?? [];
  const submit = (f: FormData) => {
    const flatFeeYen = parseInteger(text(f, "fee"));
    const freeThresholdYen = parseInteger(text(f, "free") || "0");
    const regionalFees = readFees((a) => text(f, a.name), before);
    if (flatFeeYen === undefined || freeThresholdYen === undefined || !regionalFees) return setProblem("0以上の整数を入力してください");
    setProblem(undefined);
    save.mutate({ shopId: shop.id, shippingRule: { flatFeeYen, freeThresholdYen, regionalFees } });
  };
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}>
      <fieldset className="panel" disabled={closed || save.isPending}>
        <legend>送料</legend>
        <div className="fields">
          <Field label="基本の送料（税込、円）" hint="0なら送料無料">{(f) => <input {...f} name="fee" inputMode="numeric" defaultValue={String(shop.shippingRule?.flatFeeYen ?? 0n)} />}</Field>
          <Field label="送料無料になる額（税込、円）" hint="任意">{(f) => <input {...f} name="free" inputMode="numeric" defaultValue={shop.shippingRule?.freeThresholdYen ? String(shop.shippingRule.freeThresholdYen) : ""} />}</Field>
          <details className="wide areas" open={before.length > 0}>
            <summary>地域ごとに送料を変える</summary>
            <p className="sub">空にした地域は、基本の送料になります。送料無料になる額は、すべての地域で同じです。</p>
            <div className="fields">
              {areas.map((a) => {
                const fee = areaFee(before, a);
                return (
                  <Field key={a.name} label={a.name} hint={a.prefectures.length > 1 ? a.prefectures.map((p) => p.replace(/[都府県]$/, "")).join("、") : undefined}>
                    {(f) => <input {...f} name={a.name} inputMode="numeric" defaultValue={fee ?? ""} placeholder={fee === undefined ? "県ごとに違う額" : "基本の送料"} />}
                  </Field>
                );
              })}
            </div>
          </details>
          <div className="actions wide">
            <button className="button">送料を保存する</button>
            {problem && <span className="error" role="alert">{problem}</span>}
            <Problem error={save.error} />
          </div>
        </div>
      </fieldset>
    </form>
  );
}

/** 発送までの日数と休業日。お客さまには、ここから計算した発送の期限を見せる。 */
export function ScheduleForm({ closed }: { closed: boolean }) {
  const shop = useShop();
  const save = useMutation(SellerService.method.setShippingSchedule, { meta: { done: "発送の日数と休業日を保存しました" } });
  const s = shop.shippingSchedule;
  const [periods, setPeriods] = useState(() => (s?.closedPeriods ?? []).filter((p) => p.lastDate >= todayInJapan()).map(({ firstDate, lastDate }, id) => ({ id, firstDate, lastDate })));
  const [problem, setProblem] = useState<string>();
  const change = (id: number, value: { firstDate?: string; lastDate?: string }) => setPeriods((all) => all.map((p) => (p.id === id ? { ...p, ...value } : p)));
  const submit = (f: FormData) => {
    const days = parseInteger(text(f, "days") || "0");
    const wrong = days === undefined || days > 90n ? "日数は、1から90の整数で入力してください" : periodProblem(periods);
    setProblem(wrong);
    if (wrong) return;
    save.mutate({ shopId: shop.id, shippingSchedule: {
      leadDays: Number(days), closedWeekdays: f.getAll("weekday").map(Number), closedPeriods: periods.map(({ firstDate, lastDate }) => ({ firstDate, lastDate })),
    } });
  };
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}>
      <fieldset className="panel" disabled={closed || save.isPending}>
        <legend>発送の日数と休業日</legend>
        <div className="fields">
          <Field label="注文から何営業日以内に発送するか" hint="注文の翌日から数えます。空なら、日付を見せません">{(f) => <input {...f} name="days" inputMode="numeric" defaultValue={s?.leadDays ? String(s.leadDays) : ""} />}</Field>
          <fieldset className="wide choices">
            <legend>毎週の休業日</legend>
            {weekdays.map((w, i) => <label key={w} className="check"><input type="checkbox" name="weekday" value={i} defaultChecked={s?.closedWeekdays.includes(i)} />{w}</label>)}
          </fieldset>
          <fieldset className="wide periods">
            <legend>続けて休む期間</legend>
            {periods.map((p, i) => (
              <div key={p.id}>
                <input type="date" aria-label={`${i + 1}件目の、休む最初の日`} value={p.firstDate} onChange={(e) => change(p.id, { firstDate: e.target.value, ...(!p.lastDate && { lastDate: e.target.value }) })} />
                <span>から</span>
                <input type="date" aria-label={`${i + 1}件目の、休む最後の日`} value={p.lastDate} min={p.firstDate} onChange={(e) => change(p.id, { lastDate: e.target.value })} />
                <button type="button" className="button quiet small" aria-label={`${i + 1}件目の期間を消す`} onClick={() => setPeriods((all) => all.filter((x) => x.id !== p.id))}>消す</button>
              </div>
            ))}
            <button type="button" className="button quiet small" onClick={() => setPeriods((all) => [...all, { id: Math.max(-1, ...all.map((x) => x.id)) + 1, firstDate: "", lastDate: "" }])}>期間を加える</button>
          </fieldset>
          <div className="actions wide">
            <button className="button">日数と休業日を保存する</button>
            {problem && <span className="error" role="alert">{problem}</span>}
            <Problem error={save.error} />
          </div>
        </div>
      </fieldset>
    </form>
  );
}
