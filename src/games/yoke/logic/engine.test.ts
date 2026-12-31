import { describe, expect, it } from 'vitest';
import { GameEvent, GameState, YokeProgress } from '../types';
import { closeGift, createGame, leaveRest, retry, selectItem, step, toProgress, flap } from './engine';
import {
  FLY_SECONDS, MAX_OBSTACLE_H, PLAYER_BOUNDS, PLAYER_HIT_R, PLAYER_SPEED, PLAYER_START, PLAYER_W, ROW_JITTER, SHOES_SPEED, SIZES, STAGE_SECONDS, tuningFor,
} from './config';

const DT = 1 / 60;
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const game = (p: Partial<YokeProgress> = {}, age = 6) =>
  createGame({ progress: { stars: 0, saveStage: 0, item: null, ...p }, age });

// すき間をたどるロボット
function steer(s: GameState, stepOnPad: boolean) {
  const half = MAX_OBSTACLE_H / 2 + ROW_JITTER + PLAYER_HIT_R;
  const next = s.rows.filter(r => r.y - half < s.player.y).sort((a, b) => b.y - a.y)[0];
  if (next) s.target.x = next.gapX;
  else if (s.pad && !s.pad.used) s.target.x = stepOnPad ? s.pad.x : 600 - s.pad.x;
}
// 休憩かステージの切り替わりまで進める
function playStage(s: GameState, rng: () => number, stepOnPad: boolean): GameEvent[] {
  const events: GameEvent[] = [];
  const from = s.stage;
  for (let i = 0; i < 60 * 60; i++) {
    steer(s, stepOnPad);
    events.push(...step(s, DT, rng));
    if (s.mode !== 'run') return events;
    if (s.stage !== from && !s.pad) return events;
  }
  throw new Error('ステージが終わらない');
}
function crash(s: GameState, rng = seeded(1)): GameEvent[] {
  s.obstacles.push({ kind: 'rock', x: s.player.x, y: s.player.y, variant: 0 });
  return step(s, DT, rng);
}

describe('休憩ゾーンと戻り先', () => {
  it('1 つも踏んでいなければ最初から', () => {
    const s = game();
    playStage(s, seeded(1), false);
    expect(s.stage).toBe(1);
    expect(crash(s)).toEqual(['hit']);
    retry(s);
    expect([s.stage, s.mode, s.obstacles.length]).toEqual([0, 'run', 0]);
  });
  it('踏みのがしたら、最後に踏んだ休憩から', () => {
    const s = game();
    const rng = seeded(2);
    expect(playStage(s, rng, true)).toEqual(['star', 'rest']);
    expect(toProgress(s)).toMatchObject({ saveStage: 1, stars: 1 });
    leaveRest(s);
    expect(playStage(s, rng, false)).toEqual(['star']);
    expect(s.stage).toBe(2);
    crash(s);
    retry(s);
    expect(s.stage).toBe(1);
    expect(s.stars).toBe(2);
  });
  it('休憩中は何も動かない', () => {
    const s = game();
    playStage(s, seeded(3), true);
    const before = structuredClone(s);
    expect(step(s, DT, seeded(3))).toEqual([]);
    expect(s).toEqual(before);
  });
  it('1 ステージは約 40 秒', () => {
    for (const age of [3, 6, 9]) for (const stage of [0, 15]) {
      const s = game({ saveStage: stage }, age);
      const rng = seeded(4);
      let n = 0;
      while (s.stage === stage && s.mode === 'run') { steer(s, false); step(s, DT, rng); n++; }
      expect(Math.abs(n * DT - STAGE_SECONDS)).toBeLessThan(2);
    }
  });
});

describe('星とアイテム', () => {
  it('10 個目: 星 → お祝い → 休憩 の順。アイテムは自動で選ばれ、セーブも残る', () => {
    const s = game({ stars: 9 });
    expect(playStage(s, seeded(5), true)).toEqual(['star', 'gift', 'rest']);
    expect([s.mode, s.gift]).toEqual(['gift', 'shoes']);
    expect(toProgress(s)).toEqual({ stars: 10, saveStage: 1, item: 'shoes' });
    closeGift(s);
    expect(s.mode).toBe('rest');
  });
  it('20・30 個目、踏まなくてももらえて、すぐ使える', () => {
    for (const [stars, item, uses] of [[19, 'wings', 1], [29, 'hammer', 3]] as const) {
      const s = game({ stars });
      expect(playStage(s, seeded(6), false)).toEqual(['star', 'gift']);
      expect([s.item, s.uses]).toEqual([item, uses]);
      closeGift(s);
      expect(s.mode).toBe('run');
    }
  });
  it('31 個目からは星だけ', () => {
    expect(playStage(game({ stars: 30 }), seeded(7), false)).toEqual(['star']);
  });
  it('くつは速い', () => {
    const run = (s: GameState) => { s.target.x = 560; const x = s.player.x; step(s, DT, seeded(1)); return s.player.x - x; };
    expect(run(game())).toBeCloseTo(PLAYER_SPEED * DT);
    expect(run(game({ stars: 10, item: 'shoes' }))).toBeCloseTo(SHOES_SPEED * DT);
  });
  it('はね: 4 秒ぶつからず、1 回だけ。戻ると回復する', () => {
    const s = game({ stars: 20, item: 'wings' });
    expect(flap(s)).toBe(true);
    expect(flap(s)).toBe(false);
    expect(crash(s)).toEqual([]);
    s.obstacles = [];
    for (let t = 0; t < FLY_SECONDS + 0.5; t += DT) step(s, DT, seeded(1));
    s.obstacles = [];
    expect(crash(s)).toEqual([]); // 切れた直後の 1 秒
    s.obstacles = [];
    for (let t = 0; t < 1; t += DT) step(s, DT, seeded(1));
    s.obstacles = [];
    expect(flap(s)).toBe(false);
    expect(crash(s)).toEqual(['hit']);
    retry(s);
    expect(flap(s)).toBe(true);
  });
  it('ハンマー: 3 回こわして、4 回目で戻る', () => {
    const s = game({ stars: 30, item: 'hammer' });
    for (let i = 0; i < 3; i++) {
      expect(crash(s)).toEqual(['break']);
      expect(s.obstacles).toHaveLength(0);
      expect(crash(s)).toEqual([]); // 直後はぶつからない
      s.obstacles = [];
      s.graceLeft = 0;
    }
    expect(crash(s)).toEqual(['hit']);
  });
  it('ビームも 1 回分で防ぐ', () => {
    const s = game({ stars: 30, item: 'hammer' });
    s.ufo = { x: s.player.x, age: 1.7 };
    expect(step(s, DT, seeded(1))).toEqual(['break']);
    for (let i = 0; i < 50; i++) step(s, DT, seeded(1));
    expect(s.uses).toBe(2);
  });
  it('予告のあいだのビームには当たらない', () => {
    const s = game();
    s.ufo = { x: s.player.x, age: 1 };
    expect(step(s, DT, seeded(1))).toEqual([]);
  });
  it('持っていないアイテムは選べない。休憩で替えると満タン', () => {
    const s = game({ stars: 30, item: 'hammer' });
    crash(s);
    playStage(s, seeded(8), true);
    expect(s.uses).toBe(3);
    selectItem(s, 'wings');
    expect([s.item, s.uses]).toEqual(['wings', 1]);
    const t = game({ stars: 10 });
    selectItem(t, 'hammer');
    expect(t.item).toBeNull();
  });
});

