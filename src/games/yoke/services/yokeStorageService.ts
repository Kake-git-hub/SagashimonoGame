import { profileStorageKey } from '../../../services/profileService';
import { ITEMS } from '../logic/config';
import { EMPTY_BAG } from '../logic/items';
import { YokeProgress } from '../types';

// 既存ユーザーのデータを壊さないため、キー名は変えない（プロフィールごとの接尾辞は profileService が付ける）
const PROGRESS_KEY = 'yoke_progress';

const toCount = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);

export function getYokeProgress(): YokeProgress {
  let data: Partial<YokeProgress> | null = null;
  try {
    data = JSON.parse(localStorage.getItem(profileStorageKey(PROGRESS_KEY)) ?? 'null');
  } catch {
    // 壊れていたら初期値
  }
  const bag = { ...EMPTY_BAG };
  for (const { id, uses } of ITEMS) bag[id] = Math.min(uses, toCount(data?.bag?.[id]));
  return {
    stars: toCount(data?.stars),
    saveStage: toCount(data?.saveStage),
    item: ITEMS.find(i => i.id === data?.item && bag[i.id] > 0)?.id ?? null,
    bag,
  };
}

export function saveYokeProgress(progress: YokeProgress): void {
  try {
    localStorage.setItem(profileStorageKey(PROGRESS_KEY), JSON.stringify(progress));
  } catch (err) {
    console.warn('よけよけロードの ほぞんに しっぱい:', err);
  }
}
