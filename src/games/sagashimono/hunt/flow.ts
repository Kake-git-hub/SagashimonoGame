/**
 * 「えを つくる」の画面の段（どの画面を出すか）を決める。React に依存しない（テストできる）
 */
import type { HuntErrorCode, HuntUser } from './backend';

export type HuntResult = { state: 'made'; puzzleId: string; name: string; image: string } | { state: 'failed' };

export interface HuntFlow {
  loading: boolean; // 裏側と、いまの利用者を読みこんでいる
  blocked: HuntErrorCode | null; // 先へ進めない失敗（サーバーが古い版・つながらない・読みこめない）
  user: HuntUser | null;
  gate: boolean; // かけ算の関門を出している
  confirm: boolean; // 「チケットを つかうよ。いい？」を出している
  jobId: string | null; // 作りかけの仕事
  result: HuntResult | null;
}
export const INITIAL: HuntFlow = { loading: true, blocked: null, user: null, gate: false, confirm: false, jobId: null, result: null };

export type HuntStep = 'loading' | 'blocked' | 'login' | 'gate' | 'no-tickets' | 'choose' | 'confirm' | 'waiting' | 'made' | 'failed';

export function stepOf(flow: HuntFlow): HuntStep {
  if (flow.blocked) return 'blocked';
  if (flow.loading) return 'loading';
  if (flow.result) return flow.result.state;
  if (flow.jobId) return 'waiting';
  if (!flow.user) return flow.gate ? 'gate' : 'login';
  if (flow.user.tickets < 1) return 'no-tickets';
  return flow.confirm ? 'confirm' : 'choose';
}