describe('公平さ', () => {
  it('長く止まっていても、1 コマで進むのは少しだけ', () => {
    const s = game();
    step(s, 30, seeded(1));
    expect(s.time).toBeLessThanOrEqual(0.05);
  });
  it('はじめの 2 秒は、遊ぶ場所に何も来ない', () => {
    for (const age of [3, 6, 9]) for (const stage of [0, 4, 19]) {
      const s = game({ saveStage: stage }, age);
      for (let t = 0; t < 1.95; t += DT) step(s, DT, seeded(9));
      for (const o of s.obstacles) expect(o.y + SIZES[o.kind].h / 2).toBeLessThanOrEqual(0);
      expect(s.ufo).toBeNull();
    }
  });
  it('通りすぎた休憩を追いかけて踏んでも、列が重ならず、すすむのあと 2 秒は何も来ない', () => {
    for (const age of [3, 6, 9]) {
      const s = game({}, age);
      const rng = seeded(11);
      s.player.y = s.target.y = PLAYER_BOUNDS.minY;
      while (s.stage === 0 && s.mode === 'run') { steer(s, false); step(s, DT, rng); }
      while (s.pad!.y < 520 && s.mode === 'run') { steer(s, false); step(s, DT, rng); }
      expect(s.mode).toBe('run');
      while (s.mode === 'run') { s.target = { x: s.pad!.x, y: s.pad!.y + 40 }; step(s, DT, rng); }
      expect(s.mode).toBe('rest');
      leaveRest(s);
      for (let t = 0; t < 1.95; t += DT) step(s, DT, rng);
      for (const o of s.obstacles) expect(o.y + SIZES[o.kind].h / 2).toBeLessThanOrEqual(0);
      for (let i = 0; i < 300; i++) { steer(s, false); step(s, DT, rng); }
      expect(s.rows.length).toBeGreaterThan(1);
      s.rows.slice(1).forEach((r, i) => expect(s.rows[i].y - r.y).toBeGreaterThan(tuningFor(age, 1).spacing - 10));
    }
  });
  it.each([PLAYER_BOUNDS.minY, 520, PLAYER_START.y, PLAYER_BOUNDS.maxY])('高さ %i でも、くつなしで必ずよけられる。すき間は幅の 2 倍以上（全年齢・4 周）', y => {
    let ufos = 0;
    for (const age of [3, 6, 9]) for (let stage = 0; stage < 20; stage++) for (let seed = 0; seed < 12; seed++) {
      const s = game({ saveStage: stage }, age);
      const rng = seeded(seed * 1000 + stage);
      s.player.y = s.target.y = y;
      const gap = tuningFor(age, stage).gap;
      expect(gap).toBeGreaterThanOrEqual(PLAYER_W * 2);
      let had = false;
      while (s.stage === stage && s.mode === 'run') {
        steer(s, false);
        step(s, DT, rng);
        if (s.ufo && !had) ufos++;
        had = s.ufo !== null;
        for (const o of s.obstacles) {
          if (o.y > -300) continue; // 出てすぐの列だけ見れば足りる
          const row = s.rows.find(r => Math.abs(r.y - o.y) <= ROW_JITTER + 0.01)!;
          expect(Math.abs(o.x - row.gapX) - SIZES[o.kind].w / 2).toBeGreaterThanOrEqual(gap / 2 - 0.01);
        }
      }
      expect(s.mode, `age ${age} stage ${stage} seed ${seed}`).toBe('run');
    }
    expect(ufos).toBeGreaterThan(100);
  }, 60000);
  it('じっとしていると、いつかぶつかる', () => {
    let hits = 0;
    for (let seed = 0; seed < 20; seed++) {
      const s = game();
      const rng = seeded(seed);
      while (s.stage === 0 && s.mode === 'run') step(s, DT, rng);
      if (s.mode === 'hit') hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(18);
  });
});
