import { FIELD_W } from '../logic/config';
import { WorldId } from '../types';

export interface Bounds { x0: number; y0: number; x1: number; y1: number }
type Ctx = CanvasRenderingContext2D;

// 番号から決まる 0〜1 の数（毎フレーム同じ飾りを描くため）
const hash = (i: number, salt: number) => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// gap ごとに並ぶ飾りを、流れに合わせて描く
function scatter(b: Bounds, dist: number, gap: number, draw: (i: number, y: number) => void): void {
  const first = Math.floor((b.y0 - 120 - dist) / gap);
  const last = Math.ceil((b.y1 + 120 - dist) / gap);
  for (let i = first; i <= last; i++) draw(i, i * gap + dist);
}

// 道の外側（左右）の飾り
function sides(b: Bounds, dist: number, gap: number, draw: (x: number, y: number, r: number) => void): void {
  scatter(b, dist, gap, (i, y) => {
    draw(-55 - hash(i, 1) * 150, y + hash(i, 2) * gap * 0.5, hash(i, 3));
    draw(FIELD_W + 55 + hash(i, 4) * 150, y + hash(i, 5) * gap * 0.5, hash(i, 6));
  });
}

function fill(ctx: Ctx, b: Bounds, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
}

function road(ctx: Ctx, b: Bounds, color: string, edge: string): void {
  ctx.fillStyle = edge;
  ctx.fillRect(-14, b.y0, FIELD_W + 28, b.y1 - b.y0);
  ctx.fillStyle = color;
  ctx.fillRect(0, b.y0, FIELD_W, b.y1 - b.y0);
}

function yama(ctx: Ctx, b: Bounds, dist: number): void {
  fill(ctx, b, '#7cb342');
  road(ctx, b, '#d7b98a', '#b08d57');
  scatter(b, dist, 90, (i, y) => {
    ellipse(ctx, hash(i, 1) * FIELD_W, y, 10, 5, 'rgba(150,115,65,0.35)');
    ellipse(ctx, hash(i, 2) * FIELD_W, y + 40, 6, 3, 'rgba(255,240,210,0.5)');
  });
  sides(b, dist, 130, (x, y, r) => {
    const s = 0.8 + r * 0.5;
    ellipse(ctx, x, y + 44 * s, 32 * s, 9 * s, 'rgba(40,80,20,0.3)');
    ctx.fillStyle = '#795548';
    ctx.fillRect(x - 6 * s, y + 20 * s, 12 * s, 24 * s);
    for (const [top, half] of [[-10, 38], [-34, 30], [-56, 20]]) {
      ctx.fillStyle = r > 0.5 ? '#2e7d32' : '#388e3c';
      ctx.beginPath();
      ctx.moveTo(x, y + (top - 14) * s);
      ctx.lineTo(x + half * s, y + (top + 34) * s);
      ctx.lineTo(x - half * s, y + (top + 34) * s);
      ctx.fill();
    }
  });
}

function douro(ctx: Ctx, b: Bounds, dist: number): void {
  fill(ctx, b, '#a5d6a7');
  road(ctx, b, '#616a75', '#eceff1');
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  scatter(b, dist, 110, (_, y) => {
    ctx.fillRect(196, y, 8, 60);
    ctx.fillRect(396, y, 8, 60);
  });
  sides(b, dist, 200, (x, y, r) => {
    const wall = ['#ffe0b2', '#f8bbd0', '#bbdefb'][Math.floor(r * 3)];
    const roof = ['#e57373', '#7986cb', '#4db6ac'][Math.floor(r * 3)];
    ctx.fillStyle = wall;
    ctx.fillRect(x - 38, y - 20, 76, 60);
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(x - 48, y - 20);
    ctx.lineTo(x, y - 62);
    ctx.lineTo(x + 48, y - 20);
    ctx.fill();
    ctx.fillStyle = '#90caf9';
    ctx.fillRect(x - 26, y - 6, 18, 18);
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(x + 6, y + 6, 18, 34);
  });
}

function sabaku(ctx: Ctx, b: Bounds, dist: number): void {
  fill(ctx, b, '#e9b765');
  road(ctx, b, '#f6d595', '#dda54e');
  ctx.strokeStyle = 'rgba(200,145,70,0.45)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  scatter(b, dist, 100, (i, y) => {
    const x = hash(i, 1) * (FIELD_W - 120);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 30, y - 16, x + 60, y);
    ctx.quadraticCurveTo(x + 90, y + 16, x + 120, y);
    ctx.stroke();
  });
  sides(b, dist, 180, (x, y, r) => {
    const s = 0.8 + r * 0.6;
    ctx.fillStyle = '#d2984a';
    ctx.beginPath();
    ctx.moveTo(x - 60 * s, y + 40);
    ctx.lineTo(x, y - 45 * s);
    ctx.lineTo(x + 60 * s, y + 40);
    ctx.fill();
    ctx.fillStyle = '#b97f37';
    ctx.beginPath();
    ctx.moveTo(x, y - 45 * s);
    ctx.lineTo(x + 60 * s, y + 40);
    ctx.lineTo(x + 14 * s, y + 40);
    ctx.fill();
  });
}

function sora(ctx: Ctx, b: Bounds, dist: number): void {
  fill(ctx, b, '#64b5f6');
  road(ctx, b, '#90d0fb', 'rgba(255,255,255,0.7)');
  // 風の線（雲とまちがえないよう、うすい線だけにする）
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  scatter(b, dist * 1.3, 80, (i, y) => ctx.fillRect(hash(i, 1) * FIELD_W, y, 4, 46));
  sides(b, dist * 0.8, 170, (x, y, r) => {
    const c = 'rgba(255,255,255,0.85)';
    ellipse(ctx, x, y, 48 + r * 14, 20, c);
    ellipse(ctx, x - 18, y - 14, 24, 20, c);
    ellipse(ctx, x + 16, y - 18, 28, 24, c);
  });
}

function uchu(ctx: Ctx, b: Bounds, dist: number): void {
  fill(ctx, b, '#140f33');
  road(ctx, b, '#1f1a4d', 'rgba(130,120,255,0.55)');
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  scatter(b, dist * 0.5, 34, (i, y) => {
    const size = 2 + hash(i, 2) * 2.5;
    ctx.fillRect(b.x0 + hash(i, 1) * (b.x1 - b.x0), y, size, size);
  });
  sides(b, dist * 0.7, 300, (x, y, r) => {
    const size = 26 + r * 26;
    ellipse(ctx, x, y, size, size, ['#ef9a9a', '#80cbc4', '#ffcc80'][Math.floor(r * 3)]);
    ellipse(ctx, x - size * 0.3, y - size * 0.3, size * 0.25, size * 0.2, 'rgba(255,255,255,0.35)');
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(x, y, size * 1.6, size * 0.4, -0.3, 0, Math.PI * 2);
    ctx.stroke();
  });
}

const WORLD_BACKGROUNDS: Record<WorldId, (ctx: Ctx, b: Bounds, dist: number) => void> = { yama, douro, sabaku, sora, uchu };

export function drawBackground(ctx: Ctx, world: WorldId, b: Bounds, dist: number): void {
  WORLD_BACKGROUNDS[world](ctx, b, dist);
}
