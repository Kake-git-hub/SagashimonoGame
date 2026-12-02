import { describe, expect, it } from 'vitest';
import { HuntError, toHuntError } from './backend';
import { createFakeTransport } from './fakeTransport';
import type { KeyValue } from './fakeTransport';
import { createRemoteBackend } from './remoteBackend';
import type { HuntTransport } from './remoteBackend';
import { HUNT_API, outcomeOf } from './wire';

const memory = (): KeyValue => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};
function setup(options: { tickets?: number; fail?: boolean } = {}) {
  let clock = 1000;
  const transport = createFakeTransport({ storage: memory(), now: () => clock, picture: async () => 'UElD', delayMs: 5000, ...options });
  return { backend: createRemoteBackend(transport), transport, tick: (ms: number) => (clock += ms) };
}
const codeOf = async (p: Promise<unknown>) => p.then(() => 'ok', (e: unknown) => (e instanceof HuntError ? e.code : `not a HuntError: ${String(e)}`));

describe('ログイン', () => {
  it('ログイン前は null。ログインすると、利用者コード・チケット・メール', async () => {
    const { backend } = setup({ tickets: 3 });
    expect(await backend.current()).toBeNull();
    const user = await backend.login();
    expect(user.tickets).toBe(3);
    expect(user.userCode).toMatch(/^[A-Z0-9]{8}$/);
    expect(user.email).toContain('@');
    expect(await backend.current()).toEqual(user);
    await backend.logout();
    expect(await backend.current()).toBeNull();
  });
  it('サーバーが古い版なら、old-server', async () => {
    const old: HuntTransport = { account: async () => ({ email: 'a@example.com' }), login: async () => undefined, logout: async () => undefined, call: async <T>() => ({ user: { userCode: 'ABCDEFGH', tickets: 1 }, api: HUNT_API - 1 }) as T };
    expect(await codeOf(createRemoteBackend(old).current())).toBe('old-server');
  });
  it('ログインしていないのに呼ぶと、refused（サーバーは呼ばない）', async () => {
    const { backend } = setup();
    expect(await codeOf(backend.start('うみ'))).toBe('refused');
  });
});

describe('つくる', () => {
  it('チケットが 1 枚減り、しばらくすると、お題 10 個の絵ができる', async () => {
    const { backend, tick } = setup({ tickets: 2 });
    await backend.login();
    const started = await backend.start('うみ');
    expect(started.user.tickets).toBe(1);
    expect(outcomeOf(await backend.job(started.jobId))).toEqual({ state: 'working' });
    expect(await backend.items()).toEqual([]);
    tick(6000);
    const outcome = outcomeOf(await backend.job(started.jobId));
    expect(outcome.state).toBe('made');
    const items = await backend.items();
    expect(items.map((i) => [i.id, i.hunt?.targets.length])).toEqual([[outcome.state === 'made' ? outcome.itemId : '', 10]]);
    expect(await backend.picture(items[0].id)).toBe('data:image/webp;base64,UElD');
  });
  it('チケットが無ければ、no-tickets', async () => {
    const { backend } = setup({ tickets: 0 });
    await backend.login();
    expect(await codeOf(backend.start('うみ'))).toBe('no-tickets');
  });
  it('できなかったら、チケットが戻る', async () => {
    const { backend, tick } = setup({ tickets: 1, fail: true });
    await backend.login();
    const { jobId } = await backend.start('うみ');
    tick(6000);
    expect(outcomeOf(await backend.job(jobId))).toEqual({ state: 'failed' });
    expect((await backend.current())?.tickets).toBe(1);
    expect(await backend.items()).toEqual([]);
  });
  it('まだ見ていない仕事（openJobs）は、ack で消える', async () => {
    const { backend, tick } = setup({ tickets: 1 });
    await backend.login();
    const { jobId } = await backend.start('');
    expect((await backend.openJobs()).map((j) => j.id)).toEqual([jobId]);
    await backend.ack(jobId); // 終わっていない仕事には、付かない
    expect(await backend.openJobs()).toHaveLength(1);
    tick(6000);
    await backend.job(jobId);
    await backend.ack(jobId);
    expect(await backend.openJobs()).toEqual([]);
  });
  it('消すと、一覧から消える', async () => {
    const { backend, tick } = setup({ tickets: 1 });
    await backend.login();
    const { jobId } = await backend.start('うみ');
    tick(6000);
    await backend.job(jobId);
    const [item] = await backend.items();
    await backend.remove(item.id);
    expect(await backend.items()).toEqual([]);
  });
});

describe('toHuntError', () => {
  it('サーバーが理由つきで断ったら、その理由と文', () => {
    const e = toHuntError({ code: 'functions/failed-precondition', message: 'チケットが足りません', details: { code: 'no-tickets' } }, true);
    expect([e.code, e.message]).toEqual(['no-tickets', 'チケットが足りません']);
  });
  it('つながっていなければ offline', () => {
    expect(toHuntError({ code: 'functions/internal' }, false).code).toBe('offline');
    expect(toHuntError({ code: 'auth/network-request-failed' }, true).code).toBe('offline');
  });
  it('小さい窓を閉じた・開かなかったら popup', () => {
    for (const code of ['auth/popup-closed-by-user', 'auth/popup-blocked', 'auth/cancelled-popup-request']) expect(toHuntError({ code }, true).code).toBe('popup');
  });
  it('こみあっていたら limit、ほかは unknown。HuntError は、そのまま', () => {
    expect(toHuntError({ code: 'functions/resource-exhausted' }, true).code).toBe('limit');
    expect(toHuntError(new Error('x'), true).code).toBe('unknown');
    const same = new HuntError('refused', 'x');
    expect(toHuntError(same, true)).toBe(same);
  });
});
