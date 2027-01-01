import { Counts, CourseId, GameEvent, GameState, Item, ItemKind } from '../types';
import {
  BODY_Y, BUFFER_SECONDS, GRAVITY, HEART_EVERY, HIGH_FROM_AGE, HIGH_Y, ITEM_Y, JUMP_V, MAX_DT, MAX_JUMPS, REACH, RUN_SECONDS, speedFor,
} from './config';

const BASE_Y = 110; // いちばん低い地面の高さ

// 山 1 つの横幅（秒）。山と山の間は、絵のように、とがった谷になる
const HUMP_SECONDS: Record<CourseId, number> = { sougen: 2.3, yama: 3.2, kumo: 1.2 };
const HUMP_RATE: Record<CourseId, number> = { sougen: 0.07, yama: 0.21, kumo: 0.12 }; // 横幅に対する高さ
const HEIGHTS = [1, 0.7, 0.9, 0.62, 0.82]; // 山ごとの高さの差

type Ground = Pick<GameState, 'course' | 'speed'>;

export const humpWidth = ({ course, speed }: Ground): number => HUMP_SECONDS[course] * speed;

export function groundY(s: Ground, x: number): number {
  const width = humpWidth(s);
  const n = Math.floor(x / width);
  const size = HEIGHTS[((n % HEIGHTS.length) + HEIGHTS.length) % HEIGHTS.length];
  return BASE_Y + width * HUMP_RATE[s.course] * size * Math.sin(Math.PI * (x / width - n));
}

const slope = (s: Ground, x: number): number => (groundY(s, x + 2) - groundY(s, x - 2)) / 4;

export const countItems = (kinds: ItemKind[]): Counts => {
  const counts: Counts = { blueberry: 0, carrot: 0, heart: 0 };
  for (const kind of kinds) counts[kind]++;
  return counts;
};

// アイテムを置く場所。山はてっぺんと谷、ほかは少しずらしながら並べる
function itemPlaces(s: Ground, length: number, random: () => number): { x: number; valley: boolean }[] {
  const places = [];
  const end = length - s.speed * 2.5;
  if (s.course === 'yama') {
    const half = humpWidth(s) / 2;
    for (let i = 1; i * half < end; i++) places.push({ x: i * half, valley: i % 2 === 0 });
  } else {
    for (let x = s.speed * 2.5; x < end; x += s.speed * (1.9 + random() * 0.6)) places.push({ x, valley: false });
  }
  return places;
}

export function createGame(course: CourseId, age: number, random: () => number = Math.random): GameState {
  const speed = speedFor(age);
  const ground = { course, speed };
  const length = speed * RUN_SECONDS;
  const items = itemPlaces(ground, length, random).map(({ x, valley }, i): Item => {
    const heart = i % HEART_EVERY === HEART_EVERY - 1;
    const kind: ItemKind = heart ? 'heart' : i < 2 ? (['blueberry', 'carrot'] as const)[i] : random() < 0.5 ? 'blueberry' : 'carrot';
    // 谷は、手前の坂の上からだと近いので、少し上に置く
    const above = heart && age >= HIGH_FROM_AGE ? HIGH_Y : valley ? ITEM_Y + 25 : ITEM_Y;
    return { kind, x, y: groundY(ground, x) + above, taken: false };
  });
  return {
    course, speed, length, items, mode: 'run', t: 0, x: 0, y: groundY(ground, 0), vy: 0,
    grounded: true, jumps: 0, buffer: 0, got: [], sinceGet: 99,
  };
}

// 跳べたら true。跳べないときも、すぐ着地するなら着地で跳ぶ
export function jump(s: GameState): boolean {
  if (s.mode !== 'run') return false;
  if (s.jumps >= MAX_JUMPS) {
    s.buffer = BUFFER_SECONDS;
    return false;
  }
  // 登り坂でも、平らな所と同じだけ地面から離れられるようにする
  s.vy = JUMP_V + (s.grounded ? Math.max(0, slope(s, s.x) * s.speed) : 0);
  s.grounded = false;
  s.jumps++;
  s.buffer = 0;
  return true;
}

export function step(s: GameState, rawDt: number): GameEvent[] {
  const dt = Math.min(MAX_DT, Math.max(0, rawDt));
  const events: GameEvent[] = [];
  s.t += dt;
  s.sinceGet += dt;
  if (s.mode === 'run') s.x = Math.min(s.length, s.x + s.speed * dt);

  const ground = groundY(s, s.x);
  if (s.grounded) {
    s.y = ground;
  } else {
    s.y += s.vy * dt - (GRAVITY * dt * dt) / 2;
    s.vy -= GRAVITY * dt;
    if (s.y <= ground && s.vy <= slope(s, s.x) * s.speed) {
      s.grounded = true;
      s.vy = 0;
      s.jumps = 0;
      if (s.buffer > 0) jump(s);
    }
    s.y = Math.max(s.y, ground);
  }
  s.buffer = Math.max(0, s.buffer - dt);
  if (s.mode === 'goal') return events;

  for (const item of s.items) {
    if (item.taken || Math.hypot(item.x - s.x, item.y - s.y - BODY_Y) > REACH) continue;
    item.taken = true;
    s.got.push(item.kind);
    s.sinceGet = 0;
    events.push({ type: 'get', item });
  }
  if (s.x >= s.length) {
    s.mode = 'goal';
    s.t = 0;
    events.push({ type: 'goal' });
  }
  return events;
}
