import { describe, expect, it } from 'vitest';
import { GameEvent, GameState, Side } from '../types';
import { campHeight, CAMPS, COMBO_M, GOOD_M, GREAT_M, MAX_DT, MOUNTAINS, SLIP_M } from './config';
import { canGrab, createGame, grabHeight, lean, step, tap, timingOffset } from './engine';

const DT = 1 / 60;
const other = (s: GameState) => -s.hold.side as Side;

// いちばん近づく瞬間から offset 秒ずれた所まで進める
function swingTo(s: GameState, offset = 0): void {
  for (let i = 0; i < 2000 && s.mode !== 'swing'; i++) step(s, DT);
  s.t = s.period / 2 + offset;
}
const grab = (s: GameState, offset = 0) => {
  swingTo(s, offset);
  return tap(s, other(s));
};

describe('タイミング', () => {
  it('ぴったり・まあまあ・外し の境目', () => {
    const at = (offset: number) => grab(createGame(0, 0, 6), offset);
    const { great, good } = createGame(0, 0, 6);
    for (const sign of [-1, 1]) {
      expect(at(sign * (great - 0.01))).toBe('great');
      expect(at(sign * (great + 0.01))).toBe('good');
      expect(at(sign * (good - 0.01))).toBe('good');
      expect(at(sign * (good + 0.01))).toBe('miss');
    }
  });
  it('待っていると、何度でもつかめる所に来る', () => {
    const s = createGame(0, 0, 6);
    s.t = s.period * 7.5;
    expect(timingOffset(s)).toBeCloseTo(0);
    expect(canGrab(s)).toBe(true);
    expect(lean(s)).toBeCloseTo(other(s));
  });
  it('反対側をタップすると外し', () => {
    const s = createGame(0, 0, 6);
    swingTo(s);
    expect(tap(s, s.hold.side)).toBe('miss');
  });
  it('左右が入れかわり、登る高さは判定で変わる', () => {
    const s = createGame(0, 0, 6);
    const side = s.hold.side;
    grab(s, s.good - 0.01);
    expect(s.hold).toEqual({ height: GOOD_M, side: -side });
    grab(s);
    expect(s.hold).toEqual({ height: GOOD_M + GREAT_M, side });
  });
  it('ぴったりが 3 回続くと、その次から大きく登る。まあまあ・外しで元に戻る', () => {
    const s = createGame(4, 0, 6);
    for (let i = 0; i < 3; i++) grab(s);
    expect(s.hold.height).toBe(GREAT_M * 3);
    grab(s);
    expect(s.hold.height).toBe(GREAT_M * 3 + COMBO_M);
    grab(s, s.good - 0.01);
    expect(s.combo).toBe(0);
    swingTo(s);
    expect(grabHeight(s, 'great')).toBe(s.hold.height + GREAT_M);
  });
});

describe('外したとき', () => {
  it('少しずり落ちて、同じ側から続く', () => {
    const s = createGame(0, 0, 6);
    grab(s);
    const side = s.hold.side;
    grab(s, s.good + 0.05);
    expect(s.mode).toBe('slip');
    expect(s.hold).toEqual({ height: GREAT_M - SLIP_M, side });
  });
  it('ふもと・着いた⛺ より下には落ちない', () => {
    for (let camp = 0; camp <= CAMPS; camp++) {
      const s = createGame(1, camp, 6);
      for (let i = 0; i < 5; i++) grab(s, s.period / 2);
      expect(s.hold.height).toBe(campHeight(1, camp));
    }
  });
  it('つかんだ直後の 2 度押し・ずり落ちている間・左右同時のタップは数えない', () => {
    const s = createGame(0, 0, 6);
    grab(s);
    expect(tap(s, 1)).toBeNull();
    expect(tap(s, -1)).toBeNull();
    expect(s.hold.height).toBe(GREAT_M);
    grab(s, s.good + 0.05);
    expect(tap(s, 1)).toBeNull();
    expect(s.hold.height).toBe(GREAT_M - SLIP_M);
  });
  it('待っているだけなら落ちない', () => {
    const s = createGame(0, 1, 6);
    for (let i = 0; i < 3600; i++) step(s, DT);
    expect(s.hold.height).toBe(campHeight(0, 1));
    expect(s.mode).toBe('swing');
  });
});

// 乱数（種で決まる）
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
// 目あての瞬間から sigma くらいずれてタップする子ども。登りきるまでの秒数を返す
function climb(age: number, mountain: number, spread: number, seed: number): { seconds: number; events: GameEvent[] } {
  const s = createGame(mountain, 0, age);
  const random = rng(seed);
  const events: GameEvent[] = [];
  let seconds = 0;
  let aim = (random() * 2 - 1) * spread;
  while (s.mode !== 'summit' && seconds < 600) {
    if (s.mode === 'swing' && s.t >= s.period / 2 + aim) {
      tap(s, other(s));
      aim = (random() * 2 - 1) * spread;
    }
    events.push(...step(s, DT));
    seconds += DT;
  }
  return { seconds, events };
}

describe('全部の年齢・山', () => {
  const ages = [3, 6, 9];
  it('少しずれる子でも登りきれて、1 つ 25 秒〜2 分半', () => {
    for (const age of ages) for (let m = 0; m < MOUNTAINS.length; m++) for (let seed = 1; seed <= 10; seed++) {
      const { good } = createGame(m, 0, age);
      const { seconds, events } = climb(age, m, good * 1.1, seed);
      expect(events).toEqual(['camp', 'camp', 'summit']);
      expect(seconds).toBeGreaterThan(25);
      expect(seconds).toBeLessThan(150);
    }
  });
  it('年齢が上がるほど・高い山ほど速い', () => {
    const p = (m: number, age: number) => createGame(m, 0, age).period;
    expect(p(0, 4)).toBeGreaterThan(p(0, 6));
    expect(p(0, 6)).toBeGreaterThan(p(0, 7));
    for (let m = 1; m < MOUNTAINS.length; m++) expect(p(m, 6)).toBeLessThan(p(m - 1, 6));
  });
  it('連打（片側・両側・交互）では登れない', () => {
    for (const age of ages) for (let m = 0; m < MOUNTAINS.length; m++) for (const every of [3, 6, 9]) for (const way of ['both', 'alternate', 'right']) {
      const s = createGame(m, 0, age);
      for (let i = 0; i < 60 * 60; i++) {
        if (i % every === 0) {
          if (way !== 'right') tap(s, way === 'both' || (i / every) % 2 ? -1 : 1);
          if (way !== 'alternate') tap(s, 1);
        }
        step(s, DT);
      }
      expect(s.hold.height).toBeLessThan(campHeight(m, 1));
    }
  });
  it('頂上の高さは越えず、着いたあとのタップは数えない', () => {
    const s = createGame(0, CAMPS, 6);
    const events: GameEvent[] = [];
    while (s.hold.height < s.goal) grab(s);
    expect(s.hold.height).toBe(s.goal);
    while (s.mode !== 'summit') events.push(...step(s, DT));
    expect(events).toEqual(['summit']);
    expect(tap(s, 1)).toBeNull();
    expect(step(s, DT)).toEqual([]);
  });
  it('大きな dt でも飛ばない', () => {
    const s = createGame(0, 0, 6);
    step(s, 10);
    expect(s.t).toBe(MAX_DT);
  });
});
