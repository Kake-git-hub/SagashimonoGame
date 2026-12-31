import { PAD_H, PAD_W } from '../logic/config';
import { ItemId, ObstacleKind, WorldId } from '../types';
import { ellipse } from './background';

type Ctx = CanvasRenderingContext2D;

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

// おこった目（よけるものの目じるし）
function angryEyes(ctx: Ctx, y: number, gap: number, color = '#fff'): void {
  for (const side of [-1, 1]) {
    ellipse(ctx, side * gap, y, 7, 8, color);
    ellipse(ctx, side * gap, y + 2, 3.5, 4, '#222');
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(side * (gap + 9), y - 13);
    ctx.lineTo(side * (gap - 6), y - 7);
    ctx.stroke();
  }
}

function rock(ctx: Ctx, variant: number, time: number): void {
  ctx.save();
  ctx.rotate(variant * 6 + time * (variant > 0.5 ? 1.2 : -1.2));
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = 32 + Math.sin(i * 2.7 + variant * 9) * 5;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#8a7f78';
  ctx.strokeStyle = '#4e4640';
  ctx.lineWidth = 4;
  ctx.fill();
  ctx.stroke();
  ellipse(ctx, 12, 16, 7, 5, '#6d625b');
  ellipse(ctx, -14, -14, 10, 6, '#aaa098');
  ctx.restore();
  angryEyes(ctx, 0, 11);
}

function car(ctx: Ctx, variant: number): void {
  const color = ['#e53935', '#1e88e5', '#fdd835', '#8e24aa'][Math.floor(variant * 4)];
  for (const x of [-30, 22]) for (const y of [-34, 14]) roundRect(ctx, x, y, 8, 20, 3, '#222');
  roundRect(ctx, -26, -46, 52, 92, 14, color);
  roundRect(ctx, -19, 4, 38, 18, 5, '#cfe9ff');
  roundRect(ctx, -19, -34, 38, 12, 5, '#cfe9ff');
  roundRect(ctx, -17, -20, 34, 22, 5, 'rgba(255,255,255,0.25)');
  ellipse(ctx, -17, 39, 6, 5, '#fff59d');
  ellipse(ctx, 17, 39, 6, 5, '#fff59d');
}

function cactus(ctx: Ctx): void {
  ellipse(ctx, 0, 38, 26, 7, 'rgba(120,80,30,0.35)');
  const green = '#43a047';
  roundRect(ctx, -30, -14, 14, 32, 7, green);
  roundRect(ctx, -26, 6, 18, 13, 6, green);
  roundRect(ctx, 16, -24, 14, 34, 7, green);
  roundRect(ctx, 8, -2, 18, 13, 6, green);
  roundRect(ctx, -14, -40, 28, 80, 14, green);
  ctx.strokeStyle = '#1b5e20';
  ctx.lineWidth = 3;
  for (const [x, y] of [[-6, -26], [6, -30], [-5, 22], [6, 16], [0, 30]]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 6);
    ctx.stroke();
  }
  ellipse(ctx, 0, -40, 8, 5, '#ff80ab');
  angryEyes(ctx, -6, 7);
}

function cloud(ctx: Ctx, time: number): void {
  if (Math.sin(time * 5) > 0) {
    ctx.fillStyle = '#ffeb3b';
    ctx.beginPath();
    for (const [x, y] of [[4, 16], [-10, 36], [0, 36], [-6, 52], [16, 30], [6, 30], [14, 16]]) ctx.lineTo(x, y);
    ctx.fill();
  }
  for (const [color, d] of [['#2f3b52', 3], ['#5c6b88', 0]] as const) {
    ellipse(ctx, 0, 8, 54 + d, 20 + d, color);
    ellipse(ctx, -24, -6, 24 + d, 20 + d, color);
    ellipse(ctx, 14, -10, 29 + d, 22 + d, color);
  }
  angryEyes(ctx, 2, 13);
}

