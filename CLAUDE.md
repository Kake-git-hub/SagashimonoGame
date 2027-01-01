# CLAUDE.md — あそびひろば 開発メモ

このリポジトリで作業する前に **`開発ルール.md` を必ず読む**（push のルール・ビルド確認・保存データの扱い）。

## 何のリポジトリか

子ども向けミニゲームを集めた PWA「あそびひろば」。GitHub Pages で公開（`https://kake-git-hub.github.io/SagashimonoGame/`）。

| ゲーム | 場所 | 概要 |
|---|---|---|
| さがしものゲーム | `src/games/sagashimono/` + `src/components/` + `src/services/` | 「ミッケ」風のもの探し。パズルエディタと GitHub へのアップロード機能あり。「✨ えを つくる」（`src/games/sagashimono/hunt/`）は、チケット 1 枚で AI が絵とお題 10 個を作る。サーバーは、きせかえゲーム（`Kake-git-hub/DressUpGame`）と同じ Firebase で、チケットも共通。詳細は `docs/さがしものをつくる計画.md` |
| ネジはずし | `src/games/neji/` | 3D 図形のネジをタップで外し、色ごとのボックスに集めるパズル。詳細は `docs/ネジはずし開発ガイド.md` |
| よけよけロード | `src/games/yoke/` | 上から流れてくるものをよける、終わりのない縦スクロール。⛺ きゅうけいを踏むとセーブ、ぶつかると最後に踏んだ休憩へ戻る。ステージのはじめに計算（筆算）を出し、流れてくる数字から答えを取ると星（`logic/math.ts`。おうちのひと設定の `yokeMath` で切れる）。星 10〜40 個をアイテムと交換（星は 0 に戻る。`logic/items.ts`）。左右に分けて 2 人で競争もできる（`logic/race.ts`、設計は `docs/superpowers/specs/2026-12-31-yoke-race-design.md`）。設計は `docs/superpowers/specs/2026-12-31-yoke-scroll-game-design.md` |
| ぐんぐん やまのぼり | `src/games/yama/` | 左右を交互に、タイミングよくタップして、スイングしながら山を登る。ぴったりほど大きく登り、外すと少しずり落ちる（⛺より下には落ちない）。山は 5 つで、頂上に旗を立てると次が開く。設計は `docs/superpowers/specs/2026-12-31-yama-climbing-game-design.md` |
| こびとげーむ | `src/games/kobito/` | 子どもが紙に描いた 6 人のこびとから選び、自動で右へ走りながらタップでジャンプ（空中でもう 1 回）して、ブルーベリー・ニンジン・ハートを集める横スクロール。失敗なし。取ったものは左の「はっぴょう」の窓に出る。コースは 3 つ。絵は写真から `scripts/kobito/cut.py` で切り抜いた `images/*.webp`。設計は `docs/superpowers/specs/2027-01-01-kobito-game-design.md` |
| マジックメイクミラー | `src/games/makeup/` + `public/makeup/` | インカメラの顔を指でなぞっておけしょうを塗り（ためす。顔認識（MediaPipe、478 点）の顔メッシュに貼るので、塗った所が顔に付いてくる）、塗る場所と向きを矢印で案内し（おしえて）、顔型から提案する（ていあん）。本来は単体アプリにしたいものの試作。詳細は `docs/お化粧アプリ開発ガイド.md` |

共通部分: `src/App.tsx`（プロフィール選択/ホーム/おうちのひと設定/各ゲームの薄いルーター）、`src/screens/HomeScreen.tsx`、`src/services/pwaUpdateService.ts`（PWA 自動更新）、`src/sw.ts`（Service Worker）。

プラットフォーム共通の機能（どのゲームからも使う）:

