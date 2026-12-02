/**
 * 運び役の偽物: 端末の中だけで動く、にせのサーバー（手元の確認・ヘッドレスの確認・単体テスト用）
 *
 * URL に ?huntFake=1 を付けると使われる（?huntFake=0tickets = チケット 0 枚、?huntFake=fail = いつも「できなかった」）。
 * 「つくる」の数秒あとに、同梱の絵 1 枚と、お題 10 個の品目ができる。本物の AI・Firebase は呼ばない。
 */
import type { HuntTransport } from './remoteBackend';
import { HUNT_API, HUNT_FILE } from './wire';
import type { HuntTarget, WireCandidateStatus, WireHuntItem } from './wire';

export type KeyValue = Pick<Storage, 'getItem' | 'setItem'>;
export interface FakeOptions {
  storage?: KeyValue;
  now?: () => number;
  picture?: () => Promise<string>; // 絵（base64。data: の前置きなし）
  tickets?: number; // 最初のチケット
  fail?: boolean; // いつも、できなかったにする
  delayMs?: number; // できるまでの時間
}

const KEY = 'sagashimono_hunt_fake';
interface FakeJob {
  id: string;
  createdAt: number;
  readyAt: number;
  status: WireCandidateStatus;
  itemId?: string;
  seen?: boolean;
}
interface FakeState {
  signed: boolean;
  tickets: number;
  jobs: FakeJob[];
  items: WireHuntItem[];
  count: number;
}

// お題 10 個（絵のあちこちに、四角を並べる）
const FAKE_TITLES = ['ねずみ', 'かえる', 'こびと', 'りんご', 'ほし', 'かぎ', 'ぼうし', 'とけい', 'さかな', 'はな'];
const fakeTargets = (): HuntTarget[] => FAKE_TITLES.map((title, i) => ({ title, boxes: [{ x: 60 + (i % 5) * 180, y: 200 + Math.floor(i / 5) * 400, w: 120, h: 160 }] }));

// 同梱のパズルの絵を、にせの「できた絵」として使う
async function bundledPicture(): Promise<string> {
  const response = await fetch(`${import.meta.env.BASE_URL}puzzles/images/${encodeURIComponent('きっちん')}.webp`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

// ?huntFake= の値から、偽物の設定
export function fakeOptionsOf(mode: string): FakeOptions {
  return { tickets: mode === '0tickets' ? 0 : 3, fail: mode === 'fail', delayMs: 2500 };
}

class Refusal extends Error {
  readonly details: { code: string };
  constructor(code: string, message: string) {
    super(message);
    this.details = { code };
  }
}

export function createFakeTransport(options: FakeOptions = {}): HuntTransport {
  const storage = options.storage ?? window.localStorage;
  const now = options.now ?? Date.now;
  const picture = options.picture ?? bundledPicture;
  const delay = options.delayMs ?? 2500;
  const read = (): FakeState => {
    try {
      const saved = JSON.parse(storage.getItem(KEY) ?? 'null') as FakeState | null;
      if (saved && Array.isArray(saved.jobs) && Array.isArray(saved.items)) return saved;
    } catch {
      // こわれていたら、最初から
    }
    return { signed: false, tickets: options.tickets ?? 3, jobs: [], items: [], count: 0 };
  };
  const write = (state: FakeState) => storage.setItem(KEY, JSON.stringify(state));
  // 時間がたった仕事を、できた・できなかったにする
  const settle = (state: FakeState): FakeState => {
    for (const job of state.jobs) {
      if (job.status !== 'working' || now() < job.readyAt) continue;
      if (options.fail) {
        job.status = 'failed';
        state.tickets += 1;
      } else {
        job.status = 'kept';
        job.itemId = `my:${job.id}-0-1`;
        state.items.push({ id: job.itemId, createdAt: now(), item: { name: `にせの え ${state.items.length + 1}` }, hunt: { targets: fakeTargets() } });
      }
    }
    return state;
  };
  const user = (state: FakeState) => ({ userCode: 'FAKE2345', tickets: state.tickets });
  const jobView = (job: FakeJob) => ({ id: job.id, done: job.status !== 'working', createdAt: job.createdAt, candidates: [{ index: 0, status: job.status, notes: [], ...(job.itemId ? { itemId: job.itemId } : {}) }] });

  return {
    async account() {
      return read().signed ? { email: 'oya@example.com' } : null;
    },
    async login() {
      write({ ...read(), signed: true });
    },
    async logout() {
      write({ ...read(), signed: false });
    },
    async call<T>(data: Record<string, unknown>): Promise<T> {
      const state = settle(read());
      const done = (answer: unknown): T => {
        write(state);
        return answer as T;
      };
      switch (data.op) {
        case 'signIn':
          return done({ user: user(state), api: HUNT_API });
        case 'startJob': {
          if (state.tickets < 1) throw new Refusal('no-tickets', 'チケットが足りません（のこり 0 枚、必要 1 枚）');
          state.tickets -= 1;
          state.count += 1;
          const job: FakeJob = { id: `fake${state.count}`, createdAt: now(), readyAt: now() + delay, status: 'working' };
          state.jobs.push(job);
          return done({ jobId: job.id, cost: 1, user: user(state) });
        }
        case 'job': {
          const job = state.jobs.find((j) => j.id === data.jobId);
          if (!job) throw new Refusal('refused', 'この仕事は見つかりません');
          return done({ job: jobView(job), user: user(state) });
        }
        case 'jobs':
          return done({ jobs: state.jobs.filter((j) => !j.seen).map(jobView), user: user(state) });
        case 'ack': {
          const job = state.jobs.find((j) => j.id === data.jobId);
          if (job && job.status !== 'working') job.seen = true;
          return done({ ok: true });
        }
        case 'huntItems':
          return done({ items: state.items });
        case 'itemFiles': {
          if (!state.items.some((i) => i.id === data.id)) throw new Refusal('refused', 'この服は見つかりません');
          return done({ files: { [HUNT_FILE]: await picture() } });
        }
        case 'deleteItem':
          state.items = state.items.filter((i) => i.id !== data.id);
          return done({ ok: true });
        default:
          throw new Refusal('refused', '呼び出しの形が正しくありません');
      }
    },
  };
}
