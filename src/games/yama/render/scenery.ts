import { campHeight, CAMPS, MOUNTAINS, MountainId } from '../logic/config';
import { GameState } from '../types';
import { Ctx, ellipse, hash, limb, polygon } from './draw';
import { FIELD_W, View } from './view';

export const PX_PER_M = 40;
const GROUND_M = -4.6; // 地面の高さ（ふもとの岩にぶら下がった足の、すぐ下）
const WALL_HALF = 262;

type Rgb = [number, number, number];
interface Look {
  sky: [Rgb, Rgb];      // ふもとの空・頂上の空
  far: string;          // 遠くの山
  wall: string;
  light: string;
  dark: string;
  cap: string;          // 頂上・地面のおおい
}

const LOOKS: Record<MountainId, Look> = {
  ura: { sky: [[178, 226, 255], [110, 190, 250]], far: '#a5d6a7', wall: '#c99f6b', light: '#dcb887', dark: '#a87f4f', cap: '#7cb342' },
  mori: { sky: [[200, 235, 215], [120, 200, 235]], far: '#66a87a', wall: '#8d9a6b', light: '#a5b182', dark: '#6b7850', cap: '#388e3c' },
  iwa: { sky: [[255, 224, 178], [130, 185, 235]], far: '#b0a4a0', wall: '#9a9490', light: '#b5afaa', dark: '#746e6a', cap: '#8d8078' },
  yuki: { sky: [[205, 225, 245], [90, 140, 210]], far: '#e3eefb', wall: '#8fa6c0', light: '#b3c7dc', dark: '#6c84a0', cap: '#ffffff' },
  kumo: { sky: [[255, 183, 160], [44, 38, 100]], far: '#c58fb5', wall: '#8a6fa8', light: '#a98cc6', dark: '#684f88', cap: '#ffe0f0' },
};

// 高さ → 画面の y
export type ToY = (height: number) => number;

const wallHalf = (row: number, side: number) => WALL_HALF + (hash(row, side + 5) - 0.5) * 44;

function sky(ctx: Ctx, v: View, look: Look, climbed: number): void {
  const mix = (a: Rgb, b: Rgb, k: number) => `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * k)).join(',')})`;
  const g = ctx.createLinearGradient(0, v.y0, 0, v.y1);
  g.addColorStop(0, mix(look.sky[0], look.sky[1], Math.min(1, climbed + 0.25)));
  g.addColorStop(1, mix(look.sky[0], look.sky[1], climbed * 0.6));
  ctx.fillStyle = g;
  ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
}

function cloud(ctx: Ctx, x: number, y: number, s: number, color: string): void {
  ellipse(ctx, x, y, 60 * s, 20 * s, color);
  ellipse(ctx, x - 22 * s, y - 14 * s, 28 * s, 22 * s, color);
  ellipse(ctx, x + 18 * s, y - 18 * s, 32 * s, 26 * s, color);
}

function distance(ctx: Ctx, v: View, look: Look, id: MountainId, camera: number, climbed: number, time: number): void {
  if (id === 'kumo' && climbed > 0.35) {
    ctx.globalAlpha = Math.min(1, (climbed - 0.35) * 2.5);
    for (let i = 0; i < 70; i++) {
      const size = 2 + hash(i, 2) * 3;
      ctx.fillStyle = Math.sin(time * 2 + i) > -0.6 ? '#fff8d0' : 'rgba(255,248,208,0.4)';
      ctx.fillRect(v.x0 + hash(i, 1) * (v.x1 - v.x0), v.y0 + hash(i, 3) * (v.y1 - v.y0), size, size);
    }
    ctx.globalAlpha = 1;
  }
  // 遠くの山は、登るほどゆっくり下がっていく
  const base = 560 + camera * 2.2;
  for (let i = -3; i <= 4; i++) {
    const x = FIELD_W / 2 + i * 230;
    const h = 170 + hash(i, 1) * 150;
    polygon(ctx, [[x - 210, v.y1 + 10], [x - 210, base + 90], [x, base - h + 90], [x + 210, base + 90], [x + 210, v.y1 + 10]], look.far);
  }
  const gap = 260;
  const flow = camera * 14;
  const first = Math.floor((v.y0 - 80 - flow) / gap);
  for (let i = first; i * gap + flow < v.y1 + 80; i++) {
    for (const side of [-1, 1]) {
      const drift = Math.sin(time * 0.25 + i * 2 + side) * 24;
      const x = FIELD_W / 2 + side * (330 + hash(i, side + 8) * 190) + drift;
      cloud(ctx, x, i * gap + flow + hash(i, side + 3) * 120, 0.8 + hash(i, 4) * 0.7, 'rgba(255,255,255,0.75)');
    }
  }
}

