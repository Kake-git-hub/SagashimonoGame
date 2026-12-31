/**
 * ふたりで きょうそう（DOM に依存しない）
 * - コースは競争のはじめに 1 本だけ作り、2 人が同じものを走る。位置はすべて「進んだ距離」で決める
 * - 画面の上にいるほど速く流れる。いちばん速い位置でも間に合うように、すき間を並べる
 */
import { GameEvent, GameState, Obstacle } from '../types';
import {
  BEAM_HALF_W, BEAM_MARGIN, FIELD_W, GRACE_SECONDS, MAX_DT, MAX_OBSTACLE_H, PLAYER_BOUNDS, PLAYER_HIT_R, PLAYER_SPEED,
  PLAYER_START, ROW_JITTER, SIZES, SPAWN_Y, STAGE_SECONDS, UFO_BEAM, UFO_ENTER, UFO_LEAVE, UFO_WARN, WORLDS,
} from './config';
import { beamOn, createGame, movePlayer, touches } from './engine';
import { EMPTY_BAG } from './items';

export type Level = 'easy' | 'normal' | 'hard';

export const STUN_SECONDS = 1.5;
export const RACE_GAP = 135;
const BASE_SPEED = 200;
const SLOWEST = 0.8;  // いちばん下
const FASTEST = 1.5;  // いちばん上
const SPACING = 290;
const FEWER: Record<Level, number> = { easy: 2, normal: 1, hard: 0 }; // 1 列から減らす数

export interface CourseRow {
  at: number; // この距離まで進んだら出てくる
  gapX: number;
  obstacles: Obstacle[];
}

export interface Course {
  world: number;
  rows: CourseRow[];
  ufos: { at: number; x: number }[];
  goalAt: number;
}

export interface Racer {
  s: GameState; // 描画と当たり判定を 1 人用と共用する
  level: Level;
  stun: number;
  graceLeft: number;
  finish: number | null; // ゴールしたタイム（秒）
  nextRow: number;
  nextUfo: number;
}

export interface Race {
  course: Course;
  racers: [Racer, Racer];
  clock: number;
  winner: 0 | 1 | 'draw' | null;
}

export function raceSpeed(y: number): number {
  const k = (PLAYER_BOUNDS.maxY - y) / (PLAYER_BOUNDS.maxY - PLAYER_BOUNDS.minY);
  return BASE_SPEED * (SLOWEST + (FASTEST - SLOWEST) * k);
}

function createRow(at: number, lastGapX: number, world: number, rng: () => number): CourseRow {
  const free = SPACING - MAX_OBSTACLE_H - ROW_JITTER * 2 - PLAYER_HIT_R * 2;
  const reach = (free / (BASE_SPEED * FASTEST)) * PLAYER_SPEED * 0.75;
  const edge = RACE_GAP / 2 + 10;
  const lo = Math.max(edge, lastGapX - reach);
  const hi = Math.min(FIELD_W - edge, lastGapX + reach);
  const gapX = lo + rng() * (hi - lo);
  const { kinds } = WORLDS[world];
  const obstacles: Obstacle[] = [];
  const total = rng() < 0.5 ? 3 : 4;
  for (let tries = 0; obstacles.length < total && tries < 40; tries++) {
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const { w } = SIZES[kind];
    const x = w / 2 + rng() * (FIELD_W - w);
    if (Math.abs(x - gapX) < RACE_GAP / 2 + w / 2) continue;
    if (obstacles.some(o => Math.abs(o.x - x) < (SIZES[o.kind].w + w) / 2 + 6)) continue;
    obstacles.push({ kind, x, y: SPAWN_Y + (rng() * 2 - 1) * ROW_JITTER, variant: rng() });
  }
  return { at, gapX, obstacles };
}

// 宇宙船は、撃ち終わるまでに関わる列のすき間の外にだけ置く
function placeUfos(rows: CourseRow[], rng: () => number): Course['ufos'] {
  const ufos: Course['ufos'] = [];
  const travel = BASE_SPEED * FASTEST * (UFO_ENTER + UFO_WARN + UFO_BEAM);
  const end = rows[rows.length - 1].at;
  for (let at = 900; at < end;) {
    const gaps = rows
      .filter(r => r.at > at + SPAWN_Y - PLAYER_BOUNDS.maxY - SPACING && r.at < at + travel + SPAWN_Y - PLAYER_BOUNDS.minY + SPACING)
      .map(r => r.gapX);
    const left = Math.min(...gaps) - BEAM_MARGIN;
    const right = Math.max(...gaps) + BEAM_MARGIN;
    const options: number[] = [];
    if (left >= 50) options.push(50 + rng() * (left - 50));
    if (right <= FIELD_W - 50) options.push(right + rng() * (FIELD_W - 50 - right));
    if (gaps.length === 0 || options.length === 0) {
      at += 60;
      continue;
    }
    ufos.push({ at, x: options[Math.floor(rng() * options.length)] });
    at += 1100 + rng() * 400;
  }
  return ufos;
}

