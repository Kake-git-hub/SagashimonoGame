/**
 * さがしものの絵を作るサーバー（きせかえゲームと同じ Firebase）と行き来するデータの形
 *
 * サーバーの側の形は、きせかえゲームのリポジトリ（Kake-git-hub/DressUpGame）の `src/cloud/wire.ts` と `tools/cloud/api.ts`。
 * リポジトリが別なので、ここに写してある。サーバーの形を変えたら、ここも合わせる。
 */

// この機能に要るサーバーの版（これより古いサーバーでは、作れない）
export const HUNT_API = 15;
// 品目の中の、絵の名前
export const HUNT_FILE = 'files/hunt.webp';
export const HUNT_THEME_MAX = 60;

// お題の場所（絵の左上が 0,0、右下が 1000,1000）
export interface HuntBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface HuntTarget {
  title: string;
  boxes: HuntBox[];
}

// サーバーの利用者（op: 'signIn' などの返事の user）
export interface WireUser {
  userCode: string;
  tickets: number;
}

// さがしものの絵 1 枚（op: 'huntItems'）
export interface WireHuntItem {
  id: string;
  createdAt: number;
  item: { name: string };
  hunt?: { targets: HuntTarget[] };
}

export type WireCandidateStatus = 'waiting' | 'working' | 'kept' | 'failed';
// 仕事（op: 'job'・'jobs'）。さがしものの絵の仕事は、品目が 1 つ
export interface WireJob {
  id: string;
  done: boolean;
  createdAt: number;
  candidates: { index: number; status: WireCandidateStatus; notes: string[]; itemId?: string }[];
}

// 仕事の結果: まだ / できた（品目の ID）/ できなかった
export type JobOutcome = { state: 'working' } | { state: 'made'; itemId: string } | { state: 'failed' };
export function outcomeOf(job: WireJob): JobOutcome {
  const made = job.candidates.find((c) => c.status === 'kept' && c.itemId);
  if (made?.itemId) return { state: 'made', itemId: made.itemId };
  if (job.done || (job.candidates.length > 0 && job.candidates.every((c) => c.status === 'failed'))) return { state: 'failed' };
  return { state: 'working' };
}
