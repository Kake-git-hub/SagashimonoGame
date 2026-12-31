/**
 * よけよけロードの進行（DOM に依存しない）
 *
 * 必ずよけられる仕組み:
 * - ものは横並びの「列」で出し、列ごとにすき間（gapX）を決める。同じ画面の列は同じ速さで流れる
 * - 次のすき間は、前の列をぬけてから くつなしで間に合う範囲で選ぶ
 * - 宇宙船のビームは、撃ち終わるまでに通るすき間の範囲の外にだけ撃つ（ufo.ts）
 */
import { shuffle } from '../../../services/quiz/random';
import { GameEvent, GameState, NumberItem, Obstacle, YokeProgress } from '../types';
import {
  FIELD_W, GHOST_SECONDS, GRACE_SECONDS, GUARD_R, GUARD_SECONDS, GUARD_WAIT_SECONDS, HIT_SCALE,
  lapOf, MAX_DT, MAX_OBSTACLE_H, NUMBER_GAP, NUMBER_R, PAD_H, PAD_W, PLAYER_BOUNDS, PLAYER_HIT_R, PLAYER_SPEED, PLAYER_START, QUIET_SECONDS,
  ROW_JITTER, SHOES_SPEED, SHOT_R, SHOT_SPEED, SIZES, SPAWN_Y, STAGE_SECONDS, Tuning, tuningFor, UFO_BEAM, UFO_ENTER,
  UFO_Y, worldOf, WORLDS,
} from './config';
import { spend } from './items';
import { makeProblem, Problem } from './math';
import { beamHits, createWave, keepOffBeams, limitToBand, moveUfos, pickLanes, WAVE_SECONDS } from './ufo';

type Rng = () => number;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// 列が流れきってから休憩ゾーンが来るまでの間
const BEFORE_PAD_SECONDS = 1.6;
const FIRST_UFO_SECONDS = 4;

// 休憩ゾーンが出てくる時刻（STAGE_SECONDS ちょうどに、いつもの位置を通りすぎるように）
const padTime = (speed: number) => STAGE_SECONDS - (PLAYER_START.y + PAD_H / 2 - SPAWN_Y) / speed;

function enterStage(s: GameState, stage: number): void {
  const { speed } = tuningFor(s.age, stage);
  s.stage = stage;
  s.time = 0;
  s.nextRowIn = Math.max(0, QUIET_SECONDS * speed + SPAWN_Y + MAX_OBSTACLE_H / 2 + ROW_JITTER);
  s.nextUfoAt = FIRST_UFO_SECONDS;
  s.rowCount = 0;
  s.numbers = [];
  s.problem = null; // 次の step で新しい問題を出す
  s.answered = null;
}

export function createGame({ progress, age, mathLevel = null }: { progress: YokeProgress; age: number; mathLevel?: number | null }): GameState {
  const s: GameState = {
    mode: 'run',
    age,
    stage: 0,
    time: 0,
    fromStage: null,
    dist: 0,
    fadeFrom: 0,
    player: { ...PLAYER_START },
    target: { ...PLAYER_START },
    obstacles: [],
    rows: [],
    nextRowIn: 0,
    lastGapX: FIELD_W / 2,
    rowCount: 0,
    mathLevel,
    problem: null,
    numbers: [],
    answered: null,
    ufos: [],
    nextUfoAt: 0,
    pad: null,
    stars: progress.stars,
    saveStage: progress.saveStage,
    item: progress.item,
    bag: progress.bag,
    shot: null,
    guardLeft: 0,
    guardWait: 0,
    ghostLeft: 0,
    flung: [],
    impact: { ...PLAYER_START },
    graceLeft: 0,
  };
  enterStage(s, progress.saveStage);
  return s;
}

export const toProgress = (s: GameState): YokeProgress => ({ stars: s.stars, saveStage: s.saveStage, item: s.item, bag: s.bag });

// 持っているアイテムのボタンを押した。使えたら true
export function activate(s: GameState): boolean {
  if (s.mode !== 'run') return false;
  switch (s.item) {
    case 'gun': // 減るのは当たったとき（3 回こわせる）。弾は 1 発ずつ
      if (s.shot) return false;
      s.shot = { x: s.player.x, y: s.player.y - 40 };
      return true;
    case 'shield':
      if (s.guardLeft > 0 || s.guardWait > 0) return false;
      s.guardLeft = GUARD_SECONDS;
      return true;
    case 'ghost':
      if (s.ghostLeft > 0) return false;
      s.ghostLeft = GHOST_SECONDS;
      Object.assign(s, spend(s, 'ghost'));
      return true;
    default:
      return false;
  }
}

