/**
 * よけよけロードの進行（DOM に依存しない）
 *
 * 必ずよけられる仕組み:
 * - ものは横並びの「列」で出し、列ごとにすき間（gapX）を決める。同じ画面の列は同じ速さで流れる
 * - 次のすき間は、前の列をぬけてから くつなしで間に合う範囲で選ぶ
 * - ビームは、撃つまでに通るすき間の範囲の外にだけ撃つ
 */
import { GameEvent, GameState, ItemId, Obstacle, YokeProgress } from '../types';
import {
  BEAM_HALF_W, BEAM_MARGIN, FIELD_W, FLY_SECONDS, GRACE_SECONDS, HIT_SCALE, ITEMS, itemInfo, lapOf, MAX_DT, MAX_OBSTACLE_H,
  ownedItems, PAD_H, PAD_W, PLAYER_BOUNDS, PLAYER_HIT_R, PLAYER_SPEED, PLAYER_START, QUIET_SECONDS,
  ROW_JITTER, SHOES_SPEED, SIZES, SPAWN_Y, STAGE_SECONDS, Tuning, tuningFor, UFO_BEAM, UFO_ENTER, UFO_LEAVE,
  UFO_WARN, worldOf, WORLDS,
} from './config';

type Rng = () => number;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const usesOf = (item: ItemId | null) => (item ? itemInfo(item).uses : 0);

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
    uses: usesOf(progress.item),
    flyLeft: 0,
    graceLeft: 0,
    gift: null,
    restAfterGift: false,
  };
  enterStage(s, progress.saveStage);
  return s;
}

export const toProgress = (s: GameState): YokeProgress => ({ stars: s.stars, saveStage: s.saveStage, item: s.item });

export function selectItem(s: GameState, item: ItemId): void {
  if (!ownedItems(s.stars).includes(item)) return;
  s.item = item;
  s.uses = usesOf(item);
}

export function flap(s: GameState): boolean {
  if (s.mode !== 'run' || s.item !== 'wings' || s.uses <= 0) return false;
  s.uses--;
  s.flyLeft = FLY_SECONDS;
  return true;
}

export function closeGift(s: GameState): void {
  if (s.mode !== 'gift') return;
  s.mode = s.restAfterGift ? 'rest' : 'run';
  s.gift = null;
  s.restAfterGift = false;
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
  s.uses = usesOf(s.item);
  s.flyLeft = 0;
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
  if (!worldOf(s.stage).ufo || s.time < s.nextUfoAt || s.time > padTime(tuning.speed) - 1) return;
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

function touches(s: GameState, o: Obstacle): boolean {
  const { w, h } = SIZES[o.kind];
  const dx = Math.max(0, Math.abs(o.x - s.player.x) - (w / 2) * HIT_SCALE);
  const dy = Math.max(0, Math.abs(o.y - s.player.y) - (h / 2) * HIT_SCALE);
  return dx * dx + dy * dy < PLAYER_HIT_R * PLAYER_HIT_R;
}

// ステージを通りぬけた: 星をもらい、背景が次へ変わりはじめる
function passStage(s: GameState, events: GameEvent[]): void {
  s.pad!.passed = true;
  s.fromStage = s.stage;
  s.fadeFrom = s.dist;
  enterStage(s, s.pad!.nextStage);
  s.stars++;
  events.push('star');
  const item = ITEMS.find(i => i.stars === s.stars);
  if (!item) return;
  s.gift = item.id;
  s.mode = 'gift';
  selectItem(s, item.id);
  events.push('gift');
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
    s.uses = usesOf(s.item);
    s.flyLeft = 0;
    s.target = { ...s.player };
    if (s.mode === 'gift') s.restAfterGift = true;
    else s.mode = 'rest';
    events.push('rest');
  }
}

function checkHit(s: GameState, events: GameEvent[]): void {
  if (s.flyLeft > 0 || s.graceLeft > 0) return;
  const index = s.obstacles.findIndex(o => touches(s, o));
  const beam = beamOn(s) && Math.abs(s.ufo!.x - s.player.x) < BEAM_HALF_W + PLAYER_HIT_R;
  if (index < 0 && !beam) return;
  if (s.item === 'hammer' && s.uses > 0) {
    s.uses--;
    s.graceLeft = GRACE_SECONDS;
    if (index >= 0) s.obstacles.splice(index, 1);
    events.push('break');
    return;
  }
  s.mode = 'hit';
  events.push('hit');
}

function movePlayer(s: GameState, dt: number): void {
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
  s.graceLeft = Math.max(0, s.graceLeft - dt);
  if (s.flyLeft > 0) {
    s.flyLeft = Math.max(0, s.flyLeft - dt);
    if (s.flyLeft === 0) s.graceLeft = GRACE_SECONDS;
  }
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

  checkPad(s, events);
  if (s.mode === 'run') checkHit(s, events);
  return events;
}
