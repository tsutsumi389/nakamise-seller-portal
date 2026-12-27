import { useEffect } from "react";
import { useBlocker } from "react-router";
import { Ask } from "./ui.tsx";

/** 保存していない入力があるときに、画面を離れてよいかを確かめる。 */
export function Unsaved({ when }: { when: boolean }) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => when && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!when) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", stop);
    return () => removeEventListener("beforeunload", stop);
  }, [when]);
  if (blocker.state !== "blocked") return null;
  return (
    <Ask title="保存せずに移動しますか？" action="保存せずに移動する" danger pending={false} error={null} onClose={() => blocker.reset()} onSubmit={() => blocker.proceed()}>
      <p>いま入力した内容は消えます。</p>
    </Ask>
  );
}
