export type WorldId = 'yama' | 'douro' | 'sabaku' | 'sora' | 'uchu';
export type ObstacleKind = 'rock' | 'car' | 'cactus' | 'cloud' | 'meteor';
export type ItemId = 'shoes' | 'wings' | 'hammer';

// 端末に残すもの（星は累計で、減らない）
export interface YokeProgress {
  stars: number;
  saveStage: number;     // 次に始めるステージ（0 = 最初から）
  item: ItemId | null;   // 持って行くアイテム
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

export type GameMode = 'run' | 'gift' | 'rest' | 'hit';
export type GameEvent = 'star' | 'gift' | 'rest' | 'hit' | 'break';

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
  ufo: Ufo | null;
  nextUfoAt: number;
  pad: RestPad | null;
  stars: number;
  saveStage: number;
  item: ItemId | null;
  uses: number;             // はね・ハンマーの残り回数
  flyLeft: number;
  graceLeft: number;        // ぶつからない残り秒数
  gift: ItemId | null;      // お祝い中のアイテム
  restAfterGift: boolean;
}
