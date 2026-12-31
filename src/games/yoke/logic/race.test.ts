import { describe, expect, it } from 'vitest';
import { MAX_OBSTACLE_H, PLAYER_BOUNDS, PLAYER_HIT_R, PLAYER_W, ROW_JITTER, SIZES, STAGE_SECONDS, WORLDS } from './config';
import { createCourse, createRace, Level, progressOf, Race, RACE_GAP, stepRace, STUN_SECONDS } from './race';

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
const race = (world = 0, seed = 1, levels: [Level, Level] = ['hard', 'hard']) =>
  createRace(createCourse(world, seeded(seed)), levels);
function steer(r: Race, i: number, y: number) {
  const { s } = r.racers[i];
  const half = MAX_OBSTACLE_H / 2 + ROW_JITTER + PLAYER_HIT_R;
  const next = s.rows.filter(row => row.y - half < s.player.y).sort((a, b) => b.y - a.y)[0];
  s.target = { x: next ? next.gapX : s.player.x, y };
}
function run(r: Race, ys: [number, number], seconds = 120): string[] {
  const events: string[] = [];
  for (let t = 0; t < seconds && r.winner === null; t += DT) {
    ys.forEach((y, i) => steer(r, i, y));
    stepRace(r, DT).forEach((list, i) => list.forEach(e => events.push(`${i}:${e}`)));
  }
  return events;
}
const finishBoth = (r: Race, ys: [number, number]) => {
  for (let t = 0; t < 120 && r.racers.some(x => x.finish === null); t += DT) {
    ys.forEach((y, i) => steer(r, i, y));
    stepRace(r, DT);
  }
};

describe('ふたりで きょうそう', () => {
  it('上にいるほうが早くゴールする', () => {
    const r = race();
    finishBoth(r, [PLAYER_BOUNDS.minY, PLAYER_BOUNDS.maxY]);
    expect(r.winner).toBe(0);
    expect(r.racers[0].finish!).toBeLessThan(r.racers[1].finish! * 0.75);
  });
  it('ふつうの位置で約 30 秒', () => {
    const r = race();
    finishBoth(r, [640, 640]);
    expect(Math.abs(r.racers[0].finish! - STAGE_SECONDS)).toBeLessThan(2);
  });
  it('同時なら引き分け', () => {
    const r = race();
    finishBoth(r, [600, 600]);
    expect(r.winner).toBe('draw');
  });
  it('ぶつかると 1.5 秒止まり、その場から続く', () => {
    const r = race();
    const { s } = r.racers[0];
    s.obstacles.push({ kind: 'rock', x: s.player.x, y: s.player.y, variant: 0 });
    expect(stepRace(r, DT)[0]).toEqual(['hit']);
    const dist = s.dist;
    s.target.x = 100;
    for (let t = 0; t < STUN_SECONDS - 0.1; t += DT) stepRace(r, DT);
    expect([s.dist, s.player.x]).toEqual([dist, 300]);
    expect(r.racers[1].s.dist).toBeGreaterThan(dist + 100);
    for (let t = 0; t < 0.3; t += DT) stepRace(r, DT);
    expect(s.dist).toBeGreaterThan(dist);
    s.obstacles.push({ kind: 'rock', x: s.player.x, y: s.player.y, variant: 0 });
    expect(stepRace(r, DT)[0]).toEqual([]); // 動き出してすぐは当たらない
  });
  it('進みぐあいは 0 から 1 へ。ゴールしたら 1', () => {
    const r = race();
    expect(progressOf(r, 0)).toBeCloseTo(0);
    finishBoth(r, [500, 700]);
    expect(progressOf(r, 0)).toBe(1);
  });
  it('2 人とも同じ並び。やさしい側は、そこから数だけ減る', () => {
    const r = race(2, 3, ['easy', 'hard']);
    const key = (o: { x: number; kind: string }) => `${o.kind}${o.x}`;
    const seen = [new Set<string>(), new Set<string>()];
    for (let t = 0; t < 20; t += DT) {
      stepRace(r, DT);
      r.racers.forEach((x, i) => { x.graceLeft = 9; x.s.obstacles.forEach(o => seen[i].add(key(o))); });
    }
    expect(seen[0].size).toBeGreaterThan(5);
    expect(seen[0].size).toBeLessThan(seen[1].size * 0.7);
    for (const k of seen[0]) expect(seen[1].has(k)).toBe(true);
  });
  it('いちばん速い位置でも、遅い位置でも、必ずよけられる（全世界）', () => {
    expect(RACE_GAP).toBeGreaterThanOrEqual(PLAYER_W * 2);
    let ufos = 0;
    WORLDS.forEach((_, world) => {
      for (let seed = 0; seed < 40; seed++) {
        const r = race(world, seed);
        ufos += r.course.ufos.length;
        for (const u of r.course.ufos) expect(u.lanes).toHaveLength(3);
        for (const row of r.course.rows) for (const o of row.obstacles) {
          expect(Math.abs(o.x - row.gapX) - SIZES[o.kind].w / 2).toBeGreaterThanOrEqual(RACE_GAP / 2 - 0.01);
        }
        const events = run(r, [PLAYER_BOUNDS.minY, seed % 2 ? PLAYER_BOUNDS.maxY : 580]);
        expect(events.filter(e => e.endsWith('hit')), `world ${world} seed ${seed}`).toEqual([]);
      }
    });
    expect(ufos).toBeGreaterThan(80);
  }, 60000);
});
