import { Code, ConnectError } from "@connectrpc/connect";
import { createConnectTransport } from "@connectrpc/connect-web";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { sessionQuery } from "./session.ts";
import { notify } from "./toast.ts";

declare module "@tanstack/react-query" {
  interface Register {
    /** done は、成功したときに画面の隅に出す文。 */
    mutationMeta: { done?: string };
  }
}

/** トークンは画面のサーバーが付ける。 */
export const transport = createConnectTransport({ baseUrl: "/api", defaultTimeoutMs: 15_000 });

const isLoggedOut = (e: unknown) => e instanceof ConnectError && e.code === Code.Unauthenticated;

// ログインが切れていたら、どの画面からでもログインの案内に切り替える。
const onError = (e: unknown) => {
  if (isLoggedOut(e)) queryClient.setQueryData(sessionQuery.queryKey, null);
};

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  // 変更すると他の一覧や件数も変わるので、開いている画面の分をすべて取り直す。
  mutationCache: new MutationCache({ onError, onSuccess: (_data, _variables, _context, mutation) => {
    if (mutation.meta?.done) notify(mutation.meta.done);
    return queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "fresh-session" });
  } }),
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: (count, e) => count < 2 && (!(e instanceof ConnectError) || e.code === Code.Unavailable || e.code === Code.DeadlineExceeded),
    },
  },
});
