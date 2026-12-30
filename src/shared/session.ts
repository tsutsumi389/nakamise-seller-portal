import { queryOptions, useQuery } from "@tanstack/react-query";

export type Viewer = { accountId: string; name: string; email: string; shopIds: string[]; roles: string[] };

const key = ["session"];

async function fetchViewer(fresh: boolean): Promise<Viewer | null> {
  const res = await fetch(fresh ? "/me?fresh=1" : "/me", { headers: { Accept: "application/json" } });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`ログインの状態を確かめられませんでした: ${res.status}`);
  return (await res.json()) as Viewer;
}

export const sessionQuery = queryOptions({ queryKey: key, queryFn: () => fetchViewer(false), staleTime: 60_000 });

/** ログインしている人。していなければ null。 */
export const useSession = () => useQuery(sessionQuery);

/** 店舗や役割が変わった直後に、権限を取り直すための設定。 */
export const freshSessionQuery = (reason: string) => queryOptions({ queryKey: ["fresh-session", reason], queryFn: () => fetchViewer(true), retry: false });

export function loginHref(options: { register?: boolean } = {}): string {
  const q = new URLSearchParams({ next: location.pathname + stripLoginError(location.search) });
  if (options.register) q.set("register", "1");
  return `/login?${q}`;
}

function stripLoginError(search: string): string {
  const q = new URLSearchParams(search);
  q.delete("login_error");
  return q.size > 0 ? `?${q}` : "";
}

/** everywhere なら、ほかの端末と画面のログインも終わらせる。 */
export async function logout({ everywhere = false } = {}) {
  const res = await fetch(everywhere ? "/logout?everywhere=1" : "/logout", { method: "POST" });
  if (res.status === 401) return location.reload(); // 先に切れていた。ログインの前の画面に戻す
  if (!res.ok) throw new Error("ログアウトできませんでした");
  const { url } = (await res.json()) as { url: string };
  location.assign(url);
}

/** ログインに失敗して戻ったときの説明。 */
export function loginErrorText(search: string): string | undefined {
  switch (new URLSearchParams(search).get("login_error")) {
    case null: return undefined;
    case "denied": return "このアカウントでは、この画面を使えません。";
    case "expired": return "ログインの途中で時間が切れました。もう一度ログインしてください。";
    default: return "いまはログインできません。少し待ってから、もう一度お試しください。";
  }
}
