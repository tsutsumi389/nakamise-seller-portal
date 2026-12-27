import { useMutation } from "@connectrpc/connect-query";
import { SellerService } from "@nakamise/contracts/seller/v1/seller_service";
import { useState } from "react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router";
import type { Context } from "../app.tsx";
import { logout } from "../shared/session.ts";
import { Head, Lantern } from "../shared/ui.tsx";
import { ProfileForm } from "./profile-form.tsx";

export function ApplyPage() {
  const { viewer, shops } = useOutletContext<Context>();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const apply = useMutation(SellerService.method.applyShop);
  // 送り直しても二重に申し込まないよう、画面を開いている間は同じ鍵を使う。
  const [key] = useState(() => crypto.randomUUID());
  const previous = shops.find((s) => s.id === search.get("from"));
  return (
    <main className="main apply">
      <p className="logo"><Lantern />nakamise</p>
      <Head title="出店を申し込む" back={shops.length > 0 ? { to: "/", text: "店舗へ戻る" } : undefined}>
        <span className="sub">{viewer.name}</span>
        <button className="button quiet small" onClick={() => void logout()}>ログアウト</button>
      </Head>
      <ProfileForm
        profile={previous?.profile} email={viewer.email} pending={apply.isPending} error={apply.error}
        onSubmit={(profile) => apply.mutate({ profile, idempotencyKey: key }, { onSuccess: (r) => void navigate(`/shops/${r.shop?.id}`) })}
      >
        <button className="button" disabled={apply.isPending}>申し込む</button>
        <span className="sub">運営の審査の後に、商品を登録できます。</span>
      </ProfileForm>
    </main>
  );
}
