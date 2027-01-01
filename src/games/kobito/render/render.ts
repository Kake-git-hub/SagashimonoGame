import { groundY } from '../logic/engine';
import { CourseId, GameState, KobitoId } from '../types';
import { drawSprite, Sprites } from './sprites';
import { Surface, View } from './view';

type Ctx = CanvasRenderingContext2D;

const PENCIL = '#55504a';
const CRAYONS = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa'];

// 色えんぴつの色づかい: 空（上・下）、遠くの山、地面、地面の線
const COLORS: Record<CourseId, { sky: [string, string]; far: string; ground: string; hatch: string }> = {
  sougen: { sky: ['#bfe6fb', '#f6fcff'], far: '#dcefc4', ground: '#b9df8b', hatch: '#7cb648' },
  yama: { sky: ['#cdeaf7', '#fffdf2'], far: '#d6e6d0', ground: '#a5cf94', hatch: '#5b9a58' },
  kumo: { sky: ['#a9cdf6', '#fde9f3'], far: '#ffffff', ground: '#ffffff', hatch: '#c9dcf2' },
};

const ITEM_SIZE = { blueberry: 66, carrot: 78, heart: 62 };
const KOBITO_HEIGHT: Record<KobitoId, number> = { kiiro: 124, pink: 122, murasaki: 138, kinoko: 128, ichigo: 128, aka: 128 };

function hash(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

// 場面の中の x と高さ y を、画面（左上が原点、遊ぶ場所の単位）に直す
interface Camera { left: number; toX: (x: number) => number; toY: (y: number) => number }

function camera(s: GameState, view: View): Camera {
  const left = s.x - view.playerX;
  return { left, toX: x => x - left, toY: y => view.height - (y - view.bottom) };
}

function drawSky(ctx: Ctx, s: GameState, view: View, sprites: Sprites, time: number): void {
  const [top, bottom] = COLORS[s.course].sky;
  const sky = ctx.createLinearGradient(0, 0, 0, view.height);
  sky.addColorStop(0, top);
  sky.addColorStop(1, bottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.width, view.height);

  if (s.course === 'kumo') {
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 15;
    CRAYONS.forEach((color, i) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(view.width * 0.62, view.height * 0.95, view.height * 0.72 - i * 16, Math.PI, Math.PI * 2);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  // 絵に描いてあった 2 つの雲
  const gap = 330;
  const shift = s.x * 0.18 + time * 6;
  for (let n = Math.floor(shift / gap) - 1; n * gap < shift + view.width + gap; n++) {
    ctx.save();
    ctx.translate(n * gap - shift + hash(n) * 120, view.height * (0.14 + hash(n + 50) * 0.2) + 90);
    drawSprite(ctx, n % 2 === 0 ? sprites.cloud1 : sprites.cloud2, 92 + hash(n + 9) * 34);
    ctx.restore();
  }
}

// 遠くの山なみ（絵のように、まるい山がとがった谷でつながる）
function drawFar(ctx: Ctx, s: GameState, view: View, cam: Camera): void {
  const width = s.course === 'yama' ? 380 : 520;
  const shift = s.x * 0.4;
  const base = cam.toY(s.course === 'kumo' ? 60 : 130);
  ctx.beginPath();
  ctx.moveTo(-10, view.height);
  for (let x = -10; x <= view.width + 10; x += 10) {
    const k = (x + shift) / width;
    const n = Math.floor(k);
    const h = (s.course === 'yama' ? 210 : 100) * (0.65 + hash(n + 20) * 0.5);
    ctx.lineTo(x, base - h * Math.sin(Math.PI * (k - n)) ** 0.7);
  }
  ctx.lineTo(view.width + 10, view.height);
  ctx.fillStyle = COLORS[s.course].far;
  ctx.fill();
  ctx.strokeStyle = 'rgba(85,80,74,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawGround(ctx: Ctx, s: GameState, view: View, cam: Camera): void {
  const { ground, hatch } = COLORS[s.course];
  const edge = new Path2D();
  const start = Math.floor(cam.left / 10) * 10 - 10;
  const end = cam.left + view.width + 20;
  for (let x = start; x <= end; x += 10) edge.lineTo(cam.toX(x), cam.toY(groundY(s, x)));
  const area = new Path2D(edge);
  area.lineTo(view.width + 30, view.height + 10);
  area.lineTo(-30, view.height + 10);
  area.closePath();
  ctx.fillStyle = ground;
  ctx.fill(area);

  // 色えんぴつで、ななめに塗ったあと
  ctx.save();
  ctx.clip(area);
  ctx.strokeStyle = hatch;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let n = Math.floor(start / 17) - 8; n * 17 < end; n++) {
    const top = groundY(s, n * 17 + 60) + 10 - hash(n) * 30;
    const long = 130 + hash(n + 7) * 220;
    ctx.moveTo(cam.toX(n * 17 + 60 + hash(n + 3) * 8), cam.toY(top));
    ctx.lineTo(cam.toX(n * 17 + 60 - long * 0.35), cam.toY(top - long));
  }
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = PENCIL;
  ctx.lineWidth = 3.5;
  ctx.stroke(edge);

  // 草と花
  if (s.course === 'kumo') return;
  const gap = s.course === 'yama' ? 130 : 64;
  for (let n = Math.floor(start / gap) - 1; n * gap < end; n++) {
    const wx = n * gap + hash(n) * gap * 0.7;
    const x = cam.toX(wx);
    const y = cam.toY(groundY(s, wx)) + 2;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#4c9141';
    if (hash(n + 31) < 0.55) {
      for (const lean of [-8, 0, 8]) line(ctx, x, y, x + lean, y - 15 + Math.abs(lean) / 2);
      continue;
    }
    line(ctx, x, y, x, y - 24);
    ctx.strokeStyle = CRAYONS[Math.floor(hash(n + 77) * CRAYONS.length)];
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      line(ctx, x - Math.cos(a) * 9, y - 27 - Math.sin(a) * 9, x + Math.cos(a) * 9, y - 27 + Math.sin(a) * 9);
    }
  }
}

// 絵の黄色い子のまわりにあった、ひかりの線
function drawRays(ctx: Ctx, inner: number, length: number, color: string, turn: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + turn;
    const r = inner + hash(i) * 8;
    const long = length * (0.6 + hash(i + 40) * 0.6);
    line(ctx, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * (r + long), Math.sin(a) * (r + long));
  }
}