function decorate(ctx: Ctx, id: MountainId, look: Look, row: number, y: number): void {
  const side = hash(row, 11) > 0.5 ? 1 : -1;
  const x = FIELD_W / 2 + side * (155 + hash(row, 12) * 75);
  if (hash(row, 13) < 0.45) return;
  switch (id) {
    case 'ura': // 草と花
      for (const d of [-9, 0, 9]) limb(ctx, [[x + d * 0.4, y], [x + d, y - 18]], 5, '#689f38');
      ellipse(ctx, x, y - 24, 7, 7, hash(row, 14) > 0.5 ? '#ff8a80' : '#fff176');
      break;
    case 'mori': // 岩から生えた木
      ctx.fillStyle = '#6d4c41';
      ctx.fillRect(x - 5, y - 8, 10, 20);
      for (const [top, half] of [[-34, 30], [-54, 22]]) polygon(ctx, [[x, y + top - 14], [x + half, y + top + 26], [x - half, y + top + 26]], '#2e7d32');
      break;
    case 'iwa': // ひび
      limb(ctx, [[x, y - 24], [x + 10, y - 8], [x - 4, y + 6], [x + 6, y + 24]], 4, look.dark);
      break;
    case 'yuki': // 雪だまりと つらら
      for (const d of [-22, 0, 20]) polygon(ctx, [[x + d - 7, y], [x + d + 7, y], [x + d, y + 26 + hash(row, d + 40) * 16]], '#dff1ff');
      ellipse(ctx, x, y - 2, 40, 11, '#fff');
      break;
    case 'kumo': // 水晶
      polygon(ctx, [[x - 12, y], [x - 6, y - 34], [x + 4, y - 42], [x + 12, y]], '#80deea');
      polygon(ctx, [[x - 6, y - 34], [x + 4, y - 42], [x + 2, y], [x - 4, y]], '#e0f7fa');
      break;
  }
}

