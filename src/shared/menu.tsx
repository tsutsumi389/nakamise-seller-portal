import { type ReactNode, useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { Icon, type IconName } from "./ui.tsx";

/** main は、スマートフォンで画面の下にいつも出す項目。 */
export type MenuItem = { to: string; text: string; icon: IconName; count?: number | undefined; max?: number; end?: boolean; main?: boolean };
export type MenuGroup = { title?: string; items: MenuItem[] };

const Count = ({ item: { count, max = 100 } }: { item: MenuItem }) =>
  count ? <span className="count" aria-label={`対応待ち ${count}件`}>{count >= max ? `${max}+` : count}</span> : null;

/** 横のメニュー。狭い画面では、よく使う項目を下に並べ、残りは「メニュー」で開く。 */
export function Side({ brand, groups, children, account }: { brand: ReactNode; groups: MenuGroup[]; children?: ReactNode; account: ReactNode }) {
  const { pathname } = useLocation();
  // 開いた画面を覚えておき、別の画面へ移ったら閉じる。
  const [openAt, setOpenAt] = useState<string>();
  const open = openAt === pathname;
  const close = () => setOpenAt(undefined);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpenAt(undefined); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const items = groups.flatMap((g) => g.items);
  const waiting = items.some((i) => !i.main && i.count);
  return (
    <>
      <div className="side" data-open={open || undefined}>
        {brand}
        {children}
        <nav id="menu" className="nav" aria-label="メニュー">
          {groups.map((g) => (
            <div key={g.title ?? ""}>
              {g.title && <p>{g.title}</p>}
              {g.items.map((i) => <NavLink key={i.to} to={i.to} end={!!i.end} onClick={close}><Icon name={i.icon} />{i.text}<Count item={i} /></NavLink>)}
            </div>
          ))}
        </nav>
        {account}
      </div>
      <nav className="tabbar" aria-label="よく使うメニュー">
        {items.filter((i) => i.main).map((i) => <NavLink key={i.to} to={i.to} end={!!i.end} onClick={close}><Icon name={i.icon} />{i.text}<Count item={i} /></NavLink>)}
        <button type="button" aria-expanded={open} aria-controls="menu" data-waiting={waiting || undefined} onClick={() => setOpenAt(open ? undefined : pathname)}>
          <Icon name={open ? "close" : "menu"} />{open ? "閉じる" : "メニュー"}
        </button>
      </nav>
    </>
  );
}
