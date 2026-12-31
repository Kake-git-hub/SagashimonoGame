# よけよけロード Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 終わりのない道を進む縦スクロールのよけゲームを「あそびひろば」に足す
**Architecture:** 純粋なロジック（`logic/`、乱数と dt は外から）を毎フレーム進め、1 枚の Canvas に描き、休憩などの重ね画面だけ React で出す。HUD の値は変わったときだけ state に入れる
**Tech Stack:** React 19 / TypeScript / Canvas 2D / Vitest / Playwright
**Spec:** `docs/superpowers/specs/2026-12-31-yoke-scroll-game-design.md`

## Global Constraints

- 遊ぶ場所は 600×800。ステージ 40 秒、再開後 2 秒は何も来ない、速さは 1 周 ×1.1 で 4 周目以降は一定
- 星は減らない。10 / 20 / 30 個で くつ / はね（4 秒・1 回）/ ハンマー（3 回）。壊した直後・はね切れの直後は 1 秒ぶつからない
- 保存は `profileStorageKey('yoke_progress')`。ゲーム ID は `yoke`、`React.lazy`
- canvas は 1 枚を使い回し、`filter` は使わない。文言はひらがな中心。重ね画面のボタンは `useTapGuard`

## Review Focus

- 端末を裏に回して戻る（大きな dt）→ 自動で一時停止し、ものが飛ばない（Task 1 の dt 上限テスト、Task 3 の e2e）
- 壊れた保存データ・持っていないアイテムが選ばれている → 初期値で始まる（Task 1）
- 2 本目の指・指を離したあと → キャラクターが飛ばない（Task 3）
- 遊んでいる途中の画面の回転 → 位置も状態も保つ（Task 3）
- 休憩を踏んだ瞬間に 10 個目の星 → 星・お祝い・休憩が全部出てセーブも残る（Task 1）

### Task 1: ロジックと保存
**Files:** Create `src/games/yoke/{types.ts,logic/config.ts,logic/engine.ts,logic/engine.test.ts,services/yokeStorageService.ts,services/yokeStorageService.test.ts}`
**Interfaces (Produces):**
- `createGame({ progress, age }): GameState`、`step(s, dt, rng): GameEvent[]`、`flap(s): boolean`、`closeGift(s)`、`leaveRest(s)`、`retry(s)`、`selectItem(s, id)`、`toProgress(s): YokeProgress`
- `GameEvent = 'star' | 'gift' | 'rest' | 'hit' | 'break'`、`YokeProgress = { stars, saveStage, item }`
- `getYokeProgress(): YokeProgress`、`saveYokeProgress(p)`、`ownedItems(stars): ItemId[]`

- [ ] 失敗するテスト: 戻り先（踏んだ / 踏みのがした / なし）、星とお祝いの順、アイテムの回数と回復、dt 上限、壊れた保存、くつなしのロボットが全年齢・4 周・多数の乱数で一度もぶつからない、すき間 ≥ 112、宇宙船は同時に 1 機
- [ ] 実装。横に並ぶ「列」ごとにすき間を決め、次のすき間は移動が間に合う範囲で選ぶ。ビームは、その間に通るすき間の範囲の外にだけ撃つ
- [ ] `npx vitest run src/games/yoke` が通る → コミット

### Task 2: 絵
**Files:** Create `src/games/yoke/render/{background.ts,sprites.ts,render.ts}`
**Interfaces (Produces):** `layout(w, h): View`、`render(ctx, view, state, avatar, time)`
- [ ] 5 つの世界の背景（移り変わりあり）、落ちてくるもの、宇宙船とビームの予告、休憩ゾーン、キャラクター → スクリーンショットで確認

### Task 3: 画面と組み込み
**Files:** Create `src/games/yoke/{YokeApp.tsx,yoke.css,components/YokeGameScreen.tsx,components/ItemPicker.tsx}`、`scripts/e2e/yoke-smoke.cjs`。Modify `src/types/index.ts`、`src/App.tsx`、`src/screens/HomeScreen.tsx`、`scripts/e2e/offline.cjs`、`vite.config.ts`、`index.html`、資料
- [ ] はじめの画面・遊ぶ画面・重ね画面・一時停止。`?yokedebug=1` のときだけ `window.__yokeDebug` を出す
- [ ] e2e: 縦・横で なぞる → 休憩 → ぶつかる → 戻る → 閉じて「つづきから」、裏に回す、2 本目の指、回転
- [ ] build / lint / test / e2e / offline → レビュー → コミット → main へ
