import { ItemId, ObstacleKind, WorldId } from '../types';

export const FIELD_W = 600;
export const FIELD_H = 800;

// 縦長のスマホでは上に余白ができるので、その外から流れてくるようにする
export const SPAWN_Y = -330;

export const STAGE_SECONDS = 40;
export const QUIET_SECONDS = 2;    // 再開・ステージのはじめに、何も来ない時間
export const PLAYER_START = { x: FIELD_W / 2, y: 640 };
export const PLAYER_W = 56;        // 見た目の幅
export const PLAYER_HIT_R = 18;    // 当たり判定の半径（見た目より小さい）
// 上の半分へは行けない（出てきたものが、見る間もなく当たるのを防ぐ。ビームの公平さもこれが前提）
export const PLAYER_BOUNDS = { minX: 30, maxX: FIELD_W - 30, minY: 400, maxY: FIELD_H - 40 };
export const PLAYER_SPEED = 480;
export const SHOES_SPEED = 760;

export const FLY_SECONDS = 4;
export const GRACE_SECONDS = 1;
export const MAX_DT = 0.05;

export const PAD_W = 210;
export const PAD_H = 130;

export const UFO_Y = 70;
export const UFO_ENTER = 0.6;
export const UFO_WARN = 1;
export const UFO_BEAM = 0.5;
export const UFO_LEAVE = 0.7;
export const BEAM_HALF_W = 22;

export const BEAM_MARGIN = PLAYER_W / 2 + BEAM_HALF_W + 25; // すき間の中心とビームを、これだけ離す

export const ROW_JITTER = 15;

// 大きさ（見た目）。当たり判定は HIT_SCALE をかけた分だけ小さい
export const SIZES: Record<ObstacleKind, { w: number; h: number }> = {
  rock: { w: 76, h: 72 },
  car: { w: 58, h: 92 },
  cactus: { w: 62, h: 80 },
  cloud: { w: 116, h: 64 },
  meteor: { w: 60, h: 60 },
};
export const HIT_SCALE = 0.78;
export const MAX_OBSTACLE_H = Math.max(...Object.values(SIZES).map(s => s.h));

export interface World {
  id: WorldId;
  name: string;
  emoji: string;
  kinds: ObstacleKind[];
  ufo: boolean;
}

export const WORLDS: World[] = [
  { id: 'yama', name: 'やま', emoji: '⛰️', kinds: ['rock'], ufo: false },
  { id: 'douro', name: 'どうろ', emoji: '🚗', kinds: ['car'], ufo: false },
  { id: 'sabaku', name: 'さばく', emoji: '🌵', kinds: ['cactus', 'cactus', 'rock'], ufo: false },
  { id: 'sora', name: 'そら', emoji: '☁️', kinds: ['cloud', 'cloud', 'meteor'], ufo: false },
  { id: 'uchu', name: 'うちゅう', emoji: '🚀', kinds: ['meteor'], ufo: true },
];

export const worldOf = (stage: number): World => WORLDS[stage % WORLDS.length];
export const lapOf = (stage: number): number => Math.floor(stage / WORLDS.length);

export interface Tuning {
  speed: number;                // 落ちてくる速さ（1 秒あたり）
  spacing: number;              // 列と列のあいだ
  gap: number;                  // すき間の幅（PLAYER_W の 2 倍以上）
  count: [number, number];      // 1 列の数
}

export function tuningFor(age: number, stage: number): Tuning {
  const speedUp = Math.pow(1.1, Math.min(3, lapOf(stage)));
  if (age <= 4) return { speed: 140 * speedUp, spacing: 310, gap: 210, count: [1, 2] };
  if (age <= 6) return { speed: 190 * speedUp, spacing: 280, gap: 165, count: [2, 3] };
  return { speed: 235 * speedUp, spacing: 270, gap: 135, count: [3, 4] };
}

export interface ItemInfo {
  id: ItemId;
  stars: number; // この数でもらえる
  name: string;
  emoji: string;
  description: string;
  uses: number;
}

export const ITEMS: ItemInfo[] = [
  { id: 'shoes', stars: 10, name: 'はやいくつ', emoji: '👟', description: 'いつも はやく うごける', uses: 0 },
  { id: 'wings', stars: 20, name: 'はね', emoji: '🪶', description: 'ボタンで そらを とべる（1かい）', uses: 1 },
  { id: 'hammer', stars: 30, name: 'ハンマー', emoji: '🔨', description: 'ぶつかっても 3かい こわせる', uses: 3 },
];

export const itemInfo = (id: ItemId): ItemInfo => ITEMS.find(i => i.id === id)!;
export const ownedItems = (stars: number): ItemId[] => ITEMS.filter(i => stars >= i.stars).map(i => i.id);
