import { profileStorageKey } from '../../../services/profileService';
import { ownedItems } from '../logic/config';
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
  const stars = toCount(data?.stars);
  return {
    stars,
    saveStage: toCount(data?.saveStage),
    item: ownedItems(stars).find(id => id === data?.item) ?? null,
  };
}

export function saveYokeProgress(progress: YokeProgress): void {
  try {
    localStorage.setItem(profileStorageKey(PROGRESS_KEY), JSON.stringify(progress));
  } catch (err) {
    console.warn('よけよけロードの ほぞんに しっぱい:', err);
  }
}
