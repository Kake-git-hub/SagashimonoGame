/**
 * さがしものの絵を作るサーバーの「裏側」の形
 *
 * 画面は、裏側をこの形としてだけ知る。本物は、きせかえゲームと同じ Firebase（firebaseTransport.ts。大きいので、使うときに初めて読みこむ）。
 * テストと手元の確認は、端末の中だけで動く偽物（fakeTransport.ts）。チケットの残り・生成・保存は、どれもサーバーが決める。
 */
import type { WireHuntItem, WireJob } from './wire';

// offline = つながっていない／no-tickets = チケットが無い／limit = こみあっている・きょうの上限／refused = サーバーが断った（文は message）
// old-server = サーバーが、まだ新しい版になっていない／popup = ログインの小さい窓を閉じた・開かなかった
export type HuntErrorCode = 'offline' | 'no-tickets' | 'limit' | 'refused' | 'unknown' | 'old-server' | 'popup';
export class HuntError extends Error {
  readonly code: HuntErrorCode;
  constructor(code: HuntErrorCode, message = '') {
    super(message);
    this.code = code;
  }
}

export interface HuntUser {
  userCode: string; // 作者に伝えると、チケットを届けてもらえる短い文字列
  tickets: number;
  email: string;
}

export interface HuntBackend {
  // いまの利用者。ログインしていなければ null（窓は開かない）
  current(): Promise<HuntUser | null>;
  // Google の小さい窓でログインする。ボタンを押した、その場で呼ぶ（何かを待ってからだと、ブラウザが窓を止める）
  login(): Promise<HuntUser>;
  logout(): Promise<void>;
  // 絵を 1 枚たのむ（チケット 1 枚）。テーマが空なら、おまかせ。返ってきたあとは、アプリを閉じても、サーバーが最後まで作る
  start(theme: string): Promise<{ jobId: string; user: HuntUser }>;
  job(jobId: string): Promise<WireJob>;
  // まだ見ていない仕事（作りかけ + 終わって、結果をまだ見ていないもの）
  openJobs(): Promise<WireJob[]>;
  // 結果を見た、の印（終わっていない仕事には付かない）
  ack(jobId: string): Promise<void>;
  items(): Promise<WireHuntItem[]>;
  // 絵（data URL）
  picture(itemId: string): Promise<string>;
  remove(itemId: string): Promise<void>;
}

const SERVER_CODES: HuntErrorCode[] = ['offline', 'no-tickets', 'limit', 'refused', 'unknown', 'old-server'];
const POPUP_CODES = ['auth/popup-closed-by-user', 'auth/popup-blocked', 'auth/cancelled-popup-request', 'auth/operation-not-supported-in-this-environment'];

/**
 * Firebase の失敗を、画面に出せる形（HuntError）に直す。
 * サーバーの関数が理由つきで断ったとき（details.code）は、その理由と文をそのまま使う
 */
export function toHuntError(error: unknown, online: boolean = globalThis.navigator?.onLine ?? true): HuntError {
  if (error instanceof HuntError) return error;
  const e = (typeof error === 'object' && error !== null ? error : {}) as { code?: unknown; message?: unknown; details?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const reason = (typeof e.details === 'object' && e.details !== null ? (e.details as { code?: unknown }).code : undefined) as HuntErrorCode | undefined;
  if (reason && SERVER_CODES.includes(reason)) return new HuntError(reason, typeof e.message === 'string' ? e.message.replace(/\s*\[\d{3}\]$/, '') : '');
  if (POPUP_CODES.includes(code)) return new HuntError('popup');
  if (!online || code === 'auth/network-request-failed') return new HuntError('offline');
  if (code === 'functions/resource-exhausted') return new HuntError('limit');
  return new HuntError('unknown');
}

// 偽物を使うか（URL に ?huntFake=… があるとき。手元の確認と、ヘッドレスの確認用）
export function fakeModeOf(search: string): string | null {
  return new URLSearchParams(search).get('huntFake');
}

let loading: Promise<HuntBackend> | null = null;
// 裏側を読みこむ（1 回だけ）。本物の Firebase は、ここで初めて読みこむ
export function loadHuntBackend(): Promise<HuntBackend> {
  loading ??= (async () => {
    const { createRemoteBackend } = await import('./remoteBackend');
    const fake = fakeModeOf(window.location.search);
    if (fake !== null) {
      const { createFakeTransport, fakeOptionsOf } = await import('./fakeTransport');
      return createRemoteBackend(createFakeTransport(fakeOptionsOf(fake)));
    }
    const { createFirebaseTransport } = await import('./firebaseTransport');
    return createRemoteBackend(createFirebaseTransport());
  })().catch((error: unknown) => {
    loading = null;
    throw toHuntError(error);
  });
  return loading;
}
