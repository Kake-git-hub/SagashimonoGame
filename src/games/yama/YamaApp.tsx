import { useCallback, useState } from 'react';
import { useTapGuard } from '../../hooks/useTapGuard';
import { getCurrentProfile } from '../../services/profileService';
import { YamaGameScreen } from './components/YamaGameScreen';
import { campHeight, MOUNTAINS } from './logic/config';
import { getYamaProgress, saveYamaProgress } from './services/yamaStorageService';
import { GameEvent, GameState, YamaProgress } from './types';
import './yama.css';

interface Props {
  onExit: () => void; // ホーム画面へ戻る
}

interface Climb {
  mountain: number;
  camp: number;
  id: number; // 同じ山をもう一度登るときも、画面を作り直す
}

const setCamp = (p: YamaProgress, mountain: number, camp: number): YamaProgress => ({
  ...p, camps: p.camps.map((c, i) => (i === mountain ? camp : c)),
});

/**
 * ぐんぐん やまのぼり本体
 * はじめの画面（山を選ぶ）と、登る画面を切り替える
 */
export default function YamaApp({ onExit }: Props) {
  const [progress, setProgress] = useState<YamaProgress>(getYamaProgress);
  const [climb, setClimb] = useState<Climb | null>(null);
  const ready = useTapGuard(undefined, climb === null);
  const profile = getCurrentProfile();

  const handleEvent = useCallback((event: GameEvent, s: GameState) => {
    const now = getYamaProgress();
    const next = event === 'camp'
      ? setCamp(now, s.mountain, s.camp)
      : { ...setCamp(now, s.mountain, 0), flags: Math.max(now.flags, s.mountain + 1) };
    saveYamaProgress(next);
    setProgress(next);
  }, []);

  const start = (mountain: number, camp: number) => setClimb(prev => ({ mountain, camp, id: (prev?.id ?? 0) + 1 }));

  if (climb) {
    const { mountain, camp, id } = climb;
    return (
      <YamaGameScreen
        key={id}
        mountain={mountain}
        camp={camp}
        age={profile?.age ?? 6}
        avatar={profile?.avatar ?? '🐻'}
        onEvent={handleEvent}
        onNext={mountain + 1 < MOUNTAINS.length ? () => start(mountain + 1, progress.camps[mountain + 1]) : null}
        onAgain={() => start(mountain, 0)}
        onBack={() => setClimb(null)}
      />
    );
  }

  return (
    <div className="yama-title">
      <header className="yama-title-header">
        <button className="yama-home" onClick={onExit} aria-label="ホームへもどる">←</button>
        <h1>🧗 ぐんぐん やまのぼり</h1>
        <span className="yama-chip" aria-label={`はた ${progress.flags}ほん`}>🚩 {progress.flags}</span>
      </header>
      <div className="yama-title-body">
        <p className="yama-lead">
          <span>{profile?.avatar ?? '🐻'}</span>
          みぎ、ひだりと じゅんばんに、いわが ひかったら タップ！
        </p>
        <ul className="yama-list">
          {MOUNTAINS.map((m, i) => {
            const open = i <= progress.flags;
            const camp = progress.camps[i];
            return (
              <li key={m.id} className={open ? '' : 'is-locked'}>
                <button
                  className="yama-mountain"
                  disabled={!open || !ready}
                  onClick={() => start(i, camp)}
                  aria-label={open ? `${m.name}に のぼる` : `${m.name}（まだ のぼれない）`}
                >
                  <span className="yama-mountain-emoji">{open ? m.emoji : '🔒'}</span>
                  <span className="yama-mountain-name">{m.name}<small>{m.goal}m</small></span>
                  <span className="yama-mountain-state">
                    {!open ? 'まえの やまを のぼると ひらくよ'
                      : camp > 0 ? `▶ ⛺ ${campHeight(i, camp)}m から つづき`
                      : i < progress.flags ? '🚩 のぼったよ！' : '▶ のぼる'}
                  </span>
                </button>
                {open && camp > 0 && (
                  <button className="yama-sub" disabled={!ready} onClick={() => start(i, 0)} aria-label={`${m.name}を さいしょから`}>さいしょから</button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