export function leaveRest(s: GameState): void {
  if (s.mode !== 'rest') return;
  s.mode = 'run';
  // 通りすぎてから追いかけて踏んだときは、もう見せた問題のまま続ける
  const { problem, answered } = s;
  enterStage(s, s.saveStage);
  s.problem = problem;
  s.answered = answered;
}

// 問題を見おわった
export function startRun(s: GameState): void {
  if (s.mode !== 'quiz') return;
  s.mode = 'run';
  s.target = { ...s.player };
}

// ぶつかったあと、最後に踏んだ休憩ゾーンから
export function retry(s: GameState): void {
  if (s.mode !== 'hit') return;
  s.mode = 'run';
  s.fromStage = null;
  s.obstacles = [];
  s.rows = [];
  s.ufos = [];
  s.pad = null;
  s.player = { ...PLAYER_START };
  s.target = { ...PLAYER_START };
  s.lastGapX = FIELD_W / 2;
  s.shot = null;
  s.guardLeft = 0;
  s.guardWait = 0;
  s.ghostLeft = 0;
  s.flung = [];
  s.graceLeft = 0;
  enterStage(s, s.saveStage);
}

// 数字の列にするか。取りのがしても、同じステージの中でまた出てくる
const isNumberRow = (s: GameState) => s.problem !== null && s.answered === null && (s.rowCount === 1 || (s.rowCount > 0 && s.rowCount % 3 === 0));

// 答えは、ものの列の「すき間」と同じ決まりで置くので、必ず取りに行ける
function placeNumbers(problem: Problem, answerX: number, y: number, rng: Rng): NumberItem[] {
  const places = shuffle(rng, [-3, -2, -1, 1, 2, 3].map(k => answerX + k * NUMBER_GAP).filter(x => x >= NUMBER_R && x <= FIELD_W - NUMBER_R));
  const [answer, ...wrong] = problem.choices;
  return [{ value: answer, x: answerX, y }, ...wrong.map((value, i) => ({ value, x: places[i], y }))];
}

function spawnRow(s: GameState, tuning: Tuning, y: number, rng: Rng): void {
  const { speed, spacing, gap, count } = tuning;
  // 前の列をぬけてから次の列が来るまでに、よゆうをもって動ける距離
  const free = spacing - MAX_OBSTACLE_H - ROW_JITTER * 2 - PLAYER_HIT_R * 2;
  const reach = (free / speed) * PLAYER_SPEED * 0.75;
  const edge = gap / 2 + 10;
  let lo = Math.max(edge, s.lastGapX - reach);
  let hi = Math.min(FIELD_W - edge, s.lastGapX + reach);
  if (worldOf(s.stage).ufo) {
    const band = limitToBand([lo, hi], s.rows.filter(r => r.y < PLAYER_BOUNDS.maxY + spacing).map(r => r.gapX));
    if (band[0] <= band[1]) [lo, hi] = band; // 前のステージの列が残っている間は、帯に収まらないことがある
    [lo, hi] = keepOffBeams([lo, hi], s.lastGapX, s.ufos);
  }
  const gapX = lo + rng() * (hi - lo);
  s.lastGapX = gapX;
  s.rows.push({ y, gapX });
  const numbers = isNumberRow(s);
  s.rowCount++;
  if (numbers) {
    s.numbers.push(...placeNumbers(s.problem!, gapX, y, rng));
    return;
  }

  const world = worldOf(s.stage);
  const placed: Obstacle[] = [];
  const total = count[0] + Math.floor(rng() * (count[1] - count[0] + 1));
  for (let tries = 0; placed.length < total && tries < 30; tries++) {
    // 2 周目からは、ほかの世界のものも混ざる
    const kinds = lapOf(s.stage) > 0 && rng() < 0.25 ? WORLDS[Math.floor(rng() * WORLDS.length)].kinds : world.kinds;
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const w = SIZES[kind].w;
    // 1 つ目は、いまいる場所をねらう（じっとしていられないように）
    const x = tries === 0 ? clamp(s.player.x, w / 2, FIELD_W - w / 2) : w / 2 + rng() * (FIELD_W - w);
    if (Math.abs(x - gapX) < gap / 2 + w / 2) continue;
    if (placed.some(o => Math.abs(o.x - x) < (SIZES[o.kind].w + w) / 2 + 6)) continue;
    placed.push({ kind, x, y: y + (rng() * 2 - 1) * ROW_JITTER, variant: rng() });
  }
  s.obstacles.push(...placed);
}

