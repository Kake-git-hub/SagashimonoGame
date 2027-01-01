export type KobitoId = 'kiiro' | 'pink' | 'murasaki' | 'kinoko' | 'ichigo' | 'aka';
export type CourseId = 'sougen' | 'yama' | 'kumo';
export type ItemKind = 'blueberry' | 'carrot' | 'heart';
export type Counts = Record<ItemKind, number>;

export interface Item {
  kind: ItemKind;
  x: number;
  y: number;      // 中心の高さ（上が正）
  taken: boolean;
}

// 長さの単位は、遊ぶ場所の高さを 700 としたもの。y は上が正
export interface GameState {
  course: CourseId;
  speed: number;  // 走る速さ（/秒）
  length: number; // ゴールまでの長さ
  mode: 'run' | 'goal';
  t: number;      // いまの mode になってからの秒数
  x: number;
  y: number;      // 足の高さ
  vy: number;
  grounded: boolean;
  jumps: number;  // 着地してから跳んだ回数
  buffer: number; // 早めのタップを覚えておく残り秒数
  items: Item[];
  got: ItemKind[]; // 取った順
  sinceGet: number;
}

export type GameEvent = { type: 'get'; item: Item } | { type: 'goal' };

export interface KobitoProgress {
  kobito: KobitoId;               // 最後に選んだこびと
  total: Counts;                  // これまでに集めた数
  best: Record<CourseId, number>; // コースごとの、1 回で取った最高の数
}
