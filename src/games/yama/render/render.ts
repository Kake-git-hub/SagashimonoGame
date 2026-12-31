import { COMBO_FROM, MOVE_SECONDS, SLIP_SECONDS } from '../logic/config';
import { canGrab, grabHeight, lean, timingOffset } from '../logic/engine';
import { GameState, Judge, Side } from '../types';
import { drawCheering, drawHanging } from './climber';
import { Ctx, ellipse, hash, polygon } from './draw';
import { drawScenery, drawWeather, PX_PER_M, ToY } from './scenery';
import { FIELD_W, Surface } from './view';

const ANCHOR_Y = 440; // つかんでいる手が落ち着く、画面の高さ
const HOLD_X = 78;    // 真ん中から岩まで
const CLIMB_UP = 0.4; // 頂上で、はい上がる秒数

const holdX = (side: Side) => FIELD_W / 2 + side * HOLD_X;
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));

// つかんでいる手の位置（x は画面、height は m）
function grip(s: GameState): { x: number; height: number } {
  const to = { x: holdX(s.hold.side), height: s.hold.height };
  if (s.mode === 'move') {
    const k = 1 - (1 - clamp01(s.t / MOVE_SECONDS)) ** 2;
    const from = { x: holdX(s.from.side), height: s.from.height };
    return { x: from.x + (to.x - from.x) * k, height: from.height + (to.height - from.height) * k };
  }
  if (s.mode === 'slip') {
    const k = clamp01(s.t / (SLIP_SECONDS * 0.6));
    return { x: to.x + Math.sin(s.t * 50) * 5 * (1 - k), height: s.from.height + (to.height - s.from.height) * k * k };
  }
  return to;
}

// カメラは手の高さを少し遅れて追う（大きく登るほど、ぐんと上がって見える）
export function followCamera(camera: number | null, s: GameState, dt: number): number {
  const target = grip(s).height;
  return camera === null ? target : camera + (target - camera) * (1 - Math.exp(-7 * dt));
}

function rock(ctx: Ctx, x: number, y: number, size: number, seed: number, gold: boolean): void {
  const shape = (k: number): [number, number][] => Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    const r = size * k * (0.88 + hash(i, seed) * 0.24);
    return [x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 0.85];
  });
  polygon(ctx, shape(1.18), gold ? '#b26a00' : '#3e342e');
  polygon(ctx, shape(1), gold ? '#ffc107' : '#8d7768');
  ellipse(ctx, x - size * 0.3, y - size * 0.3, size * 0.34, size * 0.2, gold ? '#fff3b0' : '#b9a595');
}

// 次につかむ岩。輪がだんだん縮んで、岩に重なったときが「ぴったり」
function drawTargets(ctx: Ctx, s: GameState, toY: ToY, time: number): void {
  if (s.mode !== 'swing') return;
  const x = holdX(-s.hold.side as Side);
  const goodY = toY(grabHeight(s, 'good'));
  const greatY = toY(grabHeight(s, 'great'));
  const off = Math.abs(timingOffset(s));
  const hot = canGrab(s);
  const perfect = off <= s.great;
  if (hot) ellipse(ctx, x, goodY, 54, 48, perfect ? 'rgba(255,235,59,0.75)' : 'rgba(255,255,255,0.65)');
  if (greatY < goodY - 1) {
    if (perfect) ellipse(ctx, x, greatY, 46, 42, 'rgba(255,235,59,0.75)');
    rock(ctx, x, greatY, perfect ? 25 : 20, 3, true);
  }
  rock(ctx, x, goodY, hot ? 30 : 26, 7, false);
  ctx.strokeStyle = perfect ? '#ffeb3b' : hot ? '#fff' : 'rgba(255,255,255,0.7)';
  ctx.lineWidth = hot ? 8 : 5;
  ctx.beginPath();
  ctx.arc(x, goodY, 36 + (off / (s.period / 2)) * 70 + (perfect ? Math.sin(time * 30) * 2 : 0), 0, Math.PI * 2);
  ctx.stroke();
}

const WORDS: Record<Judge, { text: string; color: string }> = {
  great: { text: 'すごい！', color: '#ffd600' },
  good: { text: 'いいね！', color: '#fff' },
  miss: { text: 'おっとっと', color: '#80d8ff' },
};
const WORD_SECONDS = 0.8;

function drawJudge(ctx: Ctx, s: GameState, x: number, y: number): void {
  if (!s.judge || s.sinceJudge > WORD_SECONDS) return;
  const k = s.sinceJudge / WORD_SECONDS;
  ctx.globalAlpha = 1 - k * k;
  if (s.judge !== 'miss') {
    // つかんだ岩から、かけらや星が飛ぶ
    const n = s.judge === 'great' ? 14 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash(i, s.judgeCount);
      const r = 30 + k * (s.judge === 'great' ? 150 : 80);
      const size = (s.judge === 'great' ? 9 : 6) * (1 - k);
      ellipse(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r + k * k * 60, size, size, s.judge === 'great' ? '#ffeb3b' : '#e0d2c3');
    }
  }
  const { text, color } = WORDS[s.judge];
  const size = (s.judge === 'great' && s.combo > COMBO_FROM ? 64 : 50) * Math.min(1, 0.6 + k * 4);
  ctx.font = `bold ${size}px "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#4e342e';
  ctx.strokeText(text, FIELD_W / 2, y - 95 - k * 40);
  ctx.fillStyle = color;
  ctx.fillText(text, FIELD_W / 2, y - 95 - k * 40);
  ctx.globalAlpha = 1;
}

export function render(surface: Surface, s: GameState, avatar: string, camera: number, time: number): void {
  const { ctx, dpr, view: v } = surface;
  if (!v) return;
  ctx.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.offsetX, dpr * v.offsetY);
  const toY: ToY = height => ANCHOR_Y + (camera - height) * PX_PER_M;
  drawScenery(ctx, v, s, camera, toY, time);

  for (const h of s.trail) if (h !== s.hold || s.mode !== 'slip') rock(ctx, holdX(h.side), toY(h.height), 26, 7, false);
  drawTargets(ctx, s, toY, time);

  const hand = grip(s);
  const y = toY(hand.height);
  if (s.mode === 'summit' && s.t >= CLIMB_UP) {
    drawCheering(ctx, FIELD_W / 2, y, avatar, time);
  } else if (s.mode === 'summit') {
    // 岩から頂上へ、ひょいと上がる
    const k = s.t / CLIMB_UP;
    drawCheering(ctx, hand.x + (FIELD_W / 2 - hand.x) * k, y + 180 * (1 - k) ** 2 - Math.sin(k * Math.PI) * 60, avatar, 0);
  } else {
    const l = lean(s);
    const towards = -s.hold.side * l; // 次の岩へ近づいているほど 1
    const reach = s.mode === 'move'
      ? { x: holdX(s.from.side), y: toY(s.from.height) }
      : { x: holdX(-s.hold.side as Side), y: toY(grabHeight(s, 'good')) };
    drawHanging(ctx, {
      x: hand.x, y, lean: l, reach,
      amount: s.mode === 'move' ? 1 - s.t / MOVE_SECONDS : (towards + 0.3) / 1.1,
      panic: s.mode === 'slip',
    }, avatar, time);
  }
  drawWeather(ctx, v, s, camera, time);
  drawJudge(ctx, s, hand.x, y);
}
