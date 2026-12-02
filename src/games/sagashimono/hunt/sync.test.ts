import { describe, expect, it } from 'vitest';
import type { CustomPuzzle } from '../../../types';
import type { HuntBackend } from './backend';
import { HuntError } from './backend';
import { createFakeTransport } from './fakeTransport';
import type { KeyValue } from './fakeTransport';
import { createRemoteBackend } from './remoteBackend';
import { HUNT_JOB_KEY, HUNT_SIGNED_KEY, hasHuntSession, pendingHuntJob, setPendingHuntJob, noteHuntDeleted, noteHuntSession, syncHunt } from './sync';
import type { SyncDeps } from './sync';
import { huntPuzzleId } from './toPuzzle';

const memory = (): KeyValue & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};
async function setup(made: number) {
  let clock = 1000;
  const backend = createRemoteBackend(createFakeTransport({ storage: memory(), now: () => clock, picture: async () => 'UElD', delayMs: 10, tickets: 9 }));
  await backend.login();
  const jobIds: string[] = [];
  for (let i = 0; i < made; i++) jobIds.push((await backend.start('うみ')).jobId);
  clock += 100;
  const saved = new Map<string, CustomPuzzle>();
  const pictures: string[] = [];
  const counting: HuntBackend = { ...backend, picture: (id) => (pictures.push(id), backend.picture(id)) };
  const deps: SyncDeps = { kv: memory(), get: async (id) => saved.get(id) ?? null, save: async (p) => void saved.set(p.id, p) };
  return { backend: counting, deps, saved, pictures, jobIds };
}

describe('syncHunt', () => {
  it('サーバーにあって、端末に無い絵を、パズルとして取りこむ', async () => {
    const { backend, deps, saved } = await setup(2);
    expect(await syncHunt(backend, deps)).toBe(2);
    expect(saved.size).toBe(2);
    const [first] = [...saved.values()];
    expect(first.targets).toHaveLength(10);
    expect(first.imageData).toBe('data:image/webp;base64,UElD');
  });
  it('2 回走らせても、増えない（絵も取り直さない）', async () => {
    const { backend, deps, pictures } = await setup(2);
    await syncHunt(backend, deps);
    expect(await syncHunt(backend, deps)).toBe(0);
    expect(pictures).toHaveLength(2);
  });
  it('同時に 2 回呼んでも、絵は 1 枚につき 1 回だけ取る', async () => {
    const { backend, deps, pictures, saved } = await setup(2);
    const [a, b] = await Promise.all([syncHunt(backend, deps), syncHunt(backend, deps)]);
    expect([a, b]).toEqual([2, 2]);
    expect(pictures).toHaveLength(2);
    expect(saved.size).toBe(2);
  });
  it('端末で消した絵は、取りこまず、サーバーからも消す', async () => {
    const { backend, deps, saved } = await setup(2);
    const [gone, kept] = await backend.items();
    noteHuntDeleted(huntPuzzleId(gone.id), deps.kv);
    expect(await syncHunt(backend, deps)).toBe(1);
    expect([...saved.keys()]).toEqual([huntPuzzleId(kept.id)]);
    expect((await backend.items()).map((i) => i.id)).toEqual([kept.id]);
    // 消し終えたら、控えから外れる
    expect(await syncHunt(backend, deps)).toBe(0);
    expect(deps.kv.getItem('sagashimono_hunt_deleted')).toBe('[]');
  });
  it('AI で作ったのではないパズルを消しても、控えには入らない', async () => {
    const kv = memory();
    noteHuntDeleted('custom-1700000000', kv);
    expect(kv.map.size).toBe(0);
  });
  it('できた仕事には、見た印を付ける（できなかった仕事は、つくる画面が知らせるまで残す）', async () => {
    const { backend, deps } = await setup(1);
    await syncHunt(backend, deps);
    expect(await backend.openJobs()).toEqual([]);
  });
  it('見た印を付けた仕事が、つくる画面の作りかけなら、作りかけも消す（あとで、待つ画面に戻って固まらない）', async () => {
    const { backend, deps, jobIds } = await setup(1);
    setPendingHuntJob(jobIds[0], deps.kv);
    expect(pendingHuntJob(deps.kv)).toBe(jobIds[0]);
    await syncHunt(backend, deps);
    expect(pendingHuntJob(deps.kv)).toBeNull();
  });
  it('ほかの仕事の作りかけは、消さない', async () => {
    const { backend, deps } = await setup(1);
    setPendingHuntJob('other', deps.kv);
    await syncHunt(backend, deps);
    expect(pendingHuntJob(deps.kv)).toBe('other');
    expect(deps.kv.getItem(HUNT_JOB_KEY)).toBe('other');
  });
  it('ログインしていなければ、何もしない', async () => {
    const { backend, deps, saved } = await setup(1);
    await backend.logout();
    expect(await syncHunt(backend, deps)).toBe(0);
    expect(saved.size).toBe(0);
  });
  it('つながらなくても、投げない（取りこめた分の数を返す）', async () => {
    const { backend, deps } = await setup(2);
    let n = 0;
    const flaky: HuntBackend = { ...backend, picture: (id) => (++n === 2 ? Promise.reject(new HuntError('offline')) : backend.picture(id)) };
    expect(await syncHunt(flaky, deps)).toBe(1);
    const dead: HuntBackend = { ...backend, items: () => Promise.reject(new HuntError('offline')) };
    expect(await syncHunt(dead, deps)).toBe(0);
  });
});

describe('ログインしたことがある印', () => {
  it('付けると、次からは一覧を開いたときに同期する', () => {
    const kv = memory();
    expect(hasHuntSession(kv)).toBe(false);
    noteHuntSession(true, kv);
    expect(kv.getItem(HUNT_SIGNED_KEY)).toBe('1');
    expect(hasHuntSession(kv)).toBe(true);
    noteHuntSession(false, kv);
    expect(hasHuntSession(kv)).toBe(false);
  });
});
