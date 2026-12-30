# nakamise-seller-portal

出店者の画面です。出店を申し込み、商品と在庫を登録し、注文を受けて発送し、返品と問い合わせに対応し、売上と入金を確かめます。クーポン、レビューへの返事、売上とお客さまの分析もここで扱います。

ログインは [nakamise-identity](https://github.com/tsutsumi389/nakamise-identity) に任せます。画面を配る小さなサーバーがログインを保ち、APIの要求にトークンを付けて渡します。トークンはブラウザーに渡しません。

## 開発

[nakamise-platform](https://github.com/tsutsumi389/nakamise-platform) で `make up` を実行してから、次を実行します。

```sh
npm ci
npm run dev
```

http://127.0.0.1:5173 で開きます。先に http://127.0.0.1:13001 でログインしておくと、そのまま使えます。確認は `make check` です。

## 起動に必要な環境変数

| 名前 | 内容 |
|---|---|
| `PUBLIC_URL` | ブラウザーで開くURL。identity に登録したものと同じにする |
| `IDENTITY_URL` | identity の場所 |
| `API_URL` | API の入口 |
| `CLIENT_SECRET` | identity に登録した、この画面の秘密の値 |

ほかに `PORT`（既定は 8080）、`IMAGE_SOURCES`（画像を読み込んでよい場所。既定は `https:`）があります。

## 決まり

- 色、文字、余白は `src/shared/tokens.css` の変数で決めます。購入画面と同じ値です。
- `src/shared/` は nakamise-seller-portal と nakamise-admin で同じ中身にします。片方を直したら、もう片方にも写します。
- 書体は LINE Seed JP（SIL Open Font License 1.1）です。自分のサーバーから配ります。
- のし、包装、名入れなどは、商品の登録で、ひな型から足して直します。お客さまの答えは、注文の画面に1点ごとに分けて出します。
- 発送の期限は seller が計算し、order が注文に写します。この画面では計算しません。
- 送料は、運送会社の区切りに合わせた12の地域で入力し、都道府県ごとの額として保存します。

## まだないもの

- 商品の写真のアップロード。いまは、写真のURLを入れます。
- 店舗のスタッフの招待。いまは申し込んだ人だけが使えます。
