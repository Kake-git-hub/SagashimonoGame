import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getYokeProgress, saveYokeProgress } from './yokeStorageService';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  });
});

const EMPTY = { stars: 0, saveStage: 0, item: null };

describe('yokeStorageService', () => {
  it('保存したものを読み直せる', () => {
    saveYokeProgress({ stars: 21, saveStage: 7, item: 'wings' });
    expect(getYokeProgress()).toEqual({ stars: 21, saveStage: 7, item: 'wings' });
  });
  it('無い・壊れている・形がちがうなら初期値', () => {
    expect(getYokeProgress()).toEqual(EMPTY);
    for (const raw of ['{', 'null', '3', '{"stars":"x","saveStage":-2,"item":"sword"}', '{"stars":1.5,"saveStage":null}']) {
      store.set('yoke_progress', raw);
      expect(getYokeProgress()).toEqual(EMPTY);
    }
  });
  it('持っていないアイテムは選ばれない', () => {
    store.set('yoke_progress', '{"stars":12,"saveStage":1,"item":"hammer"}');
    expect(getYokeProgress()).toEqual({ stars: 12, saveStage: 1, item: null });
  });
  it('2 人目のプロフィールは別に保存する', () => {
    store.set('asobi_profiles', JSON.stringify({ profiles: [], currentId: 'b', legacyOwnerId: 'a' }));
    saveYokeProgress({ stars: 3, saveStage: 0, item: null });
    expect(store.has('yoke_progress__b')).toBe(true);
    expect(store.has('yoke_progress')).toBe(false);
  });
  it('保存できなくても落ちない', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('quota'); } });
    expect(() => saveYokeProgress(getYokeProgress())).not.toThrow();
  });
});
