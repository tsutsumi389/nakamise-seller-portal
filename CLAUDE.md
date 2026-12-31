# nakamise-seller-portal

@README.md

## 検査

```sh
make check  # npm ci、lint、型、テスト、ビルド、Go の検査
npm run lint && npm run typecheck && npm test  # 直している間の短い確認
```

- 画面の動きは `make check` では分かりません。見た目や操作を変えたら nakamise-platform の `make up` で開き、スマートフォンの幅とPCの幅の両方を見ます。

## コードの場所

- 店舗を選ぶ部分は `src/app.tsx`、画面は `src/pages/`。
- `src/shared/`: 2つの画面で共通の部品、APIの呼び出し、エラーの文、表示の整形。
- `src/labels.ts`: 状態の呼び名と色。`src/customers.ts`: お客さまの層の呼び名と計算。
- `src/image-tests.ts`: 写真のA/Bテストの結果の読み方。
- `src/design-input.ts`: 店舗のページの見た目の入力と、送る形の変換。
- `src/csv.ts`: CSVの読み書き。`src/csv-products.ts`、`csv-stock.ts`、`csv-orders.ts`: 表と、APIに送る形の変換。画面は `src/pages/csv.tsx`。
- `cmd/server/`: 画面を配るサーバー。中身は nakamise-service-kit の `web` パッケージ。

## 書き方

- APIは connect-query の `useQuery`、`useInfiniteQuery`、`useMutation` で呼びます。変更が成功すると、開いている画面は自動で取り直します（`src/shared/api.ts`）。
- エラーの文は `src/shared/errors.ts` の `messageOf` を通します。
- いま一番してほしい操作は、画面の上の `Next` に1つだけ置きます。取り返しのつかない操作は、一番下の `Careful` に置きます。
- 操作が済んだことは、`useMutation` の `meta.done` に書いた文で知らせます。
- 金額や数量は、API の型に合わせて `bigint` で扱います。
- 画面の文、コメント、コミットの文は日本語で書きます。

## 他のリポジトリと合わせる変更

- APIの型を新しくするときは、nakamise-contracts の main に入ったコミットIDで `npm install https://codeload.github.com/tsutsumi389/nakamise-contracts/tar.gz/<コミットID>` を実行します。
- 動きを変えたら、main に入った後のコミットIDを nakamise-platform の `compose.yaml` に書きます。書くまで `make up` には反映されません。
