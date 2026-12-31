import {
  BEAM_HALF_W, FIELD_H, FIELD_W, GHOST_WARN_SECONDS, NUMBER_R, UFO_BEAM, UFO_ENTER, UFO_WARN, UFO_Y, worldOf,
} from '../logic/config';
import { GameState, NumberItem, Ufo } from '../types';
import { Bounds, drawBackground, ellipse } from './background';
import { drawObstacle, drawPad, drawPlayer, drawUfo } from './sprites';

// 遊ぶ場所（600×800）を画面のどこに、どの大きさで置くか
export interface View {
  scale: number;
  offsetX: number;
  offsetY: number;
  bounds: Bounds;
}

const MAX_TOP_MARGIN = 250; // ものが出てくる所（SPAWN_Y）が見えないように
const FADE_DISTANCE = 750; // 背景が移り変わる間に進む距離（約 4 秒）

export function layout(width: number, height: number): View {
  const scale = Math.min(width / FIELD_W, height / FIELD_H);
  const top = Math.min(MAX_TOP_MARGIN, (height / scale - FIELD_H) / 2);
  const left = (width / scale - FIELD_W) / 2;
  return {
    scale,
    offsetX: left * scale,
    offsetY: top * scale,
    bounds: { x0: -left, y0: -top, x1: width / scale - left, y1: height / scale - top },
  };
}

// こわしたとき・ぶつかったときの、星形のはじけ
export interface Burst { x: number; y: number; age: number }
export const BURST_SECONDS = 0.5;

function drawUfoAndBeam(ctx: CanvasRenderingContext2D, { x, age }: Ufo, b: Bounds, time: number): void {
  if (age < 0) return;
  const t = age - UFO_ENTER;
  let y = UFO_Y;
  if (t < 0) y -= (1 - age / UFO_ENTER) * (UFO_Y - b.y0 + 80);
  const leaving = t - UFO_WARN - UFO_BEAM;
  if (leaving > 0) y -= leaving * 600;
  if (t >= 0 && t < UFO_WARN) {
    // 予告: 通り道が点滅する
    ctx.fillStyle = `rgba(255,82,82,${0.22 + Math.abs(Math.sin(time * 12)) * 0.25})`;
    ctx.fillRect(x - BEAM_HALF_W, UFO_Y + 20, BEAM_HALF_W * 2, b.y1 - UFO_Y);
  } else if (t >= UFO_WARN && leaving <= 0) {
    ctx.fillStyle = 'rgba(255,235,59,0.55)';
    ctx.fillRect(x - BEAM_HALF_W - 6, UFO_Y + 20, BEAM_HALF_W * 2 + 12, b.y1 - UFO_Y);
    ctx.fillStyle = '#fffde7';
    ctx.fillRect(x - BEAM_HALF_W * 0.6, UFO_Y + 20, BEAM_HALF_W * 1.2, b.y1 - UFO_Y);
  }
  ctx.save();
  ctx.translate(x, y);
  drawUfo(ctx, time, t >= 0 && leaving <= 0);
  ctx.restore();
}

function drawBurst(ctx: CanvasRenderingContext2D, burst: Burst): void {
  const k = burst.age / BURST_SECONDS;
  ctx.strokeStyle = `rgba(255,235,59,${1 - k})`;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(burst.x + Math.cos(a) * (20 + k * 40), burst.y + Math.sin(a) * (20 + k * 40));
    ctx.lineTo(burst.x + Math.cos(a) * (30 + k * 75), burst.y + Math.sin(a) * (30 + k * 75));
    ctx.stroke();
  }
}

