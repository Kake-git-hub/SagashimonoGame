import { describe, expect, it } from 'vitest';
import { GameState } from '../types';
import { BODY_Y, COURSES, GRAVITY, ITEM_KINDS, JUMP_V, REACH, RUN_SECONDS } from './config';
import { countItems, createGame, groundY, jump, step } from './engine';

const DT = 1 / 60;
const AGES = [3, 6, 9];
const APEX = JUMP_V / GRAVITY;

// 次のアイテムの真下で、ちょうどいちばん高くなるように跳ぶロボット。late 秒だけ遅れる（早まる）
function play(s: GameState, late: () => number): GameState {
  const plan = s.items.map(item => {
    const high = item.y - groundY(s, item.x) > BODY_Y + REACH + 128;
    const at = item.x / s.speed + late();
    return high ? [at - APEX * 1.75, at - APEX * 0.8] : [at - APEX];
  }).flat().sort((a, b) => a - b);
  let time = 0;
  while (s.mode === 'run' && time < 120) {
    while (plan.length && plan[0] <= time) { plan.shift(); jump(s); }
    step(s, DT);
    time += DT;
  }
  return s;
}

// 決まった乱数（毎回同じ結果にする）
function seeded(seed: number): () => number {
  let n = seed;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}

describe('こびとげーむの進行', () => {
  for (const { id } of COURSES) for (const age of AGES) {
    it(`${id} / ${age}さい: 全部取れる・少しずれても 8 割取れる・押さなくてもゴールに着く`, () => {
      for (let seed = 1; seed <= 10; seed++) {
        const s = play(createGame(id, age, seeded(seed)), () => 0);
        expect(s.got.length).toBe(s.items.length);
        const random = seeded(seed + 100);
        const sloppy = play(createGame(id, age, seeded(seed)), () => (random() - 0.5) * 0.3);
        expect(sloppy.got.length / sloppy.items.length).toBeGreaterThan(0.8);
      }
      const idle = play({ ...createGame(id, age, seeded(1)) }, () => 999);
      expect(idle.mode).toBe('goal');
      expect(idle.got).toEqual([]);
    });
  }

  it('1 回は約 1 分で、3 種類とも出て、数はちょうどよい', () => {
    for (const { id } of COURSES) for (const age of AGES) {
      const s = createGame(id, age, seeded(3));
      expect(s.length / s.speed).toBeCloseTo(RUN_SECONDS);
      expect(s.items.length).toBeGreaterThanOrEqual(20);
      expect(s.items.length).toBeLessThanOrEqual(40);
      const counts = countItems(s.items.map(i => i.kind));
      for (const kind of ITEM_KINDS) expect(counts[kind]).toBeGreaterThan(2);
      expect(s.items.at(-1)!.x).toBeLessThan(s.length - s.speed);
    }
  });

  it('空中で跳べるのは、あと 1 回だけ。着地すると、また跳べる', () => {
    const s = createGame('sougen', 6, seeded(1));
    expect(jump(s)).toBe(true);
    step(s, DT);
    expect(s.grounded).toBe(false);
    expect(jump(s)).toBe(true);
    expect(jump(s)).toBe(false);
    for (let i = 0; i < 120; i++) step(s, DT);
    expect(s.grounded).toBe(true);
    expect(jump(s)).toBe(true);
  });

  it('着地の直前のタップは、着地したときに跳ぶ', () => {
    const s = createGame('sougen', 6, seeded(1));
    jump(s); step(s, DT); jump(s);
    while (s.y - groundY(s, s.x) > 25 || s.vy > 0) step(s, DT);
    jump(s);
    for (let i = 0; i < 9; i++) step(s, DT);
    expect(s.grounded).toBe(false);
    expect(s.jumps).toBe(1);
  });

  it('長い間が空いても、大きく飛ばない', () => {
    const s = createGame('yama', 6, seeded(1));
    step(s, 30);
    expect(s.x).toBeLessThan(s.speed * 0.1);
  });

  it('地面は切れ目なくつながり、地面より下にもぐらない', () => {
    for (const { id } of COURSES) {
      const s = createGame(id, 9, seeded(2));
      for (let x = -500; x < s.length + 800; x += 5) {
        expect(Math.abs(groundY(s, x + 5) - groundY(s, x))).toBeLessThan(8);
      }
      while (s.mode === 'run') {
        jump(s);
        step(s, DT);
        expect(s.y).toBeGreaterThanOrEqual(groundY(s, s.x) - 0.001);
      }
    }
  });

  it('ゴールのあとは、タップしても跳ばず、進まない', () => {
    const s = play(createGame('sougen', 6, seeded(1)), () => 999);
    expect(jump(s)).toBe(false);
    const { x } = s;
    expect(step(s, DT)).toEqual([]);
    expect(s.x).toBe(x);
  });
});