function drawItems(ctx: Ctx, s: GameState, view: View, cam: Camera, sprites: Sprites, time: number): void {
  for (const item of s.items) {
    const x = cam.toX(item.x);
    if (item.taken || x < -80 || x > view.width + 80) continue;
    const size = ITEM_SIZE[item.kind];
    ctx.save();
    ctx.translate(x, cam.toY(item.y) + Math.sin(time * 3 + item.x) * 5);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(Math.sin(time * 2.4 + item.x) * 0.1);
    ctx.translate(0, size / 2);
    drawSprite(ctx, sprites[item.kind], size);
    ctx.restore();
  }
}

function drawKobito(ctx: Ctx, s: GameState, cam: Camera, sprites: Sprites, kobito: KobitoId, time: number): void {
  const height = KOBITO_HEIGHT[kobito];
  const running = s.mode === 'run';
  const hop = s.grounded ? Math.abs(Math.sin(time * (running ? 9 : 5))) : 0;
  const stretch = s.grounded ? 1 + (hop - 0.5) * 0.1 : 1 + Math.max(-0.05, Math.min(0.1, s.vy / 6000));
  const tilt = running ? (s.grounded ? Math.sin(time * 9) * 0.07 : Math.max(-0.16, Math.min(0.16, -s.vy / 4000))) : Math.sin(time * 5) * 0.06;

  ctx.fillStyle = 'rgba(70,70,60,0.2)';
  const shadow = Math.max(0.35, 1 - (s.y - groundY(s, s.x)) / 380);
  ctx.beginPath();
  ctx.ellipse(cam.toX(s.x), cam.toY(groundY(s, s.x)) + 3, 46 * shadow, 9 * shadow, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cam.toX(s.x), cam.toY(s.y) + 4 - hop * (running ? 9 : 14));
  ctx.save();
  ctx.translate(0, -height * 0.55);
  if (kobito === 'kiiro' && s.sinceGet >= 0.5) drawRays(ctx, 78, 16, 'rgba(85,80,74,0.45)', Math.sin(time) * 0.1);
  if (s.sinceGet < 0.5) {
    ctx.globalAlpha = 1 - s.sinceGet / 0.5;
    drawRays(ctx, 74 + s.sinceGet * 110, 38, '#fb8c00', 0.1);
  }
  ctx.restore();
  // 真ん中あたりを軸にかたむける
  ctx.translate(0, -height / 2);
  ctx.rotate(tilt);
  ctx.translate(0, height / 2);
  ctx.scale(2 - stretch, stretch);
  drawSprite(ctx, sprites[kobito], height);
  ctx.restore();
}

const GOAL_AHEAD = 150; // ゴールしたこびとから、女の人まで

function drawGoal(ctx: Ctx, s: GameState, view: View, cam: Camera, sprites: Sprites, time: number): void {
  const wx = s.length + GOAL_AHEAD;
  if (cam.toX(wx) > view.width + 200) return;
  ctx.save();
  ctx.translate(cam.toX(wx), cam.toY(groundY(s, wx)) + 4 - (s.mode === 'goal' ? Math.abs(Math.sin(time * 5)) * 12 : 0));
  drawSprite(ctx, sprites.hime, 190);
  ctx.translate(0, -205);
  ctx.scale(1 + Math.sin(time * 4) * 0.06, 1 + Math.sin(time * 4) * 0.06);
  drawSprite(ctx, sprites.heart, 46);
  ctx.restore();
}

export function render(surface: Surface, s: GameState, kobito: KobitoId, sprites: Sprites, time: number): void {
  const { ctx, dpr, view } = surface;
  if (!view) return;
  ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cam = camera(s, view);
  drawSky(ctx, s, view, sprites, time);
  drawFar(ctx, s, view, cam);
  drawGround(ctx, s, view, cam);
  drawGoal(ctx, s, view, cam, sprites, time);
  drawItems(ctx, s, view, cam, sprites, time);
  drawKobito(ctx, s, cam, sprites, kobito, time);
}

