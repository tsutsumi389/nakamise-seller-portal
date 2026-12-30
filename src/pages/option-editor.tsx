import { type ChoiceRow, newChoice, type OptionRow, optionTemplates } from "../product-input.ts";
import { Field } from "../shared/ui.tsx";

type Props = { options: OptionRow[]; errors: Record<string, string>; pending: boolean; onChange: (options: OptionRow[]) => void };

/** のし、包装、名入れなど、注文のときにお客さまが選ぶか入力すること。 */
export function OptionEditor({ options, errors, pending, onChange }: Props) {
  const set = (key: string, change: Partial<OptionRow>) => onChange(options.map((o) => (o.key === key ? { ...o, ...change } : o)));
  const setChoice = (o: OptionRow, key: string, change: Partial<ChoiceRow>) => set(o.key, { choices: o.choices.map((c) => (c.key === key ? { ...c, ...change } : c)) });
  return (
    <fieldset className="panel" disabled={pending}>
      <legend>贈り物や名入れ</legend>
      <div className="options">
        <p className="sub">のし、包装、名入れなど、注文のときにお客さまに選んでもらうことです。なければ空で構いません。追加の料金は1点ごとに加わり、食品でも消費税は10%です。</p>
        {options.map((o) => (
          <div className="option" key={o.key}>
            <header>
              <Field label="名前" error={errors[`option-${o.key}`]}>{(f) => <input {...f} maxLength={50} value={o.name} onChange={(e) => set(o.key, { name: e.target.value })} />}</Field>
              <label className="check"><input type="checkbox" checked={o.required} onChange={(e) => set(o.key, { required: e.target.checked })} />必須</label>
              <button type="button" className="button quiet small" aria-label={`${o.name || "この項目"}を外す`} onClick={() => onChange(options.filter((v) => v.key !== o.key))}>外す</button>
            </header>
            {o.text ? (
              <div className="fields">
                <Field label="入力できる文字数" error={errors[`length-${o.key}`]}>{(f) => <input {...f} inputMode="numeric" value={o.maxLength} onChange={(e) => set(o.key, { maxLength: e.target.value })} />}</Field>
                <Field label="追加の料金（税込、円）" hint="空なら無料" error={errors[`extra-${o.key}`]}>{(f) => <input {...f} inputMode="numeric" value={o.extra} onChange={(e) => set(o.key, { extra: e.target.value })} />}</Field>
              </div>
            ) : (
              <>
                {o.choices.map((c) => (
                  <div className="choice" key={c.key}>
                    <Field label="選べるもの" error={errors[`choice-${c.key}`]}>{(f) => <input {...f} maxLength={50} value={c.name} onChange={(e) => setChoice(o, c.key, { name: e.target.value })} />}</Field>
                    <Field label="追加料金" error={errors[`extra-${c.key}`]}>{(f) => <input {...f} inputMode="numeric" placeholder="無料" value={c.extra} onChange={(e) => setChoice(o, c.key, { extra: e.target.value })} />}</Field>
                    {o.choices.length > 1 ? <button type="button" className="button quiet small" aria-label={`${c.name || "この行"}を外す`} onClick={() => set(o.key, { choices: o.choices.filter((v) => v.key !== c.key) })}>外す</button> : <span />}
                  </div>
                ))}
                {o.choices.length < 20 && <div><button type="button" className="button quiet small" onClick={() => set(o.key, { choices: [...o.choices, newChoice()] })}>選べるものを足す</button></div>}
              </>
            )}
            <Field label="お客さまへの案内" hint="任意">{(f) => <input {...f} maxLength={200} value={o.note} onChange={(e) => set(o.key, { note: e.target.value })} />}</Field>
          </div>
        ))}
        {options.length < 10 && (
          <div className="templates">
            <span className="sub">足すもの</span>
            {optionTemplates.map((t) => <button key={t.label} type="button" className="button quiet small" onClick={() => onChange([...options, t.make()])}>{t.label}</button>)}
          </div>
        )}
      </div>
    </fieldset>
  );
}