function stepUfos(s: GameState, { speed, spacing }: Tuning, dt: number, rng: Rng): void {
  if (s.ufos.length > 0) {
    s.ufos = moveUfos(s.ufos, dt);
    return;
  }
  // 休憩ゾーンが出てくるまでに撃ち終わる（速いレベルでは、すぐに休憩ゾーンへ向かって横切るため）
  if (!worldOf(s.stage).ufo || s.time < s.nextUfoAt || s.time > padTime(speed) - WAVE_SECONDS) return;
  // プレイヤーがどの高さにいても、撃ち終わるまでに関わる列（通りすぎたばかりの列から）。
  // まだ出ていない列は、出すとき（spawnRow）にビームをさける
  const gaps = s.rows.filter(r => r.y < PLAYER_BOUNDS.maxY + spacing).map(r => r.gapX);
  const lanes = pickLanes(gaps, s.player.x, rng);
  if (!lanes) {
    s.nextUfoAt = s.time + 0.3;
    return;
  }
  s.ufos = createWave(lanes);
  s.nextUfoAt = s.time + 4.5 + rng() * 2.5;
}

export function touches(o: Obstacle, x: number, y: number, r: number): boolean {
  const { w, h } = SIZES[o.kind];
  const dx = Math.max(0, Math.abs(o.x - x) - (w / 2) * HIT_SCALE);
  const dy = Math.max(0, Math.abs(o.y - y) - (h / 2) * HIT_SCALE);
  return dx * dx + dy * dy < r * r;
}

// 数字を取った。合っていれば星をもらう。ちがっても、そのまま進む
function checkNumbers(s: GameState, events: GameEvent[]): void {
  const { x, y } = s.player;
  const taken = s.numbers.find(n => Math.hypot(n.x - x, n.y - y) < NUMBER_R + PLAYER_HIT_R);
  if (!taken) return;
  s.answered = taken.value === s.problem!.answer ? 'correct' : 'wrong';
  if (s.answered === 'correct') s.stars++;
  s.numbers = [];
  s.impact = { x: taken.x, y: taken.y };
  events.push(s.answered);
}

// ステージを通りぬけた: 星をもらい（計算があるときは、数字を取ったときにもらう）、背景が次へ変わりはじめる
function passStage(s: GameState, events: GameEvent[]): void {
  s.pad!.passed = true;
  s.fromStage = s.stage;
  s.fadeFrom = s.dist;
  enterStage(s, s.pad!.nextStage);
  if (s.mathLevel !== null) return;
  s.stars++;
  events.push('star');
}

function checkPad(s: GameState, events: GameEvent[]): void {
  const pad = s.pad;
  if (!pad) return;
  const on = Math.abs(pad.x - s.player.x) < PAD_W / 2 && Math.abs(pad.y - s.player.y) < PAD_H / 2;
  if (!pad.passed && (on || pad.y - PAD_H / 2 > s.player.y)) passStage(s, events);
  if (on && !pad.used) {
    pad.used = true;
    // 通りすぎてから追いかけて踏んだときは、もう次の列が来ている。残すと再開後の列と重なる
    s.obstacles = [];
    s.rows = [];
    s.numbers = [];
    s.ufos = [];
    s.lastGapX = s.player.x;
    s.saveStage = pad.nextStage;
    s.shot = null;
    s.guardLeft = 0;
    s.guardWait = 0;
    s.target = { ...s.player };
    s.mode = 'rest';
    events.push('rest');
  }
}

function moveShot(s: GameState, dt: number, events: GameEvent[]): void {
  if (!s.shot) return;
  const { x } = s.shot;
  const y = (s.shot.y -= SHOT_SPEED * dt);
  const index = s.obstacles.findIndex(o => o.y > 0 && touches(o, x, y, SHOT_R));
  const ufo = y < UFO_Y + 25 ? s.ufos.find(u => u.age > UFO_ENTER && Math.abs(u.x - x) < 50) : undefined;
  if (index >= 0 || ufo) {
    if (index >= 0) s.obstacles.splice(index, 1);
    else s.ufos = s.ufos.filter(u => u !== ufo);
    s.impact = { x, y };
    s.shot = null;
    Object.assign(s, spend(s, 'gun'));
    events.push('break');
  } else if (y < 0) {
    s.shot = null;
  }
}

