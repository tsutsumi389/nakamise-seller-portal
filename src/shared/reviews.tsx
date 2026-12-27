import { useInfiniteQuery } from "@connectrpc/connect-query";
import { type Review, SupportService } from "@nakamise/contracts/support/v1/support_service";
import type { ReactNode } from "react";
import { dateLabel } from "./format.ts";
import { Empty, Loaded, More, State } from "./ui.tsx";

export const Stars = ({ rating }: { rating: number }) => (
  <span role="img" aria-label={`5点中${rating}点`} className="stars">{"★".repeat(rating)}<span>{"★".repeat(5 - rating)}</span></span>
);

/** レビューの一覧。shopId が空なら、すべての店舗のもの。 */
export function ReviewList({ shopId = "", about, actions }: { shopId?: string; about: (r: Review) => ReactNode; actions: (r: Review) => ReactNode }) {
  const reviews = useInfiniteQuery(SupportService.method.listShopReviews, { shopId, pageToken: "" }, {
    pageParamKey: "pageToken", getNextPageParam: (last) => last.nextPageToken || undefined, refetchInterval: 30_000,
  });
  return (
    <Loaded query={reviews}>
      {(d) => {
        const list = d.pages.flatMap((p) => p.reviews);
        if (list.length === 0) return <Empty title="レビューはまだありません"><p>商品が届いた後に、お客さまが書けます。</p></Empty>;
        return (
          <div className="stack">
            {list.map((r) => (
              <section className="panel review" key={r.id}>
                <header className="head"><h2>{about(r)}</h2>{r.hidden && <State label={{ text: "運営が隠しました", tone: "off" }} />}</header>
                <p><Stars rating={r.rating} />　<span className="sub">{dateLabel(r.postedAt)}</span></p>
                {r.body && <p className="text">{r.body}</p>}
                {r.reply && <div className="notice"><b>店舗からの返事</b><p className="text">{r.reply}</p></div>}
                {!r.hidden && <div className="actions">{actions(r)}</div>}
              </section>
            ))}
            <More query={reviews} />
          </div>
        );
      }}
    </Loaded>
  );
}
