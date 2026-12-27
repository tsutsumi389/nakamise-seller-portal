import type { ShopProfile } from "@nakamise/contracts/seller/v1/seller_service";
import type { ReactNode } from "react";
import { Field, Problem, text } from "../shared/ui.tsx";

export type ProfileInput = Pick<ShopProfile, "name" | "description" | "legalName" | "address" | "phone" | "email" | "invoiceRegistrationNumber">;

const read = (f: FormData): ProfileInput => ({
  name: text(f, "name"), description: text(f, "description"), legalName: text(f, "legalName"), address: text(f, "address"),
  phone: text(f, "phone").normalize("NFKC"), email: text(f, "email"), invoiceRegistrationNumber: text(f, "invoice").normalize("NFKC").toUpperCase(),
});

type Props = { profile: ProfileInput | undefined; email?: string; pending: boolean; error: unknown; onSubmit: (p: ProfileInput) => void; children: ReactNode };

/** 店舗の情報。出店の申込と、店舗の設定で使う。 */
export function ProfileForm({ profile: p, email, pending, error, onSubmit, children }: Props) {
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); onSubmit(read(new FormData(e.currentTarget))); }}>
      <fieldset className="panel" disabled={pending}>
        <legend>店舗</legend>
        <div className="fields">
          <Field label="店舗名" wide>{(f) => <input {...f} name="name" required maxLength={100} defaultValue={p?.name} />}</Field>
          <Field label="店舗の説明" hint="任意" wide>{(f) => <textarea {...f} name="description" maxLength={2000} defaultValue={p?.description} />}</Field>
        </div>
      </fieldset>
      <fieldset className="panel" disabled={pending}>
        <legend>販売業者</legend>
        <div className="fields">
          <p className="sub wide">法律で表示が必要な情報です。お客さまの画面に出ます。</p>
          <Field label="氏名または法人名" wide>{(f) => <input {...f} name="legalName" required maxLength={200} autoComplete="organization" defaultValue={p?.legalName} />}</Field>
          <Field label="住所" wide>{(f) => <input {...f} name="address" required maxLength={300} autoComplete="street-address" defaultValue={p?.address} />}</Field>
          <Field label="電話番号">{(f) => <input {...f} name="phone" type="tel" required autoComplete="tel" placeholder="03-1234-5678" defaultValue={p?.phone} />}</Field>
          <Field label="メールアドレス">{(f) => <input {...f} name="email" type="email" required autoComplete="email" defaultValue={p?.email ?? email} />}</Field>
          <Field label="インボイスの登録番号" hint="任意。T と13桁の数字" wide>{(f) => <input {...f} name="invoice" placeholder="T1234567890123" defaultValue={p?.invoiceRegistrationNumber} />}</Field>
        </div>
      </fieldset>
      <Problem error={error} />
      <div className="actions">{children}</div>
    </form>
  );
}
