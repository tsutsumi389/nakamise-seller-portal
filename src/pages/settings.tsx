import { useMutation } from "@connectrpc/connect-query";
import { SellerService, ShopStatus } from "@nakamise/contracts/seller/v1/seller_service";
import { useState } from "react";
import { useShop } from "../app.tsx";
import { parseInteger, percent } from "../shared/format.ts";
import { Ask, Careful, Field, Head, Problem, text } from "../shared/ui.tsx";
import { ProfileForm } from "./profile-form.tsx";

export function SettingsPage() {
  const shop = useShop();
  const profile = useMutation(SellerService.method.updateShopProfile, { meta: { done: "店舗の情報を保存しました" } });
  const shipping = useMutation(SellerService.method.setShippingRule, { meta: { done: "送料を保存しました" } });
  const resume = useMutation(SellerService.method.resumeShop, { meta: { done: "営業を再開しました" } });
  const [problem, setProblem] = useState<string>();
  const [asking, setAsking] = useState<"suspend" | "close">();
  const closed = shop.status === ShopStatus.CLOSED;
  const saveShipping = (f: FormData) => {
    const flatFeeYen = parseInteger(text(f, "fee"));
    const freeThresholdYen = parseInteger(text(f, "free") || "0");
    if (flatFeeYen === undefined || freeThresholdYen === undefined) return setProblem("0以上の整数を入力してください");
    setProblem(undefined);
    shipping.mutate({ shopId: shop.id, shippingRule: { flatFeeYen, freeThresholdYen } });
  };
  return (
    <div className="stack">
      <Head title="店舗の設定" />
      <form className="form" onSubmit={(e) => { e.preventDefault(); saveShipping(new FormData(e.currentTarget)); }}>
        <fieldset className="panel" disabled={closed || shipping.isPending}>
          <legend>送料</legend>
          <div className="fields">
            <Field label="送料（税込、円）" hint="0なら送料無料">{(f) => <input {...f} name="fee" inputMode="numeric" defaultValue={String(shop.shippingRule?.flatFeeYen ?? 0n)} />}</Field>
            <Field label="送料無料になる額（税込、円）" hint="任意">{(f) => <input {...f} name="free" inputMode="numeric" defaultValue={shop.shippingRule?.freeThresholdYen ? String(shop.shippingRule.freeThresholdYen) : ""} />}</Field>
            <div className="actions wide">
              <button className="button">送料を保存する</button>
              {problem && <span className="error" role="alert">{problem}</span>}
              <Problem error={shipping.error} />
            </div>
          </div>
        </fieldset>
      </form>
      <ProfileForm profile={shop.profile} pending={closed || profile.isPending} error={profile.error} onSubmit={(p) => profile.mutate({ shopId: shop.id, profile: p })}>
        <button className="button" disabled={closed || profile.isPending}>店舗の情報を保存する</button>
      </ProfileForm>
      <section className="panel form">
        <h2>契約と営業</h2>
        <dl className="pairs"><div><dt>販売手数料</dt><dd>売上の{percent(shop.commissionRateBps)}</dd></div></dl>
        <Problem error={resume.error} />
        {shop.status === ShopStatus.SUSPENDED && <div className="actions"><button className="button" disabled={resume.isPending} onClick={() => resume.mutate({ shopId: shop.id })}>営業を再開する</button></div>}
      </section>
      {!closed && (
        <Careful items={[
          ...(shop.status === ShopStatus.ACTIVE ? [{ text: "商品をしばらく見えなくします。いつでも再開できます。", action: "営業を休止する", onClick: () => setAsking("suspend") }] : []),
          { text: "すべての商品の販売を終えます。元に戻せません。", action: "退店する", onClick: () => setAsking("close") },
        ]} />
      )}
      {asking === "suspend" && <Suspend onClose={() => setAsking(undefined)} />}
      {asking === "close" && <Close onClose={() => setAsking(undefined)} />}
    </div>
  );
}

function Suspend({ onClose }: { onClose: () => void }) {
  const shop = useShop();
  const suspend = useMutation(SellerService.method.suspendShop, { meta: { done: "営業を休止しました" } });
  return (
    <Ask title="営業を休止しますか？" action="休止する" pending={suspend.isPending} error={suspend.error} onClose={onClose}
      onSubmit={(f) => suspend.mutate({ shopId: shop.id, reason: text(f, "reason") }, { onSuccess: onClose })}>
      <p>お客さまの画面から商品が消えます。いつでも再開できます。受けた注文は、そのまま残ります。</p>
      <Field label="理由" hint="任意">{(p) => <input {...p} name="reason" maxLength={500} />}</Field>
    </Ask>
  );
}

function Close({ onClose }: { onClose: () => void }) {
  const shop = useShop();
  const close = useMutation(SellerService.method.closeShop);
  const [problem, setProblem] = useState<string>();
  return (
    <Ask title="退店しますか？" action="退店する" danger pending={close.isPending} error={close.error} onClose={onClose}
      onSubmit={(f) => text(f, "name") === shop.profile?.name ? close.mutate({ shopId: shop.id }, { onSuccess: onClose }) : setProblem("店舗名が違います")}>
      <p>すべての商品の販売を終えます。<b>元に戻せません。</b></p>
      <Field label={`確認のため、店舗名「${shop.profile?.name}」を入力してください`} error={problem}>{(p) => <input {...p} name="name" autoComplete="off" />}</Field>
    </Ask>
  );
}
