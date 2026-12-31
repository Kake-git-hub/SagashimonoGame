export type MountainId = 'ura' | 'mori' | 'iwa' | 'yuki' | 'kumo';

export interface Mountain {
  id: MountainId;
  name: string;
  emoji: string;
  goal: number; // 高さ（m）
  tempo: number; // 揺れの周期にかける（小さいほど速い）
}

export const MOUNTAINS: Mountain[] = [
  { id: 'ura', name: 'うらやま', emoji: '🌱', goal: 140, tempo: 1 },
  { id: 'mori', name: 'もりのやま', emoji: '🌲', goal: 180, tempo: 0.94 },
  { id: 'iwa', name: 'いわやま', emoji: '⛰️', goal: 220, tempo: 0.88 },
  { id: 'yuki', name: 'ゆきやま', emoji: '🏔️', goal: 260, tempo: 0.82 },
  { id: 'kumo', name: 'くもの うえの やま', emoji: '🌈', goal: 300, tempo: 0.76 },
];

export const CAMPS = 2; // 1 つの山の⛺の数

// ⛺の高さ（0 はふもと）
export const campHeight = (mountain: number, camp: number): number =>
  Math.round((MOUNTAINS[mountain].goal * camp) / (CAMPS + 1));

export const GOOD_M = 3;
export const GREAT_M = 5;
export const COMBO_M = 7;
export const COMBO_FROM = 3;  // ぴったりがこれだけ続いたら、次のぴったりから COMBO_M
export const SLIP_M = 2;

export const MOVE_SECONDS = 0.35;
export const SLIP_SECONDS = 0.75;
export const MAX_DT = 0.05;

export interface Timing { period: number; good: number; great: number }

// 区切りは difficultyForAge と同じ
export function timingFor(age: number, mountain: number): Timing {
  const { tempo } = MOUNTAINS[mountain];
  const tune = (period: number, good: number, great: number): Timing => ({
    period: period * tempo, good: good * tempo, great: great * tempo,
  });
  if (age <= 4) return tune(2.2, 0.42, 0.19);
  if (age <= 6) return tune(1.9, 0.31, 0.14);
  return tune(1.6, 0.23, 0.1);
}