| 機能 | 場所 | 概要 |
|---|---|---|
| プロフィール（なんさい？） | `src/services/profileService.ts`, `src/screens/ProfileScreen.tsx` | 起動時に名前と年齢を登録。兄弟分を持てて、進捗はプロフィールごとに分かれる。年齢 → 難易度・クイズレベル（`difficultyForAge`） |
| べんきょうクイズ | `src/services/quiz/`（`index.ts` が科目の登録簿、`generators/` が科目ごとの問題生成）, `src/components/quiz/QuizScreen.tsx`（全画面）, `src/hooks/useQuizGate.tsx` | 年齢に合わせた問題を生成。`useQuizGate().ask(trigger)` が「クイズに正解したら true」の Promise を返す。科目を増やすときは `generators/` にファイルを足して `GENERATORS` に登録する |
| おうちのひと設定 | `src/services/appSettingsService.ts`, `src/screens/ParentSettingsScreen.tsx` | かけ算の関門の先。クイズを出す場面・レベル・科目、おたすけの回数、プロフィールの編集 |
| デバッグログ（開発用） | `src/services/debugLogService.ts`, `src/components/DebugPanel.tsx` | 実機で落ちたときの手がかりを端末に残す。`debugLog(tag, message, data)` が localStorage（`asobi_debug_log`）へその場で書き、画面を表示したまま終わっていたら次の起動で「落ちた」と分かる（`getPreviousCrash`）。ホーム画面下の「🐞 デバッグ」で見る・コピーする・送る。エラー（error / unhandledrejection）と画面の切り替えは自動で記録される。「☁️ リポジトリに ほぞん」で **`debug-logs` ブランチ** の `debug-logs/<UTC の日時>.txt` に保存され（`githubService.uploadDebugLog`。パズルと同じ PAT を使う。`main` には触れないのでデプロイは走らない）、落ちたあとの起動ではトークンがあれば自動で保存される |

## よく使うコマンド

```bash
npm run dev            # 開発サーバー（Service Worker は動かない）
npm run build          # tsc -b && vite build（型エラーで落ちる）
npm run lint           # eslint
npm test               # vitest: ロジックの単体テスト + 全ステージ検証
npm run validate:neji  # ステージ JSON の検証だけ
npm run metrics:neji   # ステージごとの難しさの目安（最初に外せない本数・手当たりしだいの失敗率など）
npm run gen:neji       # scripts/neji/stages.ts のステージを組み立て、全ステージのネジの色を混ぜ直して public/neji/ に書く
npm run preview        # dist を配信（PWA の動作確認はこちら）
bash scripts/e2e/run.sh neji-smoke   # ヘッドレス Chromium で実際に遊んで確認（scripts/e2e/README.md）
bash scripts/e2e/run.sh neji-dig     # 発掘ステージ・クイズ・おたすけ・つづきから の流れ
bash scripts/e2e/run.sh geo-shots    # 展開図・ピラミッド・漢字ステージ（ブロックの確認とスクリーンショット）
bash scripts/e2e/run.sh hunt-smoke   # さがしものの「えを つくる」を、にせのサーバー（?huntFake=1）で: ログイン → つくる → あそぶ → 同期 → 消す、チケット 0 枚、できなかった
bash scripts/e2e/run.sh yoke-smoke   # よけよけロードを縦・横・スマホで: なぞる → 休憩 → ぶつかって戻る → つづきから、各世界のスクリーンショット
bash scripts/e2e/run.sh yoke-race    # よけよけロードの ふたりで きょうそう: 2 本の指で同時に操作 → ぶつかって止まる → ゴール → 再戦、1 人用の保存が変わらないこと
bash scripts/e2e/run.sh yoke-math    # よけよけロードの計算: 筆算 → 数字を取る（正解・まちがい）→ 次の問題、設定でオフ、レベルごとのスクリーンショット
bash scripts/e2e/run.sh yama-smoke   # ぐんぐん やまのぼりを縦・横・スマホで: 登る → 外す → 一時停止 → ⛺ → つづきから → 頂上 → 次の山、各山のスクリーンショット
bash scripts/e2e/run.sh kobito-smoke # こびとげーむを縦・横・スマホで: こびとを選ぶ → ジャンプで取る → 一時停止 → ゴール → はっぴょう、各コースのスクリーンショット
bash scripts/e2e/run.sh offline      # サーバーを止めて、さがしもの（絵も）・ネジはずし・マジックメイクミラーがオフラインで遊べるか
bash scripts/e2e/run.sh makeup-smoke # 偽カメラで マジックメイクミラーの はじめに → ミラー → もどる（カメラが止まるか）、レイアウト、デバッグログ、落ちたあとの案内
bash scripts/e2e/run.sh makeup-face  # 顔写真で顔認識 → なぞって塗る（鏡像・近づいた映像・けしゴム）→ おしえて → ていあん の流れ（写真は初回にダウンロード、ffmpeg が要る）
```

