import { OptionKind, type ProductOption } from "@nakamise/contracts/catalog/v1/catalog_service";
import type { OrderLine } from "@nakamise/contracts/order/v1/order_service";
import { count, yen } from "./format.ts";

const extra = (n: bigint) => (n > 0n ? `（＋${yen(n)}）` : "");

/** 商品に付けた選択肢の一覧。 */
export function OptionList({ options }: { options: ProductOption[] }) {
  return (
    <dl className="pairs">
      {options.map((o) => (
        <div key={o.name}>
          <dt>{o.name}</dt>
          <dd>
            {o.kind === OptionKind.TEXT ? `${o.maxLength}文字まで入力${extra(o.extraYen)}` : o.choices.map((c) => c.name + extra(c.extraYen)).join("、")}
            <br /><span className="sub">{[o.required ? "必須" : "任意", o.note].filter(Boolean).join("・")}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** お客さまが選んだことを、同じ答えごとに示す。なければ何も出さない。 */
export function Customizations({ line: l }: { line: OrderLine }) {
  if (l.customizations.length === 0) return null;
  return (
    <div className="answers">
      {l.customizations.map((c, i) => (
        <dl key={i}>
          <div><dt>数量</dt><dd><b>{count(c.quantity)}点</b></dd></div>
          {c.answers.length === 0 && <div><dt>選択</dt><dd>なし</dd></div>}
          {c.answers.map((a) => <div key={a.option}><dt>{a.option}</dt><dd className="text">{a.value}</dd></div>)}
        </dl>
      ))}
      {l.optionsYen > 0n && <p className="sub">追加の料金 {yen(l.optionsYen)}</p>}
    </div>
  );
}
