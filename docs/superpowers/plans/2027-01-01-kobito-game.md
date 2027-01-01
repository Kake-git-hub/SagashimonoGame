# こびとげーむ Implementation Plan

**Goal:** 子どもの絵のこびとが走ってジャンプする横スクロールゲームを「あそびひろば」に足す。

**Architecture:** `logic/engine.ts` が状態を進め、`render/` が Canvas に描き、`components/KobitoGameScreen.tsx` が毎フレームつなぐ（ぐんぐん やまのぼりと同じ形）。

**Spec:** `docs/superpowers/specs/2027-01-01-kobito-game-design.md`

## Review Focus

- 連打・2 回より多いジャンプ → 無視する（engine.test）
- 大きな dt・裏に回って戻る → 飛ばない、一時停止（engine.test / e2e）
- 壊れた保存・知らないこびと → 初期値に直す（storage test）
- ゴール直後の連打 → 結果のボタンを押さない（useTapGuard / e2e）
- 1 つも取れなかったとき → 責めない文言で結果が出る（e2e）

## Tasks

- [x] 1: 絵の切り抜き `scripts/kobito/cut.py` → `src/games/kobito/images/`
- [x] 2: `types.ts` / `logic/{config,engine}.ts` / `services/kobitoStorageService.ts` とテスト
- [x] 3: `render/`、`components/KobitoGameScreen.tsx`、`KobitoApp.tsx`、`kobito.css`、ホーム・ルーターへの登録
- [x] 4: `scripts/e2e/kobito-smoke.cjs`、`offline.cjs`、資料
