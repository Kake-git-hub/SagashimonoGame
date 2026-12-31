import { Ctx, ellipse, limb } from './draw';

const MAX_ANGLE = 0.72; // 体がいちばん傾いたとき（ラジアン）
const SKIN = '#ffcc80';
const SHIRT = '#ef5350';
const PANTS = '#3949ab';
const SHOE = '#5d4037';

export interface Pose {
  x: number;      // つかんでいる手の位置
  y: number;
  lean: number;   // -1〜1
  reach: { x: number; y: number } | null; // あいている手を伸ばす先
  amount: number; // 伸ばしぐあい 0〜1
  panic: boolean; // ずり落ちて、あわてている
}

function face(ctx: Ctx, avatar: string): void {
  ctx.font = '62px "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  ctx.fillText(avatar, 0, 0);
}

// 片手でぶら下がっている姿
export function drawHanging(ctx: Ctx, pose: Pose, avatar: string, time: number): void {
  const angle = pose.lean * MAX_ANGLE;
  // 手を中心に、体の下のほうほど揺れが大きく見えるようにする
  const at = (d: number, bend = 1): [number, number] => [pose.x + Math.sin(angle * bend) * d, pose.y + Math.cos(angle * bend) * d];
  const shoulder = at(92);
  const hip = at(140, 1.1);
  const kick = pose.panic ? Math.sin(time * 30) * 16 : Math.sin(time * 4) * 3;
  for (const side of [-1, 1]) {
    const knee: [number, number] = [hip[0] + side * 13 - pose.lean * 6 + kick * side * 0.5, hip[1] + 22];
    const foot: [number, number] = [knee[0] - pose.lean * 14 + kick * 0.6, knee[1] + 22];
    limb(ctx, [hip, knee, foot], 15, PANTS);
    ellipse(ctx, foot[0], foot[1] + 4, 11, 8, SHOE);
  }
  limb(ctx, [shoulder, hip], 38, SHIRT);

  // あいている手
  const side = pose.reach ? Math.sign(pose.reach.x - pose.x) || 1 : 1;
  let hand: [number, number] = [shoulder[0] + side * 36, shoulder[1] + 34];
  if (pose.panic) hand = [shoulder[0] + side * 50, shoulder[1] - 20 + Math.sin(time * 26) * 24];
  else if (pose.reach) {
    const dx = pose.reach.x - shoulder[0];
    const dy = pose.reach.y - shoulder[1];
    const far = Math.hypot(dx, dy) || 1;
    const length = Math.min(far, 105);
    const k = Math.max(0, Math.min(1, pose.amount));
    hand = [
      hand[0] + (shoulder[0] + (dx / far) * length - hand[0]) * k,
      hand[1] + (shoulder[1] + (dy / far) * length - hand[1]) * k,
    ];
  }
  limb(ctx, [shoulder, hand], 14, SHIRT);
  ellipse(ctx, hand[0], hand[1], 11, 11, SKIN);
  // つかんでいる手
  limb(ctx, [shoulder, [pose.x, pose.y]], 14, SHIRT);
  ellipse(ctx, pose.x, pose.y, 13, 12, SKIN);

  ctx.save();
  ctx.translate(...at(70));
  ctx.rotate(-angle * 0.5);
  face(ctx, avatar);
  ctx.restore();
}

// 頂上で、ばんざい（足もとの位置を渡す）
export function drawCheering(ctx: Ctx, x: number, y: number, avatar: string, time: number): void {
  const jump = Math.abs(Math.sin(time * 6)) * 16;
  const wave = Math.sin(time * 12) * 6;
  const top = y - jump;
  for (const side of [-1, 1]) {
    limb(ctx, [[x + side * 9, top - 40], [x + side * 12, top - 10]], 15, PANTS);
    ellipse(ctx, x + side * 14, top - 6, 12, 8, SHOE);
    limb(ctx, [[x + side * 12, top - 80], [x + side * 48, top - 130 + side * wave]], 14, SHIRT);
    ellipse(ctx, x + side * 48, top - 130 + side * wave, 11, 11, SKIN);
  }
  limb(ctx, [[x, top - 78], [x, top - 46]], 38, SHIRT);
  ctx.save();
  ctx.translate(x, top - 116);
  face(ctx, avatar);
  ctx.restore();
}
