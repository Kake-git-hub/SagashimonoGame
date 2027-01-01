import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KobitoProgress } from '../types';
import { getKobitoProgress, saveKobitoProgress } from './kobitoStorageService';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  });
});

const EMPTY: KobitoProgress = {
  kobito: 'kiiro', total: { blueberry: 0, carrot: 0, heart: 0 }, best: { sougen: 0, yama: 0, kumo: 0 },
};

describe('kobitoStorageService', () => {
  it('保存したものを読み直せる', () => {
    const progress: KobitoProgress = { kobito: 'ichigo', total: { blueberry: 3, carrot: 2, heart: 1 }, best: { sougen: 6, yama: 0, kumo: 4 } };
    saveKobitoProgress(progress);
    expect(getKobitoProgress()).toEqual(progress);
  });
  it('無い・壊れている・知らないこびとなら初期値', () => {
    expect(getKobitoProgress()).toEqual(EMPTY);
    for (const raw of ['{', 'null', '3', '{"kobito":"x","total":5,"best":null}', '{"total":{"carrot":-1,"heart":"a"},"best":{"yama":1.5}}']) {
      store.set('kobito_progress', raw);
      expect(getKobitoProgress()).toEqual(EMPTY);
    }
  });
  it('2 人目のプロフィールは別に保存する', () => {
    store.set('asobi_profiles', JSON.stringify({ profiles: [], currentId: 'b', legacyOwnerId: 'a' }));
    saveKobitoProgress(EMPTY);
    expect(store.has('kobito_progress__b')).toBe(true);
    expect(store.has('kobito_progress')).toBe(false);
  });
  it('保存できなくても落ちない', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('quota'); } });
    expect(() => saveKobitoProgress(getKobitoProgress())).not.toThrow();
  });
});
