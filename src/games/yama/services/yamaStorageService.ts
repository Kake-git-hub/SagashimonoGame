import { profileStorageKey } from '../../../services/profileService';
import { CAMPS, MOUNTAINS } from '../logic/config';
import { YamaProgress } from '../types';

// 既存ユーザーのデータを壊さないため、キー名は変えない（プロフィールごとの接尾辞は profileService が付ける）
const PROGRESS_KEY = 'yama_progress';

const toCount = (v: unknown, max: number): number =>
  Number.isSafeInteger(v) && (v as number) >= 0 ? Math.min(v as number, max) : 0;

export function getYamaProgress(): YamaProgress {
  let data: Partial<YamaProgress> | null = null;
  try {
    data = JSON.parse(localStorage.getItem(profileStorageKey(PROGRESS_KEY)) ?? 'null');
  } catch {
    // 壊れていたら初期値
  }
  const flags = toCount(data?.flags, MOUNTAINS.length);
  return { flags, camps: MOUNTAINS.map((_, i) => (i <= flags ? toCount(data?.camps?.[i], CAMPS) : 0)) };
}

export function saveYamaProgress(progress: YamaProgress): void {
  try {
    localStorage.setItem(profileStorageKey(PROGRESS_KEY), JSON.stringify(progress));
  } catch (err) {
    console.warn('ぐんぐん やまのぼりの ほぞんに しっぱい:', err);
  }
}