function checkHit(s: GameState, events: GameEvent[]): void {
  if (s.ghostLeft > 0) return;
  const { x, y } = s.player;
  const beam = beamHits(s.ufos, x);
  if (s.guardLeft > 0) {
    const blocked = s.obstacles.filter(o => touches(o, x, y, GUARD_R));
    if (blocked.length > 0) {
      s.obstacles = s.obstacles.filter(o => !blocked.includes(o));
      for (const o of blocked) s.flung.push({ kind: o.kind, x: o.x, y: o.y, vx: o.x < x ? -500 : 500, age: 0 });
    }
    // ビームは、たてを下ろしても残りの間は当たらない
    const beamBlocked = beam && s.graceLeft === 0;
    if (beamBlocked) s.graceLeft = UFO_BEAM;
    if (blocked.length > 0 || beamBlocked) {
      s.impact = { x, y: y - 40 };
      events.push('guard');
    }
    return;
  }
  if (s.graceLeft > 0) return;
  if (!beam && !s.obstacles.some(o => touches(o, x, y, PLAYER_HIT_R))) return;
  s.mode = 'hit';
  s.impact = { x, y };
  events.push('hit');
}

// 弾・たて・とうめいの時間を進める
function moveTimers(s: GameState, dt: number): void {
  s.graceLeft = Math.max(0, s.graceLeft - dt);
  s.guardWait = Math.max(0, s.guardWait - dt);
  if (s.guardLeft > 0) {
    s.guardLeft = Math.max(0, s.guardLeft - dt);
    if (s.guardLeft === 0) s.guardWait = GUARD_WAIT_SECONDS;
  }
  if (s.ghostLeft > 0) {
    s.ghostLeft = Math.max(0, s.ghostLeft - dt);
    if (s.ghostLeft === 0) s.graceLeft = GRACE_SECONDS;
  }
  for (const f of s.flung) {
    f.age += dt;
    f.x += f.vx * dt;
    f.y -= 700 * dt;
  }
  s.flung = s.flung.filter(f => f.age < 1.5);
}

export function movePlayer(s: GameState, dt: number): void {
  s.target.x = clamp(s.target.x, PLAYER_BOUNDS.minX, PLAYER_BOUNDS.maxX);
  s.target.y = clamp(s.target.y, PLAYER_BOUNDS.minY, PLAYER_BOUNDS.maxY);
  const dx = s.target.x - s.player.x;
  const dy = s.target.y - s.player.y;
  const length = Math.hypot(dx, dy);
  const limit = (s.item === 'shoes' ? SHOES_SPEED : PLAYER_SPEED) * dt;
  const k = length <= limit ? 1 : limit / length;
  s.player.x += dx * k;
  s.player.y += dy * k;
}

// 1 コマ進める。s を書きかえ、起きたことを順に返す
export function step(s: GameState, elapsed: number, rng: Rng): GameEvent[] {
  const events: GameEvent[] = [];
  if (s.mode !== 'run') return events;
  if (s.mathLevel !== null && !s.problem) {
    s.problem = makeProblem(s.mathLevel, rng);
    s.mode = 'quiz';
    return events;
  }
  const dt = clamp(elapsed, 0, MAX_DT);
  const tuning = tuningFor(s.age, s.stage);
  const move = tuning.speed * dt;

  s.time += dt;
  s.dist += move;
  moveTimers(s, dt);
  movePlayer(s, dt);

  for (const o of s.obstacles) o.y += move;
  for (const r of s.rows) r.y += move;
  for (const n of s.numbers) n.y += move;
  s.numbers = s.numbers.filter(n => n.y < 1150);
  s.obstacles = s.obstacles.filter(o => o.y < 1150);
  s.rows = s.rows.filter(r => r.y < 1150);
  if (s.pad) {
    s.pad.y += move;
    if (s.pad.y > 1250) s.pad = null;
  }

  const padAt = padTime(tuning.speed);
  s.nextRowIn -= move;
  if (s.nextRowIn <= 0 && s.time < padAt - BEFORE_PAD_SECONDS) {
    spawnRow(s, tuning, SPAWN_Y, rng);
    s.nextRowIn += tuning.spacing;
  }
  if (!s.pad && s.time >= padAt) {
    const x = rng() < 0.5 ? PAD_W / 2 + 15 : FIELD_W - PAD_W / 2 - 15;
    s.pad = { x, y: SPAWN_Y, nextStage: s.stage + 1, passed: false, used: false };
  }
  stepUfos(s, tuning, dt, rng);
  moveShot(s, dt, events);

  checkNumbers(s, events);
  checkPad(s, events);
  if (s.mode === 'run') checkHit(s, events);
  return events;
}