push 前に `npm run build` / `npm run lint` / `npm test` を通す。CI（`.github/workflows/deploy.yml`）も同じ順で実行し、`main` に push されると GitHub Pages へデプロイされる。

## 作業の流れ

1. 作業ブランチで開発し、ビルド・lint・テストを通して push
2. **毎回必ず** `main` へ fast-forward マージして push する（ユーザーは毎回実機 iPad / iPhone で確認する）→ 自動デプロイ（2〜3 分）。聞かずにマージしてよい
   ```bash
   git fetch origin main && git checkout main && git merge --ff-only origin/main && git merge --ff-only <作業ブランチ> && git push origin main && git checkout <作業ブランチ>
   ```
3. 公開中の PWA は、次の起動時か前面復帰時に新ビルドを検知し、ホーム画面にいるときに自動で切り替わる。ホーム画面下の「バージョン: 日時」がビルド日時

## 守ること

- 既存ユーザーのデータを壊さない: localStorage のキー接頭辞（`sagashimono_` / `neji_` / `yoke_` / `yama_` / `kobito_` / `makeup_`）と IndexedDB 名 `sagashimono_db` は変えない。プロフィールごとの保存は `profileStorageKey(base)` を通す（最初のプロフィールは従来キーをそのまま使い、2 人目以降は `__<id>` が付く）。プラットフォーム共通の設定は `asobi_` 接頭辞
- リポジトリ名と `base: '/SagashimonoGame/'` は変えない（PWA の登録パスが壊れる）
- `public/sw.js` / `public/manifest.json` は作らない（ビルドで生成される。manifest は `vite.config.ts` で編集）
- オフラインで全部遊べる状態を保つ: ゲームが読み込むファイル（JS/CSS/JSON/さがしものの絵 webp など）は `vite.config.ts` の `injectManifest.globPatterns` で事前キャッシュに入れる。新しい種類のファイルを足したら `bash scripts/e2e/run.sh offline` で確認する。例外はマジックメイクミラーの顔認識（wasm 約 14MB とモデル約 4MB）で、`src/sw.ts` の実行時キャッシュ（`makeup-model`）に「初めて開いたとき」に入れる（初回だけオンラインが要る）
- さがしものの「えを つくる」（`src/games/sagashimono/hunt/`）:
  - サーバーは、きせかえゲームのリポジトリ（`Kake-git-hub/DressUpGame` の `tools/cloud/hunt.ts`・`huntLots.ts`・`studioCore.ts`・`api.ts`）。チケット・生成・検品・保存は、全部サーバーが決める。サーバーとの形は `hunt/wire.ts` に写してあるので、サーバーを変えたらここも合わせる。サーバーを変えたら、作者に載せ直してもらう（こちらからは、載っている版は見えない。古ければ「サーバーが ふるい ばんです」と出る）
  - Firebase の部品は、`hunt/firebaseTransport.ts` だけが import する（`loadHuntBackend()` が、使うときに動的に読みこむ）。パズル一覧・おうちのひと設定など軽い画面からは、`hunt/backend.ts`・`sync.ts`・`toPuzzle.ts` だけを import する。一覧を開いたときの同期は、ログインしたことのある端末（`sagashimono_hunt_signed`）だけ
  - できた絵は、いまの「じぶんで つくった パズル」と同じ形・同じ置き場（`CustomPuzzle`、ID は `custom-hunt-…`、お題の四角は `polygon`）。保存の形は変えない。AI で作った絵には、GitHub へのアップロードのボタンを出さない
  - ログインは Google の小さい窓（`signInWithPopup`）だけ。ボタンを押したその場で開く（先に何かを `await` すると、ブラウザが窓を止める）。匿名の利用者は作らない。Firebase のアプリ名は `sagashimono-hunt`（きせかえゲームのログインと分ける）
  - 画像生成は作者の費用。確認は、にせのサーバー（`?huntFake=1`・`?huntFake=0tickets`・`?huntFake=fail`、`hunt/fakeTransport.ts`）で行う。本物の AI を使うのは、作者に頼まれたときだけ（枚数を報告する）
