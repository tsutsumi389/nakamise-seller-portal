import { type ReactNode, useEffect, useId, useRef } from "react";
import { Link } from "react-router";
import { messageOf } from "./errors.ts";
import { loginErrorText, loginHref, logout } from "./session.ts";
import { useToasts } from "./toast.ts";

const line = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const paths = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  returns: "M8 4L4 8l4 4M4 8h10a6 6 0 0 1 0 12H8",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  products: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  stock: "M3 20V9l9-5 9 5v11M7 20v-8h10v8M7 16h10",
  shop: "M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z",
  layout: "M3 4h18v16H3zM3 10h18M10 10v10",
  category: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  money: "M3 6h18v12H3zM3 10h18M7 15h4",
  ledger: "M5 3h14v18H5zM9 3v18M12 8h4M12 12h4",
  chat: "M4 4h16v12H10l-5 4v-4H4zM8 9h8M8 12h5",
  star: "M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2-5.6-3-5.6 3 1.2-6.2L3 9.5l6.3-.8z",
  ticket: "M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 6v12",
  chart: "M4 20h16M7 16v-5M12 16V5M17 16v-8",
  flag: "M5 21V4h13l-3 4 3 4H5",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M6 6l12 12M18 6L6 18",
  arrow: "M9 5l7 7-7 7",
  check: "M5 12.5l4.5 4.5L19 7.5",
  people: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7M18 14.5a7 7 0 0 1 4 6.5",
};
export type IconName = keyof typeof paths;
export const Icon = ({ name }: { name: IconName }) => <svg {...line}><path d={paths[name]} /></svg>;

export const Lantern = () => (
  <svg width="22" height="27" viewBox="0 0 26 32" aria-hidden="true">
    <path d="M8 0h10v5H8zM8 27h10v5H8z" fill="currentColor" />
    <rect y="4" width="26" height="24" rx="10" fill="#d92f1a" />
    <path d="M1 12h24M1 20h24" stroke="#fff" strokeWidth="2" />
  </svg>
);

export type Tone = "good" | "wait" | "bad" | "off";
export type Label = { text: string; tone: Tone };
export const State = ({ label }: { label: Label }) => <span className="state" data-tone={label.tone}>{label.text}</span>;

/** 操作が終わったことの知らせ。 */
export function Toasts() {
  return <div className="toasts" role="status">{useToasts().map((t) => <p key={t.id}><Icon name="check" />{t.text}</p>)}</div>;
}

/** 次にすること。画面の中で、いちばん先に見てほしい操作をここに1つだけ置く。 */
export function Next({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <section className="next">
      <div>
        <p className="next-label">次にすること</p>
        <h2>{title}</h2>
        {children}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </section>
  );
}

/** 状態の進み具合。at は、いまの段階の番号。 */
export function Progress({ label, steps, at }: { label: string; steps: string[]; at: number }) {
  return (
    <ol className="progress" aria-label={label} style={{ gridTemplateColumns: `repeat(${steps.length}, 1fr)` }}>
      {steps.map((s, i) => <li key={s} data-done={i <= at || undefined} aria-current={i === at ? "step" : undefined}>{s}</li>)}
    </ol>
  );
}

/** 元に戻しにくい操作。ふだんの操作と間違えないよう、画面のいちばん下に分けて置く。 */
export function Careful({ items }: { items: { text: string; action: string; disabled?: boolean; onClick: () => void }[] }) {
  if (items.length === 0) return null;
  return (
    <section className="careful" aria-label="注意が要る操作">
      {items.map((i) => (
        <div key={i.action}><p>{i.text}</p><button type="button" className="button danger small" disabled={i.disabled} onClick={i.onClick}>{i.action}</button></div>
      ))}
    </section>
  );
}

type HeadProps = { title: ReactNode; back?: { to: string; text: string }; children?: ReactNode };
export function Head({ title, back, children }: HeadProps) {
  return (
    <>
      {back && <Link className="back" to={back.to}>← {back.text}</Link>}
      <header className="head">
        <h1>{title}</h1>
        {children && <div className="actions">{children}</div>}
      </header>
    </>
  );
}