function meteor(ctx: Ctx, time: number): void {
  const flicker = Math.sin(time * 18) * 6;
  for (const [color, w, h] of [['rgba(255,87,34,0.55)', 24, 84], ['rgba(255,193,7,0.8)', 16, 62]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.quadraticCurveTo(-w * 0.6, -h * 0.5, 0, -h - flicker);
    ctx.quadraticCurveTo(w * 0.6, -h * 0.5, w, 0);
    ctx.fill();
  }
  ctx.fillStyle = '#e53935';
  ctx.strokeStyle = '#8e1b13';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 30 : 19;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  angryEyes(ctx, 0, 8);
}

export function drawObstacle(ctx: Ctx, kind: ObstacleKind, variant: number, time: number): void {
  switch (kind) {
    case 'rock': return rock(ctx, variant, time);
    case 'car': return car(ctx, variant);
    case 'cactus': return cactus(ctx);
    case 'cloud': return cloud(ctx, time + variant * 6);
    case 'meteor': return meteor(ctx, time + variant * 6);
  }
}

export function drawUfo(ctx: Ctx, time: number, charging: boolean): void {
  ellipse(ctx, 0, -14, 26, 24, 'rgba(178,235,242,0.9)');
  ellipse(ctx, 0, -14, 12, 13, '#81c784');
  ellipse(ctx, -5, -17, 3.5, 5, '#111');
  ellipse(ctx, 5, -17, 3.5, 5, '#111');
  ellipse(ctx, 0, 4, 52, 17, '#7e57c2');
  ellipse(ctx, 0, -1, 44, 10, '#b39ddb');
  for (let i = -2; i <= 2; i++) {
    const on = Math.sin(time * 10 + i) > 0;
    ellipse(ctx, i * 18, 9, 4.5, 4, on ? '#ffeb3b' : '#ff8a65');
  }
  ellipse(ctx, 0, 20, 13, 7, charging ? '#ff5252' : '#4527a0');
}

export function drawPad(ctx: Ctx, used: boolean, time: number): void {
  const w = PAD_W;
  const h = PAD_H;
  const glow = used ? 0 : 6 + Math.sin(time * 5) * 5;
  roundRect(ctx, -w / 2 - glow, -h / 2 - glow, w + glow * 2, h + glow * 2, 28, 'rgba(255,245,157,0.8)');
  roundRect(ctx, -w / 2, -h / 2, w, h, 24, used ? '#a5d6a7' : '#fff');
  roundRect(ctx, -w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 18, used ? '#81c784' : '#66bb6a');
  // テント
  ctx.fillStyle = '#ff7043';
  ctx.beginPath();
  ctx.moveTo(0, -48);
  ctx.lineTo(48, 18);
  ctx.lineTo(-48, 18);
  ctx.fill();
  ctx.fillStyle = '#5d4037';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(17, 18);
  ctx.lineTo(-17, 18);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('きゅうけい', 0, 38);
}

export interface PlayerLook {
  avatar: string;
  world: WorldId;
  item: ItemId | null;
  guarding: boolean;
  ghost: boolean;
  blinking: boolean;
}

export function drawPlayer(ctx: Ctx, look: PlayerLook, time: number): void {
  ellipse(ctx, 0, 40, 25, 8, 'rgba(0,0,0,0.28)');
  if (look.blinking && Math.sin(time * 26) > 0.2) return;
  ctx.save();
  if (look.ghost) {
    ellipse(ctx, 0, 8, 46, 50, 'rgba(255,255,255,0.3)');
    ctx.globalAlpha = 0.45;
  }
  // あし（交互に動く）と からだ
  const run = Math.sin(time * 14) * 6;
  const shoe = look.item === 'shoes' ? '#ff1744' : '#5d4037';
  ellipse(ctx, -9, 36 + run * 0.6, 8, 6, shoe);
  ellipse(ctx, 9, 36 - run * 0.6, 8, 6, shoe);
  roundRect(ctx, -16, 8, 32, 26, 11, '#29b6f6');
  ellipse(ctx, -18, 20 - run * 0.5, 6, 7, '#ffcc80');
  ellipse(ctx, 18, 20 + run * 0.5, 6, 7, '#ffcc80');
  // かお（プロフィールの絵文字）
  ctx.font = '48px "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  ctx.fillText(look.avatar, 0, -10);
  if (look.world === 'uchu') {
    ellipse(ctx, 0, -11, 33, 33, 'rgba(200,235,255,0.25)');
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (look.item === 'gun') {
    // おもちゃの光線銃
    roundRect(ctx, 16, -8, 11, 32, 4, '#ff7043');
    roundRect(ctx, 18, -18, 7, 12, 3, '#00e5ff');
    ellipse(ctx, 21.5, 4, 8, 4, '#ffd54f');
  }
  if (look.item === 'shield') {
    const s = look.guarding ? 1.5 : 0.7;
    ctx.translate(look.guarding ? 0 : 24, look.guarding ? -38 : 18);
    ctx.scale(s, s);
    if (look.guarding) ellipse(ctx, 0, 0, 40, 26, 'rgba(255,241,118,0.6)');
    for (const [color, k] of [['#fff', 1], ['#1e88e5', 0.82]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -22 * k);
      ctx.quadraticCurveTo(14 * k, -14 * k, 22 * k, -16 * k);
      ctx.quadraticCurveTo(24 * k, 12 * k, 0, 24 * k);
      ctx.quadraticCurveTo(-24 * k, 12 * k, -22 * k, -16 * k);
      ctx.quadraticCurveTo(-14 * k, -14 * k, 0, -22 * k);
      ctx.fill();
    }
    ellipse(ctx, 0, 0, 7, 7, '#ffeb3b');
  }
  ctx.restore();
}