- マジックメイクミラーの映像・顔の点・写真は端末の外に出さない（通信は wasm とモデルのダウンロードだけ）。写真はアプリ内に保存せず、「ほぞん」で共有シート / ダウンロードに渡すだけ。カメラは「もどる」・ホームへ戻る・裏に回ったときに必ず止める（`useCamera`）
- マジックメイクミラーの文言も子ども向けのひらがな中心（メイク用語はカタカナ）。文言は `src/games/makeup/strings.ts` に集めてある。`src/games/makeup/` の中からプラットフォームのコード（`profileService` など）を import しない（`MakeupApp` の props で受け取る。後で単体アプリに切り出すため）
- マジックメイクミラーの描画は、canvas・テクスチャを最初に 1 回だけ作って使い回す。毎フレーム `document.createElement('canvas')` しない（iPad でメモリが尽きて落ちた原因）。canvas の `filter` は Safari で使えないので頼らない。描画やなぞる操作を変えたら `bash scripts/e2e/run.sh makeup-face` を通す（canvas を作り続けていないことも確かめる）
- マジックメイクミラーの顔認識は、iPhone / iPad では CPU を既定にする（GPU だと最初の推論で固まって落ちる iPad がある。`services/gpuGuard.ts`）。既定を GPU に戻さない
- マジックメイクミラーの推論（顔認識）は同期処理で画面の操作を止める。映像のコマが変わったときだけ回し、推論のあとに休みを入れる仕組み（`useFaceTracker`）を外さない
- 実機のデバッグログを読むとき: `git fetch origin debug-logs && git ls-tree --name-only origin/debug-logs debug-logs/ | tail -5` で新しいものを探し、`git show origin/debug-logs:debug-logs/<名前>.txt` で読む
- 実機で落ちる・固まる不具合は、推測で直す前にデバッグログで場所を確かめる。重い処理（読み込み・初期化・最初の 1 回）の **前と後** に記録を入れておくと、処理の中で落ちたときに「まえ」で記録が終わる。マジックメイクミラーの中からは `services/diagnostics.ts` の `diag()` を使う（保存先は `MakeupApp` の `onDebugLog` で受け取る）。毎フレームは書かない（定期的な状態は `replaceKey` で 1 行を上書きする）。映像・顔の点は記録しない
- マジックメイクミラーの ためす は「自由に塗る」: パーツを選ぶとそのあたりがアップになり（`hooks/useStageView.ts`、`logic/focus.ts`。映像の右下のボタンで全体に戻せる）、なぞった所にそのまま色が付く。濃さのスライダーは無く、重ねてなぞる回数で濃くなる（ひと筆ごとに濃さの上限 `flow` がある。`FacePaint.beginStroke` / `endStroke`）。「はみださない」（パーツの型で切り抜く）は画面から外してある（`FacePaint.mask` は できあがりを みる の自動塗りで使う）
- マジックメイクミラーの画面は、映像を真ん中に置く。横向きは操作パネルを左右に分け（左: モード・パーツ・ふとさ、右: 色・ボタン）、縦向きは映像の下に続けて並べる（`makeup.css` の `.mmm-panels` / `.mmm-panel-a` / `.mmm-panel-b`、`TryPanel` の `section`）
- レシピ（`public/makeup/recipes/`）や領域の番号を変えたら `npm test`（`recipes.test.ts` / `regions.test.ts`）を通す。顔の点の番号は `logic/regions.ts` にだけ書く
- よけよけロードは「必ずよけられる」ことを `logic/engine.test.ts` のロボットが確かめている（全年齢・4 周・多数の乱数）。速さ・数・大きさは `logic/config.ts` で調整し、テストを弱めない。`logic/` は DOM に依存させず、毎フレームの状態を React の state に入れない
- ぐんぐん やまのぼりは「連打では登れない」「少しずれる子でも登りきれる」ことを `logic/engine.test.ts` のロボットが確かめている（全年齢・全部の山）。揺れの速さ・タイミングの幅・高さは `logic/config.ts` で調整し、テストを弱めない。つかんだあと・ずり落ちたあとの揺れは、必ずいちばん遠い所から始める（連打を外しにする仕組み）
- こびとげーむは「失敗なし・アイテムは全部取れる・少しずれても 8 割取れる・走るだけでは取れない」ことを `logic/engine.test.ts` のロボットが確かめている。速さ・高さは `logic/config.ts` で調整し、テストを弱めない。こびとの絵は子どもが描いた線のまま使い、描き直さない
- ホーム画面など軽い画面から three.js に依存するモジュールを import しない（`src/games/neji/logic/geometry.ts` 等）。ネジはずしは `React.lazy` で別チャンクにしてある
- ネジはずしのステージ JSON を追加・変更したら `npm run validate:neji` を通す。検証を弱めてごまかさない（解けないステージを配布しないための仕組み）。底面（`dir: [0,-1,0]`）にもネジを置き、外側のパーツを外さないと取れないネジ（ふた・上の段・前の画）を多めに入れる
- ネジの色は手で決めず `npm run gen:neji`（`logic/colorize.ts`）で混ぜる。同じ色が近くに固まると簡単になりすぎる。新しいお題は `scripts/neji/stages.ts` に形だけ書く（`scripts/neji/README.md`）
- 画面が切り替わった直後の連打対策: 結果画面・クイズ・たからものを見る画面のボタンは `useTapGuard` で出てから約 1 秒は押せない。新しい画面を足すときも同じにする
- ネジはずしの画面は 3D を全面に敷き、HUD（ボックス・おきば・ヘッダー）を透過で重ねる。HUD の位置は `neji.css` の `@media (orientation: landscape)` で切り替え、`NejiGameScreen` が HUD の大きさを測って `Scene` に `insets` として渡し、図形がその内側に収まるようにしている
- ステータスバー（アンテナ・バッテリー）と重ならないよう、各画面のヘッダーは `env(safe-area-inset-top)` 分の余白を取る
- UI の文言は子ども向けのひらがな中心（「よみこみちゅう」「おめでとう！」など既存の調子に合わせる）

## 資料

- `開発ルール.md` — 必読ルール
- `README.md` — あそびかた、ステージ JSON の形式、ディレクトリ構成
- `docs/ネジはずし開発ガイド.md` — ネジはずしの内部構造・データの流れ・拡張レシピ・改良候補
- `docs/ネジはずしゲーム計画.md` — 当初の計画と、計画との差分メモ
- `docs/さがしものをつくる計画.md` — さがしものの「えを つくる」（AI で絵とお題を作る。チケットは きせかえゲームと共通）の設計。`docs/さがしものをつくる実装計画.md` は、その実装の順番
- `docs/お化粧アプリ計画.md` — マジックメイクミラー（インカメラ＋顔認識で化粧を案内する新ゲーム）の計画と、計画との差分メモ
- `docs/お化粧アプリ開発ガイド.md` — マジックメイクミラーの内部構造・データの流れ・内容データの増やし方・既知の制限
- `scripts/e2e/README.md` — ヘッドレスブラウザでの動作確認スクリプト