/** 紙や PDF に残すためのボタン。 */
export const PrintButton = () => <button className="button quiet" onClick={() => window.print()}>印刷する</button>;

/** 並べて見せる数字。 */
export const Figures = ({ items }: { items: { label: string; value: string; note?: string }[] }) => (
  <dl className="figures">
    {items.map((i) => <div key={i.label}><dt>{i.label}</dt><dd><strong>{i.value}</strong>{i.note && <span className="sub">{i.note}</span>}</dd></div>)}
  </dl>
);

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h2>{title}</h2>{children}</div>;

export const Problem = ({ error }: { error: unknown }) => (error ? <p className="error" role="alert">{messageOf(error)}</p> : null);

type Loadable<T> = { data: T | undefined; error: unknown; refetch: () => unknown };
/** 読み込み中、失敗、表示を切り替える。 */
export function Loaded<T>({ query, children }: { query: Loadable<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) {
    return (
      <Empty title="表示できませんでした">
        <p>{messageOf(query.error)}</p>
        <button className="button quiet" onClick={() => void query.refetch()}>もう一度読み込む</button>
      </Empty>
    );
  }
  return <p className="sub" role="status">読み込んでいます</p>;
}

export function More({ query }: { query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown } }) {
  if (!query.hasNextPage) return null;
  return <div className="more"><button className="button quiet" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>続きを表示</button></div>;
}

type FieldProps = { label: string; hint?: string; wide?: boolean; error?: string | undefined; children: (props: { id: string; "aria-describedby": string | undefined; "aria-invalid": boolean | undefined }) => ReactNode };
export function Field({ label, hint, wide, error, children }: FieldProps) {
  const id = useId();
  return (
    <div className={wide ? "field wide" : "field"}>
      <label htmlFor={id}>{label}{hint && <small>{hint}</small>}</label>
      {children({ id, "aria-describedby": error ? `${id}-error` : undefined, "aria-invalid": error ? true : undefined })}
      {error && <p className="error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export function ProductImage({ src, name }: { src: string | undefined; name: string }) {
  return src ? <img className="image" src={src} alt="" loading="lazy" /> : <span className="image blank" aria-hidden="true">{[...name][0]}</span>;
}

type AskProps = { title: string; action: string; danger?: boolean; pending: boolean; error: unknown; onClose: () => void; onSubmit: (form: FormData) => void; children?: ReactNode };
/** 操作の前に、内容の確認や入力を求める。 */
export function Ask({ title, action, danger, pending, error, onClose, onSubmit, children }: AskProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)); }}>
        <h2 id={id}>{title}</h2>
        {children}
        <Problem error={error} />
        <div className="actions">
          <button type="button" className="button quiet" onClick={onClose}>やめる</button>
          <button className={danger ? "button danger" : "button"} disabled={pending}>{action}</button>
        </div>
      </form>
    </dialog>
  );
}

export const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

export function Account({ name, email }: { name: string; email: string }) {
  return (
    <div className="who">
      <span><b>{name}</b><br /><span className="sub">{email}</span></span>
      <button className="button quiet small" onClick={() => void logout()}>ログアウト</button>
      <button className="button quiet small" onClick={() => void logout({ everywhere: true })}>すべての端末からログアウト</button>
    </div>
  );
}

/** ログインの前の画面。 */
export function Gate({ title, children, register }: { title: string; children: ReactNode; register?: string }) {
  const problem = loginErrorText(location.search);
  return (
    <main className="gate">
      <div>
        <span className="logo"><Lantern />nakamise</span>
        <h1>{title}</h1>
        {problem ? <p className="notice warn" role="alert">{problem}</p> : <p className="sub">{children}</p>}
        <div className="actions">
          <a className="button" href={loginHref()}>ログイン</a>
          {register && <a className="button quiet" href={loginHref({ register: true })}>{register}</a>}
        </div>
      </div>
    </main>
  );
}
