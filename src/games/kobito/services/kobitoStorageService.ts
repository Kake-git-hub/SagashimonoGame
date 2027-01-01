import { profileStorageKey } from '../../../services/profileService';
import { KOBITOS } from '../logic/config';
import { CourseId, ItemKind, KobitoProgress } from '../types';

// 既存ユーザーのデータを壊さないため、キー名は変えない（プロフィールごとの接尾辞は profileService が付ける）
const PROGRESS_KEY = 'kobito_progress';

const toCount = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : 0);

export function getKobitoProgress(): KobitoProgress {
  let data: Partial<KobitoProgress> | null = null;
  try {
    data = JSON.parse(localStorage.getItem(profileStorageKey(PROGRESS_KEY)) ?? 'null');
  } catch {
    // 壊れていたら初期値
  }
  const total = (kind: ItemKind) => toCount(data?.total?.[kind]);
  const best = (course: CourseId) => toCount(data?.best?.[course]);
  return {
    kobito: KOBITOS.find(k => k.id === data?.kobito)?.id ?? 'kiiro',
    total: { blueberry: total('blueberry'), carrot: total('carrot'), heart: total('heart') },
    best: { sougen: best('sougen'), yama: best('yama'), kumo: best('kumo') },
  };
}

export function saveKobitoProgress(progress: KobitoProgress): void {
  try {
    localStorage.setItem(profileStorageKey(PROGRESS_KEY), JSON.stringify(progress));
  } catch (err) {
    console.warn('こびとげーむの ほぞんに しっぱい:', err);
  }
}
