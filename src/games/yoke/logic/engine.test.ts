import { describe, expect, it } from 'vitest';
import { GameEvent, GameState, ItemId, YokeProgress } from '../types';
import { activate, createGame, leaveRest, retry, startRun, step, toProgress } from './engine';
import {
  GUARD_SECONDS, MAX_OBSTACLE_H, PLAYER_BOUNDS, PLAYER_HIT_R, PLAYER_SPEED, PLAYER_START, PLAYER_W, ROW_JITTER, SHOES_SPEED, SIZES, STAGE_SECONDS, tuningFor,
} from './config';
import { EMPTY_BAG, exchange } from './items';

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
  createGame({ progress: { stars: 0, saveStage: 0, item: null, bag: EMPTY_BAG, ...p }, age });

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
  it('1 ステージは約 20 秒', () => {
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
  const holding = (item: ItemId) => {
    const s = game({ stars: 99 });
    Object.assign(s, exchange(s, item));
    return s;
  };
  const wait = (s: GameState, seconds: number) => {
    for (let t = 0; t < seconds - DT / 2; t += DT) { step(s, DT, seeded(1)); s.obstacles = []; }
  };
  it('ステージを抜けるたびに 1 個。40 をこえても増える', () => {
    const s = game({ stars: 40 });
    expect(playStage(s, seeded(5), true)).toEqual(['star', 'rest']);
    expect(s.stars).toBe(41);
  });
  it('じゅう: 当てて 3 回こわすと、なくなる。外れても減らない', () => {
    const s = holding('gun');
    expect(activate(s)).toBe(true);
    expect(activate(s)).toBe(false); // 1 発ずつ
    wait(s, 1);
    expect([s.shot, s.bag.gun]).toEqual([null, 3]);
    for (let i = 2; i >= 0; i--) {
      s.obstacles.push({ kind: 'rock', x: s.player.x, y: 300, variant: 0 });
      expect(activate(s)).toBe(true);
      const events: GameEvent[] = [];
      for (let k = 0; k < 30; k++) events.push(...step(s, DT, seeded(1)));
      expect(events).toEqual(['break']);
      expect(s.obstacles.filter(o => o.y > 0)).toHaveLength(0);
      expect(s.bag.gun).toBe(i);
    }
    expect([s.item, activate(s)]).toEqual([null, false]);
  });
  it('じゅうで宇宙船もこわせる（ビームも止まる）', () => {
    const s = holding('gun');
    s.ufos = [{ x: s.player.x, age: 0.7 }];
    activate(s);
    const events: GameEvent[] = [];
    for (let k = 0; k < 60; k++) events.push(...step(s, DT, seeded(1)));
    expect(events).toEqual(['break']);
    expect(s.ufos).toEqual([]);
  });
  it('宇宙船は 3 体いっしょに出る。じゅうで 1 体こわしても、残りはいる', () => {
    const s = holding('gun');
    s.ufos = [{ x: 100, age: 0.7 }, { x: s.player.x, age: 0.7 }, { x: 500, age: 0.7 }];
    activate(s);
    for (let k = 0; k < 40; k++) step(s, DT, seeded(1));
    expect(s.ufos.map(u => u.x)).toEqual([100, 500]);
  });
  it('くつは速い', () => {
    const run = (s: GameState) => { s.target.x = 560; const x = s.player.x; step(s, DT, seeded(1)); return s.player.x - x; };
    expect(run(game())).toBeCloseTo(PLAYER_SPEED * DT);
    expect(run(holding('shoes'))).toBeCloseTo(SHOES_SPEED * DT);
  });
  it('たて: 構えている 0.5 秒だけ弾く。下ろして 1 秒は構えられない。何度でも使える', () => {
    const s = holding('shield');
    for (let i = 0; i < 5; i++) {
      expect(activate(s)).toBe(true);
      expect(crash(s)).toEqual(['guard']);
      expect([s.obstacles.length, s.flung.length > 0]).toEqual([0, true]);
      wait(s, GUARD_SECONDS);
      expect(activate(s)).toBe(false);
      wait(s, 1.05);
    }
    activate(s);
    wait(s, GUARD_SECONDS + 0.05);
    expect(crash(s)).toEqual(['hit']); // 早すぎた
    retry(s);
    expect(s.item).toBe('shield');
  });
  it('たてでビームも弾く（撃ち終わるまで当たらない）', () => {
    const s = holding('shield');
    s.ufos = [{ x: s.player.x, age: 1.4 }];
    activate(s);
    const events: GameEvent[] = [];
    for (let i = 0; i < 60; i++) events.push(...step(s, DT, seeded(1)));
    expect(events).toEqual(['guard']);
  });
  it('とうめい: 20 秒だけ当たっても平気。1 回でなくなる', () => {
    const s = holding('ghost');
    expect(activate(s)).toBe(true);
    expect([s.item, s.bag.ghost, activate(s)]).toEqual([null, 0, false]);
    for (let t = 0; t < 19.9; t += DT) {
      s.obstacles = [{ kind: 'rock', x: s.player.x, y: s.player.y, variant: 0 }];
      expect(step(s, DT, seeded(1))).toEqual([]);
    }
    s.obstacles = [];
    wait(s, 1.3);
    expect(crash(s)).toEqual(['hit']);
  });
  it('とうめいは、休憩しても残り時間が続く', () => {
    const s = holding('ghost');
    s.time = 30;
    s.nextRowIn = 9999;
    activate(s);
    s.pad = { x: s.player.x, y: s.player.y, nextStage: 1, passed: false, used: false };
    step(s, DT, seeded(1));
    expect(s.mode).toBe('rest');
    leaveRest(s);
    expect(s.ghostLeft).toBeGreaterThan(19);
  });
  it('予告のあいだのビームには当たらない', () => {
    const s = game();
    s.ufos = [{ x: s.player.x, age: 1 }];
    expect(step(s, DT, seeded(1))).toEqual([]);
  });
  it('ぶつかっても、星と残りのアイテムはなくならない', () => {
    const s = holding('gun');
    s.stars = 7;
    crash(s);
    retry(s);
    expect(toProgress(s)).toMatchObject({ stars: 7, item: 'gun', bag: { gun: 3 } });
  });
});

