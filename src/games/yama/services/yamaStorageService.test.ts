import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getYamaProgress, saveYamaProgress } from './yamaStorageService';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  });
});

const EMPTY = { flags: 0, camps: [0, 0, 0, 0, 0] };

describe('yamaStorageService', () => {
  it('保存したものを読み直せる', () => {
    const progress = { flags: 2, camps: [1, 0, 2, 0, 0] };
    saveYamaProgress(progress);
    expect(getYamaProgress()).toEqual(progress);
  });
  it('無い・壊れている・形がちがうなら初期値', () => {
    expect(getYamaProgress()).toEqual(EMPTY);
    for (const raw of ['{', 'null', '3', '{"flags":-1,"camps":"x"}', '{"flags":1.5,"camps":[-1,"a",null]}']) {
      store.set('yama_progress', raw);
      expect(getYamaProgress()).toEqual(EMPTY);
    }
  });
  it('多すぎる数は直し、まだ開いていない山の⛺は消す', () => {
    store.set('yama_progress', '{"flags":99,"camps":[9]}');
    expect(getYamaProgress()).toEqual({ flags: 5, camps: [2, 0, 0, 0, 0] });
    store.set('yama_progress', '{"flags":1,"camps":[0,1,2,2,2,2]}');
    expect(getYamaProgress()).toEqual({ flags: 1, camps: [0, 1, 0, 0, 0] });
  });
  it('2 人目のプロフィールは別に保存する', () => {
    store.set('asobi_profiles', JSON.stringify({ profiles: [], currentId: 'b', legacyOwnerId: 'a' }));
    saveYamaProgress(EMPTY);
    expect(store.has('yama_progress__b')).toBe(true);
    expect(store.has('yama_progress')).toBe(false);
  });
  it('保存できなくても落ちない', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('quota'); } });
    expect(() => saveYamaProgress(getYamaProgress())).not.toThrow();
  });
});
