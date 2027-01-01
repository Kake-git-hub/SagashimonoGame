import { CourseId, ItemKind, KobitoId } from '../types';

export const KOBITOS: { id: KobitoId; name: string }[] = [
  { id: 'kiiro', name: 'きいろの こびと' },
  { id: 'pink', name: 'ピンクの こびと' },
  { id: 'murasaki', name: 'むらさきの こびと' },
  { id: 'kinoko', name: 'きいろい ぼうしの こびと' },
  { id: 'ichigo', name: 'いちごの こびと' },
  { id: 'aka', name: 'あかい こびと' },
];

export const COURSES: { id: CourseId; name: string; emoji: string }[] = [
  { id: 'sougen', name: 'そうげん', emoji: '🌼' },
  { id: 'yama', name: 'やま', emoji: '⛰️' },
  { id: 'kumo', name: 'くもの うえ', emoji: '🌈' },
];

export const ITEM_KINDS: ItemKind[] = ['blueberry', 'carrot', 'heart'];
export const ITEM_NAMES: Record<ItemKind, string> = { blueberry: 'ブルーベリー', carrot: 'ニンジン', heart: 'ハート' };

export const RUN_SECONDS = 60;
export const MAX_DT = 0.05;

// 区切りは difficultyForAge と同じ
export function speedFor(age: number): number {
  if (age <= 4) return 190;
  if (age <= 6) return 230;
  return 280;
}

export const GRAVITY = 1500;
export const JUMP_V = 620;       // 1 回で約 128 の高さ
export const MAX_JUMPS = 2;
export const BUFFER_SECONDS = 0.15;

export const BODY_Y = 55;        // 足から体の真ん中まで
export const REACH = 82;         // 体の真ん中から、これだけ近ければ取れる

export const ITEM_Y = 200;       // 地面からの高さ。走るだけでは届かず、1 回のジャンプで届く
export const HIGH_Y = 300;       // 2 回のジャンプで届く
export const HIGH_FROM_AGE = 5;  // この年齢から、ハートが高い所に出る
export const HEART_EVERY = 5;    // この数ごとに 1 つがハート