describe('レベル', () => {
  it('ステージが 1 つ進むごとに速くなり、上限で止まる', () => {
    for (const [age, max] of [[3, 1.6], [6, 1.8], [9, 2]]) {
      const speed = (stage: number) => tuningFor(age, stage).speed;
      for (let stage = 1; stage <= 10; stage++) expect(speed(stage)).toBeGreaterThan(speed(stage - 1) * 1.03);
      expect(speed(17)).toBeCloseTo(speed(0) * max);
      expect(speed(500)).toBeCloseTo(speed(0) * max);
    }
  });
  it('次のステージに入ると、実際に速く流れる', () => {
    const s = game();
    const moved = () => { const d = s.dist; step(s, DT, seeded(1)); return s.dist - d; };
    const first = moved();
    playStage(s, seeded(1), false);
    expect(moved()).toBeCloseTo(first * 1.06);
  });
});

describe('計算', () => {
  const mathGame = (age = 9, saveStage = 0, mathLevel = 4) =>
    createGame({ progress: { stars: 0, saveStage, item: null, bag: EMPTY_BAG }, age, mathLevel });
  const begin = (s: GameState, rng: () => number) => { step(s, DT, rng); expect(s.mode).toBe('quiz'); startRun(s); };

  it('ステージのはじめに問題を出して止まる。休憩を踏まずに通りぬけても、次の問題が出る', () => {
    const s = mathGame();
    const rng = seeded(1);
    step(s, DT, rng);
    const before = structuredClone(s);
    step(s, DT, rng);
    expect(s).toEqual(before);
    startRun(s);
    const first = s.problem;
    expect(playStage(s, rng, false)).toEqual(['correct']);
    expect([s.stage, s.mode, s.stars]).toEqual([1, 'quiz', 1]);
    expect(s.problem).not.toEqual(first);
  });
  it('休憩を踏むと、すすむのあとに次の問題', () => {
    const s = mathGame();
    const rng = seeded(2);
    begin(s, rng);
    expect(playStage(s, rng, true)).toEqual(['correct', 'rest']);
    leaveRest(s);
    begin(s, rng);
    expect(s.answered).toBeNull();
  });
  it('通りすぎた休憩を追いかけて踏んでも、問題は 1 回だけ', () => {
    const s = mathGame();
    const rng = seeded(3);
    begin(s, rng);
    playStage(s, rng, false);
    startRun(s);
    const { problem } = s;
    s.pad!.y = s.player.y;
    s.player.x = s.pad!.x;
    step(s, DT, rng);
    expect(s.mode).toBe('rest');
    leaveRest(s);
    step(s, DT, rng);
    expect([s.mode, s.problem]).toEqual(['run', problem]);
  });
  it('ちがう数字は、星なしでそのまま進む。もう数字は出ない', () => {
    const s = mathGame();
    const rng = seeded(4);
    begin(s, rng);
    while (s.numbers.length === 0) { steer(s, false); step(s, DT, rng); }
    s.numbers = [{ value: s.problem!.choices[1], x: s.player.x, y: s.player.y }];
    expect(step(s, DT, rng)).toEqual(['wrong']);
    expect([s.stars, s.mode, s.answered]).toEqual([0, 'run', 'wrong']);
    while (s.mode === 'run') { steer(s, false); step(s, DT, rng); expect(s.numbers).toEqual([]); }
    expect([s.mode, s.stage, s.stars]).toEqual(['quiz', 1, 0]);
  });
  it('ぶつかったら、新しい問題から', () => {
    const s = mathGame();
    const rng = seeded(5);
    begin(s, rng);
    const { problem } = s;
    expect(crash(s)).toEqual(['hit']);
    retry(s);
    begin(s, rng);
    expect(s.problem).not.toEqual(problem);
  });
  it.each([PLAYER_BOUNDS.minY, PLAYER_START.y, PLAYER_BOUNDS.maxY])('高さ %i でも、ぶつからずに必ず答えを取れる。取りのがしても 2 回は出る', y => {
    for (const [age, level] of [[3, 1], [6, 2], [9, 5]]) for (let stage = 0; stage < 20; stage++) for (let seed = 0; seed < (stage % 5 === 4 ? 24 : 8); seed++) {
      const rng = seeded(seed * 1000 + stage);
      const s = mathGame(age, stage, level);
      begin(s, rng);
      s.player.y = s.target.y = y;
      const events: GameEvent[] = [];
      while (s.mode === 'run') {
        steer(s, false);
        events.push(...step(s, DT, rng));
        for (const n of s.numbers) {
          expect(n.x >= 38 && n.x <= 562).toBe(true);
          for (const m of s.numbers) if (m !== n && Math.abs(m.y - n.y) < 1) expect(Math.abs(m.x - n.x)).toBeGreaterThan(149);
        }
      }
      expect([s.mode, events], `age ${age} stage ${stage} seed ${seed}`).toEqual(['quiz', ['correct']]);
    }
    for (const age of [3, 6, 9]) for (const stage of [0, 4, 19]) {
      const s = mathGame(age, stage);
      const rng = seeded(stage);
      begin(s, rng);
      let shown = 0;
      while (s.mode === 'run') { steer(s, false); if (s.numbers.length) { shown++; s.numbers = []; } step(s, DT, rng); }
      expect(shown).toBeGreaterThanOrEqual(2);
    }
  }, 60000);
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
      expect(s.ufos).toEqual([]);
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
    for (const age of [3, 6, 9]) for (let stage = 0; stage < 20; stage++) for (let seed = 0; seed < (stage % 5 === 4 ? 40 : 12); seed++) {
      const s = game({ saveStage: stage }, age);
      const rng = seeded(seed * 1000 + stage);
      s.player.y = s.target.y = y;
      const gap = tuningFor(age, stage).gap;
      expect(gap).toBeGreaterThanOrEqual(PLAYER_W * 2);
      let had = false;
      while (s.stage === stage && s.mode === 'run') {
        steer(s, false);
        step(s, DT, rng);
        if (s.ufos.length > 0 && !had) {
          ufos++;
          const xs = s.ufos.map(u => u.x).sort((a, b) => a - b);
          expect(xs).toHaveLength(3);
          expect(Math.min(xs[1] - xs[0], xs[2] - xs[1])).toBeGreaterThanOrEqual(99.9);
        }
        had = s.ufos.length > 0;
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
