import { useInfiniteQuery, useMutation, useQuery } from "@connectrpc/connect-query";
import { Party, SupportService, type Thread, ThreadStatus } from "@nakamise/contracts/support/v1/support_service";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { dateLabel } from "./format.ts";
import { Empty, Field, Head, type Label, Loaded, More, Problem, State, text } from "./ui.tsx";

export const threadLabels: Record<ThreadStatus, Label> = {
  [ThreadStatus.UNSPECIFIED]: { text: "不明", tone: "off" },
  [ThreadStatus.OPEN]: { text: "やり取り中", tone: "off" },
  [ThreadStatus.ESCALATED]: { text: "運営に相談中", tone: "wait" },
  [ThreadStatus.RESOLVED]: { text: "運営が対応済み", tone: "good" },
};

const topic = (t: Thread) => t.productName || (t.orderNumber && `注文 ${t.orderNumber}`);

/** 状態の番号は、画面のURLの ?status= に入れる。 */
export function ThreadList({ title, shopId = "", filters, empty }: { title: string; shopId?: string; filters: { status: ThreadStatus; text: string }[]; empty: string }) {
  const [search] = useSearchParams();
  const status = (search.has("status") ? Number(search.get("status")) : (filters[0]?.status ?? 0)) as ThreadStatus;
  const threads = useInfiniteQuery(SupportService.method.listThreads, { shopId, status, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined, refetchInterval: 30_000,
  });
  return (
    <>
      <Head title={title} />
      <nav className="tabs" aria-label="状態で絞る">
        {filters.map((f) => <Link key={f.status} to={`?status=${f.status}`} aria-current={status === f.status ? "page" : undefined}>{f.text}</Link>)}
      </nav>
      <Loaded query={threads}>
        {(d) => {
          const list = d.pages.flatMap((p) => p.threads);
          if (list.length === 0) return <Empty title={empty} />;
          return (
            <>
              <table className="table">
                <thead><tr><th>件名</th>{!shopId && <th>店舗</th>}<th>商品か注文</th><th>最後の連絡</th><th>状態</th></tr></thead>
                <tbody>
                  {list.map((t) => (
                    <tr key={t.id}>
                      <td><Link className="row" to={t.id}>{t.subject}</Link>{t.unread && <span className="fresh">新着</span>}</td>
                      {!shopId && <td>{t.shopName}</td>}
                      <td>{topic(t)}</td>
                      <td>{dateLabel(t.lastMessageAt)}</td>
                      <td><State label={threadLabels[t.status]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <More query={threads} />
            </>
          );
        }}
      </Loaded>
    </>
  );
}

type ThreadProps = { id: string; me: Party; back: { to: string; text: string }; about: (t: Thread) => string; actions?: (t: Thread) => ReactNode };
/** やり取りの中身と返事。開くと、読んだことになる。 */
export function ThreadView({ id, me, back, about, actions }: ThreadProps) {
  const thread = useQuery(SupportService.method.getThread, { threadId: id }, { refetchInterval: 15_000 });
  const { mutate: markRead } = useMutation(SupportService.method.markThreadRead);
  const unread = thread.data?.thread?.unread;
  const last = thread.data?.messages.at(-1)?.id;
  useEffect(() => {
    if (unread) markRead({ threadId: id });
  }, [unread, last, id, markRead]);
  return (
    <Loaded query={thread}>
      {({ thread: t, messages }) => t && (
        <>
          <Head title={t.subject} back={back}><State label={threadLabels[t.status]} />{actions?.(t)}</Head>
          <div className="stack talk-page">
            <p className="sub">{me === Party.STAFF && `${t.shopName}　`}<Link to={about(t)}>{topic(t)}</Link></p>
            <ol className="talk">
              {messages.map((m) => (
                <li key={m.id} data-mine={m.sender === me || undefined} data-staff={m.sender === Party.STAFF || undefined}>
                  <p className="sub">{{ [Party.BUYER]: "お客さま", [Party.SHOP]: t.shopName, [Party.STAFF]: "仲見世の運営", [Party.UNSPECIFIED]: "" }[m.sender]}　{dateLabel(m.sentAt)}</p>
                  <p className="text">{m.body}</p>
                </li>
              ))}
            </ol>
            {/* 運営は、相談されている間だけ書ける。 */}
            {(me !== Party.STAFF || t.status === ThreadStatus.ESCALATED) && <Reply key={messages.length} id={id} />}
          </div>
        </>
      )}
    </Loaded>
  );
}

function Reply({ id }: { id: string }) {
  const send = useMutation(SupportService.method.sendMessage, { meta: { done: "送りました" } });
  const [key] = useState(() => crypto.randomUUID());
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); send.mutate({ threadId: id, body: text(new FormData(e.currentTarget), "body"), idempotencyKey: key }); }}>
      <Field label="返事を書く">{(p) => <textarea {...p} name="body" required maxLength={2000} />}</Field>
      <Problem error={send.error} />
      <div><button className="button" disabled={send.isPending || send.isSuccess}>送る</button></div>
    </form>
  );
}
