import { GameEvent, GameState, Hold, Judge, Side } from '../types';
import {
  campHeight, CAMPS, COMBO_FROM, COMBO_M, GOOD_M, GREAT_M, MAX_DT, MOUNTAINS, MOVE_SECONDS, SLIP_M, SLIP_SECONDS, timingFor,
} from './config';

const TRAIL = 12; // 覚えておく岩の数（画面に見える分）

export function createGame(mountain: number, camp: number, age: number): GameState {
  const hold: Hold = { height: campHeight(mountain, camp), side: -1 };
  return {
    mountain,
    goal: MOUNTAINS[mountain].goal,
    ...timingFor(age, mountain),
    mode: 'swing',
    t: 0,
    hold,
    from: hold,
    fromLean: 0,
    camp,
    combo: 0,
    grabs: 0,
    judge: null,
    judgeCount: 0,
    sinceJudge: 0,
    trail: [hold],
  };
}

// 次の岩にいちばん近づく瞬間からのずれ（秒。早ければマイナス）
export function timingOffset(s: GameState): number {
  return (s.t % s.period) - s.period / 2;
}

export const canGrab = (s: GameState): boolean => s.mode === 'swing' && Math.abs(timingOffset(s)) <= s.good;

const smooth = (k: number) => k * k * (3 - 2 * k);

// 体の傾き（-1: 左いっぱい 〜 1: 右いっぱい）。揺れは、次の岩からいちばん遠い所から始まる
export function lean(s: GameState): number {
  const far = s.hold.side;
  switch (s.mode) {
    case 'swing': return far * Math.cos((s.t / s.period) * Math.PI * 2);
    case 'move': return far; // つかんだ側へ傾いたまま移り、そこがそのまま次の「いちばん遠い所」になる
    case 'slip': return s.fromLean + (far - s.fromLean) * smooth(Math.min(1, s.t / SLIP_SECONDS));
    case 'summit': return 0;
  }
}

// その判定でつかめる岩の高さ
export function grabHeight(s: GameState, judge: 'great' | 'good'): number {
  const up = judge === 'good' ? GOOD_M : s.combo >= COMBO_FROM ? COMBO_M : GREAT_M;
  return Math.min(s.goal, s.hold.height + up);
}

export function tap(s: GameState, side: Side): Judge | null {
  if (s.mode !== 'swing') return null;
  const off = Math.abs(timingOffset(s));
  const judge: Judge = side === s.hold.side || off > s.good ? 'miss' : off <= s.great ? 'great' : 'good';
  s.fromLean = lean(s);
  s.from = s.hold;
  if (judge === 'miss') {
    const floor = campHeight(s.mountain, s.camp);
    s.hold = { height: Math.max(floor, s.hold.height - SLIP_M), side: s.hold.side };
    s.combo = 0;
    s.mode = 'slip';
  } else {
    s.hold = { height: grabHeight(s, judge), side };
    s.combo = judge === 'great' ? s.combo + 1 : 0;
    s.grabs++;
    s.mode = 'move';
  }
  s.trail = [...s.trail, s.hold].slice(-TRAIL);
  s.judge = judge;
  s.judgeCount++;
  s.sinceJudge = 0;
  s.t = 0;
  return judge;
}

export function step(s: GameState, dt: number): GameEvent[] {
  const d = Math.min(MAX_DT, dt);
  s.t += d;
  s.sinceJudge += d;
  if (s.mode === 'slip' && s.t >= SLIP_SECONDS) {
    s.mode = 'swing';
    s.t = 0;
  }
  if (s.mode !== 'move' || s.t < MOVE_SECONDS) return [];
  s.t = 0;
  if (s.hold.height >= s.goal) {
    s.mode = 'summit';
    return ['summit'];
  }
  s.mode = 'swing';
  if (s.camp < CAMPS && s.hold.height >= campHeight(s.mountain, s.camp + 1)) {
    s.camp++;
    return ['camp'];
  }
  return [];
}