export function createCourse(world: number, rng: () => number): Course {
  const goalAt = STAGE_SECONDS * raceSpeed(PLAYER_START.y) + SPAWN_Y - PLAYER_START.y;
  const rows: CourseRow[] = [];
  let gapX = FIELD_W / 2;
  for (let at = 150; at < goalAt - SPACING * 1.2; at += SPACING) {
    const row = createRow(at, gapX, world, rng);
    gapX = row.gapX;
    rows.push(row);
  }
  return { world, rows, ufos: WORLDS[world].ufo ? placeUfos(rows, rng) : [], goalAt };
}

export function createRace(course: Course, levels: [Level, Level]): Race {
  const racer = (level: Level): Racer => ({
    s: createGame({ progress: { stars: 0, saveStage: course.world, item: null, bag: EMPTY_BAG }, age: 6 }),
    level,
    stun: 0,
    graceLeft: 0,
    finish: null,
    nextRow: 0,
    nextUfo: 0,
  });
  return { course, racers: [racer(levels[0]), racer(levels[1])], clock: 0, winner: null };
}

// ゴールの線の、画面での高さ
export const goalY = (race: Race, i: number): number => SPAWN_Y + race.racers[i].s.dist - race.course.goalAt;

export function progressOf(race: Race, i: number): number {
  const { s, finish } = race.racers[i];
  if (finish !== null) return 1;
  const total = PLAYER_START.y - SPAWN_Y + race.course.goalAt;
  return Math.max(0, Math.min(1, 1 - (s.player.y - goalY(race, i)) / total));
}

function stepRacer(race: Race, i: number, dt: number): GameEvent[] {
  const racer = race.racers[i];
  const { s } = racer;
  if (racer.finish !== null) return [];
  if (s.ufo) {
    s.ufo.age += dt;
    if (s.ufo.age > UFO_ENTER + UFO_WARN + UFO_BEAM + UFO_LEAVE) s.ufo = null;
  }
  if (racer.stun > 0) {
    racer.stun = Math.max(0, racer.stun - dt);
    if (racer.stun === 0) racer.graceLeft = GRACE_SECONDS;
    s.target = { ...s.player }; // 止まっている間のなぞりで、動き出しに飛ばないように
    return [];
  }
  racer.graceLeft = Math.max(0, racer.graceLeft - dt);
  s.graceLeft = racer.graceLeft; // 点滅の表示用
  movePlayer(s, dt);

  const move = raceSpeed(s.player.y) * dt;
  s.dist += move;
  for (const o of s.obstacles) o.y += move;
  for (const r of s.rows) r.y += move;
  s.obstacles = s.obstacles.filter(o => o.y < 1150);
  s.rows = s.rows.filter(r => r.y < 1150);

  const { rows, ufos } = race.course;
  while (racer.nextRow < rows.length && rows[racer.nextRow].at <= s.dist) {
    const row = rows[racer.nextRow++];
    const late = s.dist - row.at;
    s.rows.push({ y: SPAWN_Y + late, gapX: row.gapX });
    const count = Math.max(1, row.obstacles.length - FEWER[racer.level]);
    s.obstacles.push(...row.obstacles.slice(0, count).map(o => ({ ...o, y: o.y + late })));
  }
  if (racer.nextUfo < ufos.length && ufos[racer.nextUfo].at <= s.dist) s.ufo = { x: ufos[racer.nextUfo++].x, age: 0 };

  if (goalY(race, i) >= s.player.y) {
    racer.finish = race.clock;
    s.ufo = null;
    return ['star'];
  }
  if (racer.graceLeft > 0) return [];
  const { x, y } = s.player;
  const index = s.obstacles.findIndex(o => touches(o, x, y, PLAYER_HIT_R));
  const beam = beamOn(s) && Math.abs(s.ufo!.x - x) < BEAM_HALF_W + PLAYER_HIT_R;
  if (index < 0 && !beam) return [];
  if (index >= 0) s.obstacles.splice(index, 1);
  racer.stun = STUN_SECONDS;
  s.impact = { x, y };
  return ['hit'];
}

// 1 コマ進める。左右それぞれに起きたことを返す（'star' = ゴール）
export function stepRace(race: Race, elapsed: number): [GameEvent[], GameEvent[]] {
  const dt = Math.max(0, Math.min(MAX_DT, elapsed));
  race.clock += dt;
  const events: [GameEvent[], GameEvent[]] = [stepRacer(race, 0, dt), stepRacer(race, 1, dt)];
  if (race.winner === null) {
    const [a, b] = race.racers.map(r => r.finish !== null);
    if (a && b) race.winner = 'draw';
    else if (a) race.winner = 0;
    else if (b) race.winner = 1;
  }
  return events;
}
