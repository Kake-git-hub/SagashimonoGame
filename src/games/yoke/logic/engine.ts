/**
 * よけよけロードの進行（DOM に依存しない）
 *
 * 必ずよけられる仕組み:
 * - ものは横並びの「列」で出し、列ごとにすき間（gapX）を決める。同じ画面の列は同じ速さで流れる
 * - 次のすき間は、前の列をぬけてから くつなしで間に合う範囲で選ぶ
 * - ビームは、撃つまでに通るすき間の範囲の外にだけ撃つ
 */
import { GameEvent, GameState, Obstacle, YokeProgress } from '../types';
import {
  BEAM_HALF_W, BEAM_MARGIN, FIELD_W, GHOST_SECONDS, GRACE_SECONDS, GUARD_R, GUARD_SECONDS, GUARD_WAIT_SECONDS, HIT_SCALE,
  lapOf, MAX_DT, MAX_OBSTACLE_H, PAD_H, PAD_W, PLAYER_BOUNDS, PLAYER_HIT_R, PLAYER_SPEED, PLAYER_START, QUIET_SECONDS,
  ROW_JITTER, SHOES_SPEED, SHOT_R, SHOT_SPEED, SIZES, SPAWN_Y, STAGE_SECONDS, Tuning, tuningFor, UFO_BEAM, UFO_ENTER,
  UFO_LEAVE, UFO_WARN, UFO_Y, worldOf, WORLDS,
} from './config';
import { spend } from './items';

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
}

export function createGame({ progress, age }: { progress: YokeProgress; age: number }): GameState {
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
    ufo: null,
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
  enterStage(s, s.saveStage);
}

// ぶつかったあと、最後に踏んだ休憩ゾーンから
export function retry(s: GameState): void {
  if (s.mode !== 'hit') return;
  s.mode = 'run';
  s.fromStage = null;
  s.obstacles = [];
  s.rows = [];
  s.ufo = null;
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

function spawnRow(s: GameState, tuning: Tuning, y: number, rng: Rng): void {
  const { speed, spacing, gap, count } = tuning;
  // 前の列をぬけてから次の列が来るまでに、よゆうをもって動ける距離
  const free = spacing - MAX_OBSTACLE_H - ROW_JITTER * 2 - PLAYER_HIT_R * 2;
  const reach = (free / speed) * PLAYER_SPEED * 0.75;
  const edge = gap / 2 + 10;
  let lo = Math.max(edge, s.lastGapX - reach);
  let hi = Math.min(FIELD_W - edge, s.lastGapX + reach);
  // 撃ち終わるまでは、すき間がビームの向こう側へ行かないように
  if (s.ufo && s.ufo.age < UFO_ENTER + UFO_WARN + UFO_BEAM) {
    if (s.lastGapX < s.ufo.x) hi = Math.min(hi, s.ufo.x - BEAM_MARGIN);
    else lo = Math.max(lo, s.ufo.x + BEAM_MARGIN);
  }
  const gapX = lo + rng() * (hi - lo);
  s.lastGapX = gapX;
  s.rows.push({ y, gapX });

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

// ビームを撃ってもよい場所（撃ち終わるまでに通るすき間の範囲の外）で、プレイヤーにいちばん近い所
function pickUfoX(s: GameState, { speed, spacing }: Tuning): number | null {
  const travel = speed * (UFO_ENTER + UFO_WARN + UFO_BEAM);
  // プレイヤーがどの高さにいても、撃ち終わるまでに関わる列（通りすぎたばかりの列から、次に向かう列まで）。
  // まだ出ていない列は、出すとき（spawnRow）にビームをさける
  const gaps = s.rows
    .filter(r => r.y > PLAYER_BOUNDS.minY - travel - spacing && r.y < PLAYER_BOUNDS.maxY + spacing)
    .map(r => r.gapX);
  if (gaps.length === 0) return null;
  const left = Math.min(...gaps) - BEAM_MARGIN;
  const right = Math.max(...gaps) + BEAM_MARGIN;
  const options = [Math.min(s.player.x, left), Math.max(s.player.x, right)].filter(x => x >= 50 && x <= FIELD_W - 50);
  options.sort((a, b) => Math.abs(a - s.player.x) - Math.abs(b - s.player.x));
  return options[0] ?? null;
}

function moveUfo(s: GameState, tuning: Tuning, dt: number, rng: Rng): void {
  if (s.ufo) {
    s.ufo.age += dt;
    if (s.ufo.age > UFO_ENTER + UFO_WARN + UFO_BEAM + UFO_LEAVE) s.ufo = null;
    return;
  }
  // 休憩ゾーンが出てくるまでに撃ち終わる（速いレベルでは、すぐに休憩ゾーンへ向かって横切るため）
  const lastChance = padTime(tuning.speed) - (UFO_ENTER + UFO_WARN + UFO_BEAM);
  if (!worldOf(s.stage).ufo || s.time < s.nextUfoAt || s.time > lastChance) return;
  const x = pickUfoX(s, tuning);
  if (x === null) {
    s.nextUfoAt = s.time + 0.3;
    return;
  }
  s.ufo = { x, age: 0 };
  s.nextUfoAt = s.time + 4.5 + rng() * 2.5;
}

export function beamOn(s: GameState): boolean {
  if (!s.ufo) return false;
  const t = s.ufo.age - UFO_ENTER - UFO_WARN;
  return t >= 0 && t < UFO_BEAM;
}

export function touches(o: Obstacle, x: number, y: number, r: number): boolean {
  const { w, h } = SIZES[o.kind];
  const dx = Math.max(0, Math.abs(o.x - x) - (w / 2) * HIT_SCALE);
  const dy = Math.max(0, Math.abs(o.y - y) - (h / 2) * HIT_SCALE);
  return dx * dx + dy * dy < r * r;
}

// ステージを通りぬけた: 星をもらい、背景が次へ変わりはじめる
function passStage(s: GameState, events: GameEvent[]): void {
  s.pad!.passed = true;
  s.fromStage = s.stage;
  s.fadeFrom = s.dist;
  enterStage(s, s.pad!.nextStage);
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
    s.ufo = null;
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
  const ufo = s.ufo !== null && s.ufo.age > UFO_ENTER && Math.abs(s.ufo.x - x) < 52 && y < UFO_Y + 25;
  if (index >= 0 || ufo) {
    if (index >= 0) s.obstacles.splice(index, 1);
    else s.ufo = null;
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
  const beam = beamOn(s) && Math.abs(s.ufo!.x - x) < BEAM_HALF_W + PLAYER_HIT_R;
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
  const dt = clamp(elapsed, 0, MAX_DT);
  const tuning = tuningFor(s.age, s.stage);
  const move = tuning.speed * dt;

  s.time += dt;
  s.dist += move;
  moveTimers(s, dt);
  movePlayer(s, dt);

  for (const o of s.obstacles) o.y += move;
  for (const r of s.rows) r.y += move;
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
  moveUfo(s, tuning, dt, rng);
  moveShot(s, dt, events);

  checkPad(s, events);
  if (s.mode === 'run') checkHit(s, events);
  return events;
}
