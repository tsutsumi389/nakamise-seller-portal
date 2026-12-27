import { useSyncExternalStore } from "react";

export type Toast = { id: number; text: string };

let toasts: Toast[] = [];
let last = 0;
const listeners = new Set<() => void>();
const set = (next: Toast[]) => { toasts = next; listeners.forEach((f) => f()); };

/** 操作が終わったことを、画面の隅に数秒だけ出す。 */
export function notify(text: string) {
  const id = ++last;
  set([...toasts.slice(-2), { id, text }]);
  setTimeout(() => set(toasts.filter((t) => t.id !== id)), 5_000);
}

export const useToasts = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => toasts);
