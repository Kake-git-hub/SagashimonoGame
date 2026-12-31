import type { Problem } from './logic/math';

export type WorldId = 'yama' | 'douro' | 'sabaku' | 'sora' | 'uchu';
export type ObstacleKind = 'rock' | 'car' | 'cactus' | 'cloud' | 'meteor';
export type ItemId = 'gun' | 'shoes' | 'shield' | 'ghost';

// 持っているアイテムの残り（くつ・たては 1 ならずっと使える）
export type Bag = Record<ItemId, number>;

// 端末に残すもの（星は、アイテムと交換すると 0 になる）
export interface YokeProgress {
  stars: number;
  saveStage: number;     // 次に始めるステージ（0 = 最初から）
  item: ItemId | null;   // 持って行くアイテム
  bag: Bag;
}

// たてで弾かれて飛んでいくもの（見た目だけ）
export interface Flung {
  kind: ObstacleKind;
  x: number;
  y: number;
  vx: number;
  age: number;
}

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
  y: number;
  variant: number; // 色や形のちがい（0〜1）
}

// 横に並ぶ「列」。gapX を中心に、必ず通れるすき間がある
export interface Row {
  y: number;
  gapX: number;
}

export interface Ufo {
  x: number;
  age: number; // 出てからの秒数
}

export interface RestPad {
  x: number;         // 中心
  y: number;
  nextStage: number; // 踏むとここからになる
  passed: boolean;   // 星をもらい終えた
  used: boolean;     // もう踏んだ
}

// 流れてくる数字（計算の答えと、ちがう数）
export interface NumberItem {
  value: number;
  x: number;
  y: number;
}

// quiz: ステージのはじめに、計算の問題を見せて止まっている
export type GameMode = 'run' | 'rest' | 'hit' | 'quiz';
export type GameEvent = 'star' | 'rest' | 'hit' | 'break' | 'guard' | 'correct' | 'wrong';

export interface GameState {
  mode: GameMode;
  age: number;
  stage: number;            // 通しのステージ番号（0 から）
  time: number;             // このステージに入ってからの秒数
  fromStage: number | null; // 背景の移り変わり用: 前のステージ
  dist: number;             // 背景を流すための、進んだ距離
  fadeFrom: number;         // 背景が移り変わりはじめたときの dist
  player: { x: number; y: number };
  target: { x: number; y: number }; // 向かう先（指の動きで決まる）
  obstacles: Obstacle[];
  rows: Row[];
  nextRowIn: number;        // 次の列までの距離
  lastGapX: number;
  rowCount: number;         // このステージで出した列の数
  mathLevel: number | null; // 計算のレベル（1〜5）。null なら計算なし（通りぬけるだけで星）
  problem: Problem | null;  // このステージの問題（まだ決めていなければ null）
  numbers: NumberItem[];
  answered: 'correct' | 'wrong' | null; // このステージで取った数字
  ufos: Ufo[];              // 宇宙船（3 体で 1 組。age が負の間は、まだ出ていない）
  nextUfoAt: number;
  pad: RestPad | null;
  stars: number;
  saveStage: number;
  item: ItemId | null;
  bag: Bag;
  shot: { x: number; y: number } | null; // じゅうの弾（1 発ずつ）
  guardLeft: number;        // たてを構えている残り秒数
  guardWait: number;        // 次に構えられるまでの秒数
  ghostLeft: number;        // とうめいの残り秒数
  flung: Flung[];
  impact: { x: number; y: number }; // こわした・弾いた・ぶつかった所
  graceLeft: number;        // ぶつからない残り秒数
}
