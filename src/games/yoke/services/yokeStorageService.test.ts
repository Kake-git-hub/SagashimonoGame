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

const BAG = { gun: 0, shoes: 0, shield: 0, ghost: 0 };
const EMPTY = { stars: 0, saveStage: 0, item: null, bag: BAG };

describe('yokeStorageService', () => {
  it('保存したものを読み直せる', () => {
    saveYokeProgress({ stars: 21, saveStage: 7, item: 'gun', bag: { ...BAG, gun: 2, shoes: 1 } });
    expect(getYokeProgress()).toEqual({ stars: 21, saveStage: 7, item: 'gun', bag: { ...BAG, gun: 2, shoes: 1 } });
  });
  it('無い・壊れている・形がちがうなら初期値', () => {
    expect(getYokeProgress()).toEqual(EMPTY);
    for (const raw of ['{', 'null', '3', '{"stars":"x","saveStage":-2,"item":"sword"}', '{"stars":1.5,"saveStage":null}']) {
      store.set('yoke_progress', raw);
      expect(getYokeProgress()).toEqual(EMPTY);
    }
  });
  it('前の版の保存は、星とセーブを残し、アイテムは交換し直し', () => {
    for (const item of ['hammer', 'wings', 'shoes']) {
      store.set('yoke_progress', JSON.stringify({ stars: 32, saveStage: 4, item }));
      expect(getYokeProgress()).toEqual({ stars: 32, saveStage: 4, item: null, bag: BAG });
    }
  });
  it('持っていないアイテム・ありえない数は直す', () => {
    store.set('yoke_progress', '{"stars":1,"saveStage":1,"item":"gun","bag":{"gun":-1,"shoes":9,"shield":"x"}}');
    expect(getYokeProgress()).toEqual({ stars: 1, saveStage: 1, item: null, bag: { ...BAG, shoes: 1 } });
  });
  it('2 人目のプロフィールは別に保存する', () => {
    store.set('asobi_profiles', JSON.stringify({ profiles: [], currentId: 'b', legacyOwnerId: 'a' }));
    saveYokeProgress({ stars: 3, saveStage: 0, item: null, bag: BAG });
    expect(store.has('yoke_progress__b')).toBe(true);
    expect(store.has('yoke_progress')).toBe(false);
  });
  it('保存できなくても落ちない', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('quota'); } });
    expect(() => saveYokeProgress(getYokeProgress())).not.toThrow();
  });
});