function wall(ctx: Ctx, v: View, look: Look, s: GameState, toY: ToY): void {
  const { id } = MOUNTAINS[s.mountain];
  const rowM = 2.5;
  const top = Math.max(v.y0 - 20, toY(s.goal));
  const heightAt = (y: number) => (toY(0) - y) / PX_PER_M;
  const from = Math.floor(Math.max(GROUND_M, heightAt(v.y1)) / rowM) - 1;
  const to = Math.ceil(heightAt(top) / rowM) + 1;
  const mid = FIELD_W / 2;
  const edge = (side: number): [number, number][] => {
    const points: [number, number][] = [];
    for (let r = from; r <= to; r++) points.push([mid + side * wallHalf(r, side), toY(r * rowM)]);
    return points;
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(v.x0, top, v.x1 - v.x0, v.y1 - top + 1);
  ctx.clip();
  const right = edge(1);
  const left = edge(-1);
  polygon(ctx, [...left, ...right.reverse()], look.wall);
  limb(ctx, right, 14, look.dark);
  limb(ctx, left, 14, look.light);
  for (let r = from; r <= to; r++) {
    // 岩はだの面
    const x = mid + (hash(r, 1) - 0.5) * 420;
    const y = toY(r * rowM);
    const w = 40 + hash(r, 2) * 50;
    polygon(ctx, [[x - w, y], [x - w * 0.3, y - 26], [x + w * 0.8, y - 16], [x + w * 0.5, y + 14]], hash(r, 3) > 0.5 ? look.light : look.dark);
    decorate(ctx, id, look, r, toY((r + 0.5) * rowM));
  }
  ctx.restore();
}

function ground(ctx: Ctx, v: View, look: Look, toY: ToY): void {
  const y = toY(GROUND_M);
  if (y > v.y1) return;
  ctx.fillStyle = look.cap;
  ctx.fillRect(v.x0, y, v.x1 - v.x0, v.y1 - y);
  for (let x = Math.floor(v.x0 / 70) * 70; x < v.x1 + 70; x += 70) ellipse(ctx, x, y + 4, 48, 14, look.cap);
}

function summit(ctx: Ctx, v: View, look: Look, s: GameState, toY: ToY, time: number): void {
  const y = toY(s.goal);
  if (y < v.y0 - 200) return;
  const mid = FIELD_W / 2;
  for (let i = -4; i <= 4; i++) ellipse(ctx, mid + i * 60, y + 8, 48, 18, look.cap);
  // 旗は、着いてから立つ
  const up = s.mode === 'summit' ? Math.min(1, s.t / 0.6) : 0;
  if (up <= 0) return;
  const x = mid + 92;
  limb(ctx, [[x, y], [x, y - 150 * up]], 8, '#6d4c41');
  const wave = Math.sin(time * 6) * 8;
  polygon(ctx, [[x + 3, y - 150 * up], [x + 86, y - 128 * up + wave], [x + 3, y - 100 * up]], '#e53935');
}

function tents(ctx: Ctx, v: View, s: GameState, toY: ToY, time: number): void {
  for (let camp = 1; camp <= CAMPS; camp++) {
    const y = toY(campHeight(s.mountain, camp));
    if (y < v.y0 - 20 || y > v.y1 + 120) continue;
    const x = 478;
    const reached = s.camp >= camp;
    if (reached) ellipse(ctx, x, y - 30, 78 + Math.sin(time * 4) * 4, 62, 'rgba(255,241,118,0.5)');
    polygon(ctx, [[x - 78, y], [x + 92, y], [x + 70, y + 22], [x - 56, y + 26]], '#6d5442');
    polygon(ctx, [[x, y - 66], [x + 54, y], [x - 54, y]], reached ? '#ff7043' : '#90a4ae');
    polygon(ctx, [[x, y - 34], [x + 17, y], [x - 17, y]], reached ? '#fff59d' : '#546e7a');
  }
}

export function drawScenery(ctx: Ctx, v: View, s: GameState, camera: number, toY: ToY, time: number): void {
  const { id } = MOUNTAINS[s.mountain];
  const look = LOOKS[id];
  const climbed = Math.max(0, Math.min(1, camera / s.goal));
  sky(ctx, v, look, climbed);
  distance(ctx, v, look, id, camera, climbed, time);
  wall(ctx, v, look, s, toY);
  ground(ctx, v, look, toY);
  summit(ctx, v, look, s, toY, time);
  tents(ctx, v, s, toY, time);
}

// 手前に降るもの
export function drawWeather(ctx: Ctx, v: View, s: GameState, camera: number, time: number): void {
  if (MOUNTAINS[s.mountain].id !== 'yuki') return;
  const h = v.y1 - v.y0;
  for (let i = 0; i < 50; i++) {
    const y = (hash(i, 1) * h + time * (40 + hash(i, 2) * 50) + camera * PX_PER_M) % h;
    const x = v.x0 + hash(i, 3) * (v.x1 - v.x0) + Math.sin(time + i) * 20;
    ellipse(ctx, x, v.y0 + y, 3 + hash(i, 4) * 3, 3 + hash(i, 4) * 3, 'rgba(255,255,255,0.85)');
  }
}