// 数字: ものと見まちがえないように、白くて丸い玉
function drawNumber(ctx: CanvasRenderingContext2D, { value, x, y }: NumberItem): void {
  ellipse(ctx, x, y, NUMBER_R + 5, NUMBER_R + 5, '#ffb300');
  ellipse(ctx, x, y, NUMBER_R, NUMBER_R, '#fffde7');
  const text = String(value);
  ctx.font = `bold ${[46, 42, 34, 27][text.length - 1]}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1a237e';
  ctx.fillText(text, x, y + 2);
}

// ゴール: 市松もようの帯
function drawGoal(ctx: CanvasRenderingContext2D, y: number): void {
  const size = 30;
  for (let row = 0; row < 2; row++) for (let i = 0; i < FIELD_W / size; i++) {
    ctx.fillStyle = (i + row) % 2 === 0 ? '#fff' : '#222';
    ctx.fillRect(i * size, y + (row - 1) * size, size, size);
  }
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#d32f2f';
  ctx.strokeText('ゴール', FIELD_W / 2, y - 62);
  ctx.fillStyle = '#fff';
  ctx.fillText('ゴール', FIELD_W / 2, y - 62);
}

// 目が回っている（頭の上を星が回る）
function drawDizzy(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  for (let i = 0; i < 3; i++) {
    const a = time * 6 + (i / 3) * Math.PI * 2;
    ellipse(ctx, x + Math.cos(a) * 32, y + Math.sin(a) * 10, 7, 7, '#ffeb3b');
  }
}

export function render(
  ctx: CanvasRenderingContext2D, view: View, dpr: number, s: GameState, avatar: string, time: number, bursts: Burst[],
  race?: { goalY: number; stunned: boolean },
): void {
  const k = view.scale * dpr;
  const b = view.bounds;
  ctx.setTransform(k, 0, 0, k, view.offsetX * dpr, view.offsetY * dpr);
  const world = worldOf(s.stage).id;
  const fade = s.fromStage === null ? 1 : Math.min(1, (s.dist - s.fadeFrom) / FADE_DISTANCE);
  if (fade < 1) drawBackground(ctx, worldOf(s.fromStage!).id, b, s.dist);
  ctx.globalAlpha = fade;
  drawBackground(ctx, world, b, s.dist);
  ctx.globalAlpha = 1;

  if (s.pad) {
    ctx.save();
    ctx.translate(s.pad.x, s.pad.y);
    drawPad(ctx, s.pad.used, time);
    ctx.restore();
  }

  if (race && race.goalY > b.y0 - 60) drawGoal(ctx, race.goalY);

  const player = () => {
    ctx.save();
    ctx.translate(s.player.x, s.player.y);
    drawPlayer(ctx, {
      avatar,
      world,
      item: s.item,
      guarding: s.guardLeft > 0,
      ghost: s.ghostLeft > 0,
      blinking: (s.graceLeft > 0 && s.guardLeft === 0) || (s.ghostLeft > 0 && s.ghostLeft < GHOST_WARN_SECONDS),
    }, time);
    ctx.restore();
  };

  player();
  for (const o of s.obstacles) {
    if (o.y < b.y0 - 90 || o.y > b.y1 + 90) continue;
    if (o.kind === 'rock') ellipse(ctx, o.x, o.y + 32, 28, 8, 'rgba(0,0,0,0.2)');
    ctx.save();
    ctx.translate(o.x, o.y);
    drawObstacle(ctx, o.kind, o.variant, time);
    ctx.restore();
  }
  for (const n of s.numbers) drawNumber(ctx, n);
  // たてで弾かれて、くるくる飛んでいく
  for (const f of s.flung) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.age * 12);
    drawObstacle(ctx, f.kind, 0.5, time);
    ctx.restore();
  }
  if (s.shot) {
    ellipse(ctx, s.shot.x, s.shot.y + 14, 7, 24, 'rgba(0,229,255,0.5)');
    ellipse(ctx, s.shot.x, s.shot.y, 10, 14, '#e0ffff');
  }
  if (race?.stunned) drawDizzy(ctx, s.player.x, s.player.y - 46, time);
  for (const u of s.ufos) drawUfoAndBeam(ctx, u, b, time);
  for (const burst of bursts) drawBurst(ctx, burst);
}
