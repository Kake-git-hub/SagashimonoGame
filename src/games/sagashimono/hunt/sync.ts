/**
 * サーバーにある さがしものの絵を、端末のパズル（じぶんで つくった パズルと同じ置き場）にそろえる
 *
 * 足すだけ: サーバーにあって端末に無い絵を取りこむ。ほかの端末で消しても、この端末のパズルは消さない（手直ししたパズルを勝手に消さない）。
 * この端末で消した絵は、控え（HUNT_DELETED_KEY）に入れておき、つながったときにサーバーからも消す。
 * どこで失敗しても投げない（遊ぶのを止めない）。
 */
import type { CustomPuzzle } from '../../../types';
import type { HuntBackend } from './backend';
import type { KeyValue } from './fakeTransport';
import { huntPuzzleId, isHuntPuzzleId, toCustomPuzzle } from './toPuzzle';
import { outcomeOf } from './wire';

// ログインしたことがある印（'1'）。この印のある端末だけ、パズル一覧を開いたときに Firebase を読みこんで同期する
export const HUNT_SIGNED_KEY = 'sagashimono_hunt_signed';
// この端末で消した、AI で作ったパズルの ID（まだサーバーから消していないもの）
export const HUNT_DELETED_KEY = 'sagashimono_hunt_deleted';
const DELETED_MAX = 200;
// つくる画面の、作りかけの仕事の ID（画面を離れても、もどってきたら続きを待てるように。空 = 無し）
export const HUNT_JOB_KEY = 'sagashimono_hunt_job';

export interface SyncDeps {
  kv: KeyValue;
  get: (puzzleId: string) => Promise<CustomPuzzle | null>;
  save: (puzzle: CustomPuzzle) => Promise<void>;
}

const local = (): KeyValue => window.localStorage;
export const hasHuntSession = (kv: KeyValue = local()): boolean => kv.getItem(HUNT_SIGNED_KEY) === '1';
export const noteHuntSession = (signed: boolean, kv: KeyValue = local()): void => kv.setItem(HUNT_SIGNED_KEY, signed ? '1' : '0');

export const pendingHuntJob = (kv: KeyValue = local()): string | null => kv.getItem(HUNT_JOB_KEY) || null;
export const setPendingHuntJob = (jobId: string | null, kv: KeyValue = local()): void => kv.setItem(HUNT_JOB_KEY, jobId ?? '');
// この端末で消した（まだサーバーから消していない）パズルか
export const isHuntDeleted = (puzzleId: string, kv: KeyValue = local()): boolean => readDeleted(kv).includes(puzzleId);

function readDeleted(kv: KeyValue): string[] {
  try {
    const list: unknown = JSON.parse(kv.getItem(HUNT_DELETED_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}
// パズルを消したときに呼ぶ（AI で作ったパズルだけ、控えに入れる）
export function noteHuntDeleted(puzzleId: string, kv: KeyValue = local()): void {
  if (!isHuntPuzzleId(puzzleId)) return;
  const list = readDeleted(kv).filter((id) => id !== puzzleId);
  kv.setItem(HUNT_DELETED_KEY, JSON.stringify([...list, puzzleId].slice(-DELETED_MAX)));
}

async function run(backend: HuntBackend, deps: SyncDeps): Promise<number> {
  let added = 0;
  try {
    if (!(await backend.current())) return 0;
    const items = await backend.items();
    for (const item of items) {
      const puzzleId = huntPuzzleId(item.id);
      if (readDeleted(deps.kv).includes(puzzleId)) {
        await backend.remove(item.id);
        deps.kv.setItem(HUNT_DELETED_KEY, JSON.stringify(readDeleted(deps.kv).filter((id) => id !== puzzleId)));
        continue;
      }
      if (await deps.get(puzzleId)) continue;
      await deps.save(toCustomPuzzle(item, await backend.picture(item.id)));
      added += 1;
    }
    // できた仕事は、見た印を付ける。できなかった仕事は、つくる画面が「できなかった」と知らせるまで残す
    for (const job of await backend.openJobs()) {
      if (outcomeOf(job).state !== 'made') continue;
      await backend.ack(job.id);
      // つくる画面が待っていた仕事なら、もう待たなくてよい（絵は、いま取りこんだ）
      if (pendingHuntJob(deps.kv) === job.id) setPendingHuntJob(null, deps.kv);
    }
  } catch {
    // つながらない・断られた: 取りこめた分だけで終わる
  }
  return added;
}

// 同時に 2 つ走らせない（走っていれば、同じ結果を待つ）
const running = new WeakMap<SyncDeps['kv'], Promise<number>>();
export function syncHunt(backend: HuntBackend, deps: SyncDeps): Promise<number> {
  const current = running.get(deps.kv);
  if (current) return current;
  const next = run(backend, deps).finally(() => running.delete(deps.kv));
  running.set(deps.kv, next);
  return next;
}
