/**
 * うちゅうの UFO: 3 体で 1 組。少しずつずれて出て、それぞれまっすぐ下へビームを撃つ
 * - うちゅうでは、同時に関わる列のすき間を幅 UFO_BAND の中に収める（limitToBand）。
 *   こうすると、その外側にいつでも 3 本分の場所がある
 */
import { Ufo } from '../types';
import { BEAM_HALF_W, BEAM_MARGIN, FIELD_W, PLAYER_HIT_R, UFO_BEAM, UFO_ENTER, UFO_LEAVE, UFO_WARN } from './config';

type Range = [number, number];

export const UFO_COUNT = 3;
const UFO_BAND = 140;
const UFO_DELAY = 0.3;    // 1 体ごとの、出てくるずれ（秒）
const LANE_SPACING = 100; // UFO どうしが重ならない間隔
const EDGE = 50;

const BEAM_END = UFO_ENTER + UFO_WARN + UFO_BEAM;
// 1 体目が出てから、最後の 1 体が撃ち終わるまで
export const WAVE_SECONDS = BEAM_END + UFO_DELAY * (UFO_COUNT - 1);

export const createWave = (lanes: number[]): Ufo[] => lanes.map((x, i) => ({ x, age: -i * UFO_DELAY }));

export function moveUfos(ufos: Ufo[], dt: number): Ufo[] {
  for (const u of ufos) u.age += dt;
  return ufos.filter(u => u.age <= BEAM_END + UFO_LEAVE);
}

export function beamHits(ufos: Ufo[], x: number): boolean {
  return ufos.some(u => u.age >= UFO_ENTER + UFO_WARN && u.age < BEAM_END && Math.abs(u.x - x) < BEAM_HALF_W + PLAYER_HIT_R);
}

// 新しいすき間の範囲を、いま関わっている列と同じ帯の中に収める
export function limitToBand([lo, hi]: Range, gaps: number[]): Range {
  if (gaps.length === 0) return [lo, hi];
  return [Math.max(lo, Math.max(...gaps) - UFO_BAND), Math.min(hi, Math.min(...gaps) + UFO_BAND)];
}

// 撃ち終わっていないビームの向こう側へ、すき間が行かないようにする
export function keepOffBeams([lo, hi]: Range, lastGapX: number, ufos: Ufo[]): Range {
  for (const u of ufos) {
    if (u.age >= BEAM_END) continue;
    if (lastGapX < u.x) hi = Math.min(hi, u.x - BEAM_MARGIN);
    else lo = Math.max(lo, u.x + BEAM_MARGIN);
  }
  return [lo, hi];
}

// すき間の範囲の外で、nearX に近い 3 か所。足りなければ null
export function pickLanes(gaps: number[], nearX: number, rng: () => number): number[] | null {
  if (gaps.length === 0) return null;
  const lanes: number[] = [];
  const sides: Range[] = [[EDGE, Math.min(...gaps) - BEAM_MARGIN], [Math.max(...gaps) + BEAM_MARGIN, FIELD_W - EDGE]];
  for (const [from, to] of sides) {
    if (to < from) continue;
    const count = Math.floor((to - from) / LANE_SPACING) + 1;
    const start = from + rng() * (to - from - (count - 1) * LANE_SPACING);
    for (let i = 0; i < count; i++) lanes.push(start + i * LANE_SPACING);
  }
  if (lanes.length < UFO_COUNT) return null;
  return lanes.sort((a, b) => Math.abs(a - nearX) - Math.abs(b - nearX)).slice(0, UFO_COUNT);
}
