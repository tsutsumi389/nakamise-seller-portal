import { Code, ConnectError } from "@connectrpc/connect";

// これらの説明は、利用者に見せるための文としてサービスが書いている。
const readable = new Set([Code.InvalidArgument, Code.FailedPrecondition, Code.AlreadyExists, Code.NotFound, Code.ResourceExhausted]);

/** 画面に出すエラーの文。 */
export function messageOf(e: unknown): string {
  if (e instanceof ConnectError) {
    if (readable.has(e.code)) return e.rawMessage;
    if (e.code === Code.PermissionDenied) return "この操作をする権限がありません。";
    if (e.code === Code.Unauthenticated) return "ログインが切れました。もう一度ログインしてください。";
  }
  return "うまくいきませんでした。少し待ってから、もう一度お試しください。";
}
