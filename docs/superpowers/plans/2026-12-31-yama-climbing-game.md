# ぐんぐん やまのぼり Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 左右交互のタイミングタップで山を登るゲームを「あそびひろば」に足す。

**Architecture:** `logic/engine.ts` が時間とタップで状態を進め、`render/` が Canvas に描き、`components/YamaGameScreen.tsx` が毎フレームつなぐ。

**Tech Stack:** React 19, TypeScript, Canvas 2D, Vitest, Playwright

**Spec:** `docs/superpowers/specs/2026-12-31-yama-climbing-game-design.md`

## Global Constraints

- `logic/` は DOM に依存しない。canvas は 1 枚を使い回し、`filter` は使わない
- localStorage は `yama_progress` を `profileStorageKey` に通す
- 文言はひらがな中心。重ねる画面のボタンは `useTapGuard`。`env(safe-area-inset-*)` を避ける

## Review Focus

- つかんだ直後の 2 度押し → 数えない（engine.test）
- 左右を同時にタップ → 1 回つかむか 1 回外すだけ（engine.test）
- 裏に回って戻る・大きな dt → 飛ばない、一時停止になる（engine.test / e2e）
- 壊れた保存・山の数より大きい旗 → 直して読む（storage test）
- 頂上に着いた直後の連打 → 結果のボタンを押さない（useTapGuard / e2e）

### Task 1: 進行と保存

- [ ] Test: `logic/engine.test.ts`, `services/yamaStorageService.test.ts` → 実装 `types.ts`, `logic/config.ts`, `logic/engine.ts`, `services/yamaStorageService.ts`
- Produces: `createGame(mountain, camp, age): GameState`, `step(s, dt): GameEvent[]`, `tap(s, side): Judge | null`, `timingOffset(s): number`, `canGrab(s): boolean`, `getYamaProgress()`, `saveYamaProgress(p)`
- [ ] `npx vitest run src/games/yama` が通る → commit

### Task 2: 絵と画面

- [ ] `render/{view,scenery,climber,render}.ts`, `components/YamaGameScreen.tsx`, `YamaApp.tsx`, `yama.css`、`GameId` / `GAME_INFO` / `App.tsx` / `HomeScreen.tsx` へ登録
- [ ] `npm run build` と `npm run lint` が通る → スクリーンショットを見て直す → commit

### Task 3: 通しの確認と資料

- [ ] `scripts/e2e/yama-smoke.cjs`（`?yamadebug=1` で `window.__yamaDebug`）、`offline.cjs` に追加
- [ ] `CLAUDE.md` `README.md` `開発ルール.md` `scripts/e2e/README.md`、`index.html` と `vite.config.ts` の説明文
- [ ] build / lint / test / yama-smoke / offline が通る → レビュー → push → `main` へ fast-forward
